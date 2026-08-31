import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { AdminService } from '../../core/services/admin.service';
import { AuthService } from '../../core/services/auth.service';
import { DepartmentService } from '../../core/services/department.service';
import { ToastService } from '../../core/services/toast.service';
import { AdminAccount } from '../../core/models/user.model';
import { Department } from '../../core/models/department.model';
import { runRequest } from '../../core/utils/request-runner';
import { Icon } from '../../shared/icon/icon';

function passwordsMatchValidator(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  return password && confirmPassword && password !== confirmPassword
    ? { passwordMismatch: true }
    : null;
}

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, Icon],
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.css',
})
export class AdminUsersComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminService);
  private readonly departmentService = inject(DepartmentService);
  private readonly toast = inject(ToastService);
  protected readonly authService = inject(AuthService);

  accounts = signal<AdminAccount[]>([]);
  departments = signal<Department[]>([]);
  isLoading = signal(false);
  processingId = signal<number | null>(null);
  accountPendingDelete = signal<AdminAccount | null>(null);

  isCreateOpen = signal(false);
  isCreating = signal(false);
  showCreatePassword = signal(false);
  showCreateConfirmPassword = signal(false);

  createForm = this.fb.group(
    {
      full_name: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      department_id: [null as number | null],
      role: ['admin' as 'admin' | 'head_admin' | 'super_admin'],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  // ไม่มีฟีเจอร์ "ดูรหัสผ่านเดิม" เพราะเก็บเป็น bcrypt hash ทางเดียว ถอดกลับไม่ได้
  accountForPasswordReset = signal<AdminAccount | null>(null);
  isResettingPassword = signal(false);
  showResetPassword = signal(false);

  resetPasswordForm = this.fb.group({
    new_password: ['', [Validators.required, Validators.minLength(6)]],
  });

  accountForEdit = signal<AdminAccount | null>(null);
  isSavingEdit = signal(false);

  editForm = this.fb.group({
    full_name: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
  });

  ngOnInit(): void {
    this.load();
    this.departmentService.list().subscribe({
      next: (depts) => this.departments.set(depts),
      error: () => this.toast.error('โหลดรายชื่อแผนกไม่สำเร็จ'),
    });
  }

  /** เฉพาะ super admin (department_id null) เท่านั้นที่เห็น/ใช้ dropdown แก้ไขแผนกของแอดมินคนอื่นได้
   *  และเป็นคนเดียวที่สร้างบัญชีแอดมินใหม่ได้ */
  get isSuperAdmin(): boolean {
    return this.authService.currentUser()?.role === 'super_admin';
  }

  get isManager(): boolean {
    const role = this.authService.currentUser()?.role;
    return role === 'super_admin' || role === 'head_admin';
  }

  departmentName(department_id: number | null, role?: string): string {
    if (department_id == null) return role === 'super_admin' ? 'ซุปเปอร์แอดมิน (ทุกแผนก)' : 'ผู้ดูแลระบบ (ทุกแผนก)';
    return this.departments().find((d) => d.department_id === department_id)?.department_name_th ?? '-';
  }

  load(): void {
    runRequest(this.toast, this.isLoading, this.adminService.list(), {
      onSuccess: (accounts) => this.accounts.set(accounts),
      errorMessage: 'โหลดรายชื่อแอดมินไม่สำเร็จ',
    });
  }

  isSelf(account: AdminAccount): boolean {
    return account.admin_id === this.authService.currentUser()?.admin_id;
  }

  openCreate(): void {
    this.createForm.reset({ full_name: '', email: '', department_id: null, role: 'admin', password: '', confirmPassword: '' });
    this.showCreatePassword.set(false);
    this.showCreateConfirmPassword.set(false);
    this.isCreateOpen.set(true);
  }

  closeCreate(): void {
    this.isCreateOpen.set(false);
  }

  submitCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      this.toast.error('กรุณากรอกข้อมูลในช่องที่จำเป็นให้ถูกต้อง');
      return;
    }

    const { full_name, email, password, department_id, role } = this.createForm.getRawValue();
    const request$ = this.adminService.create({
      full_name: full_name!,
      email: email!,
      password: password!,
      department_id: department_id ?? null,
      role: role!,
    });

    runRequest(this.toast, this.isCreating, request$, {
      onSuccess: (created) => {
        this.accounts.set([...this.accounts(), created]);
        this.isCreateOpen.set(false);
      },
      successMessage: 'สร้างบัญชีแอดมินใหม่แล้ว',
      errorMessage: 'สร้างบัญชีไม่สำเร็จ อีเมลนี้อาจถูกใช้ไปแล้ว',
    });
  }

  toggleActive(account: AdminAccount): void {
    if (this.isSelf(account)) {
      this.toast.error('ไม่สามารถปิดใช้งานบัญชีของตัวเองได้');
      return;
    }
    const request$ = this.adminService.setActive(account.admin_id, !account.is_active);
    runRequest(this.toast, (busy) => this.processingId.set(busy ? account.admin_id : null), request$, {
      onSuccess: ({ user }) =>
        this.accounts.set(this.accounts().map((a) => (a.admin_id === user.admin_id ? user : a))),
      // ตั๋วของคนที่เพิ่งปิดใช้งานไม่ถูกโอนอัตโนมัติ (ตั้งใจให้ super admin เลือกเอง)
      // ถ้าไม่เตือนตรงนี้ตั๋วจะค้างเป็นชื่อคนที่ปิดใช้งานไปแล้วเงียบๆ
      successMessage: ({ user, active_assigned_ticket_count }) => {
        if (!user.is_active && active_assigned_ticket_count > 0) {
          return `ปิดใช้งานบัญชีแล้ว - ${account.full_name} ยังถือตั๋วที่ยังไม่ปิดอยู่ ${active_assigned_ticket_count} ใบ กรุณาไปมอบหมายให้คนอื่นดูแลต่อ`;
        }
        return user.is_active ? 'เปิดใช้งานบัญชีแล้ว' : 'ปิดใช้งานบัญชีแล้ว';
      },
      errorMessage: 'เปลี่ยนสถานะไม่สำเร็จ',
    });
  }

  get createFullName() {
    return this.createForm.controls.full_name;
  }
  get createEmail() {
    return this.createForm.controls.email;
  }
  get createPassword() {
    return this.createForm.controls.password;
  }
  get createConfirmPassword() {
    return this.createForm.controls.confirmPassword;
  }
  get resetNewPassword() {
    return this.resetPasswordForm.controls.new_password;
  }
  get editFullName() {
    return this.editForm.controls.full_name;
  }
  get editEmail() {
    return this.editForm.controls.email;
  }

  openEdit(account: AdminAccount): void {
    this.editForm.reset({ full_name: account.full_name, email: account.email });
    this.accountForEdit.set(account);
  }

  closeEdit(): void {
    this.accountForEdit.set(null);
  }

  submitEdit(): void {
    const account = this.accountForEdit();
    if (!account) return;

    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      this.toast.error('กรุณากรอกชื่อผู้ใช้และอีเมลให้ถูกต้อง');
      return;
    }

    const { full_name, email } = this.editForm.getRawValue();
    const request$ = this.adminService.updateProfile(account.admin_id, full_name!, email!);

    runRequest(this.toast, this.isSavingEdit, request$, {
      onSuccess: (updated) => {
        this.accounts.set(this.accounts().map((a) => (a.admin_id === updated.admin_id ? updated : a)));
        this.accountForEdit.set(null);
      },
      successMessage: 'แก้ไขข้อมูลแอดมินแล้ว',
      errorMessage: 'แก้ไขข้อมูลไม่สำเร็จ อีเมลนี้อาจถูกใช้ไปแล้ว',
    });
  }

  openResetPassword(account: AdminAccount): void {
    this.resetPasswordForm.reset({ new_password: '' });
    this.showResetPassword.set(false);
    this.accountForPasswordReset.set(account);
  }

  closeResetPassword(): void {
    this.accountForPasswordReset.set(null);
  }

  submitResetPassword(): void {
    const account = this.accountForPasswordReset();
    if (!account) return;

    if (this.resetPasswordForm.invalid) {
      this.resetPasswordForm.markAllAsTouched();
      this.toast.error('กรุณากรอกรหัสผ่านใหม่ให้ถูกต้อง (อย่างน้อย 6 ตัวอักษร)');
      return;
    }

    const { new_password } = this.resetPasswordForm.getRawValue();
    const request$ = this.adminService.resetPassword(account.admin_id, new_password!);

    runRequest(this.toast, this.isResettingPassword, request$, {
      onSuccess: () => this.accountForPasswordReset.set(null),
      successMessage: 'ตั้งรหัสผ่านใหม่แล้ว กรุณาแจ้งเจ้าของบัญชีทราบ',
      errorMessage: 'ตั้งรหัสผ่านใหม่ไม่สำเร็จ',
    });
  }

  /** เรียกจาก dropdown แก้ไขแผนกในตาราง (เฉพาะ super admin เห็น) - [ngValue] ให้ค่าเป็น number | null ตรงๆ อยู่แล้ว */
  onDepartmentSelected(account: AdminAccount, department_id: number | null): void {
    if (department_id === account.department_id) return;

    const request$ = this.adminService.updateDepartment(account.admin_id, department_id);
    runRequest(this.toast, (busy) => this.processingId.set(busy ? account.admin_id : null), request$, {
      onSuccess: (updated) =>
        this.accounts.set(this.accounts().map((a) => (a.admin_id === updated.admin_id ? updated : a))),
      successMessage: 'ปรับแผนกของแอดมินแล้ว',
      errorMessage: 'ปรับแผนกไม่สำเร็จ',
    });
  }

  confirmRemove(account: AdminAccount): void {
    if (this.isSelf(account)) {
      this.toast.error('ไม่สามารถลบบัญชีของตัวเองได้');
      return;
    }
    this.accountPendingDelete.set(account);
  }

  cancelRemove(): void {
    this.accountPendingDelete.set(null);
  }

  removeConfirmed(): void {
    const account = this.accountPendingDelete();
    if (!account) return;

    const request$ = this.adminService.remove(account.admin_id);
    runRequest(this.toast, (busy) => this.processingId.set(busy ? account.admin_id : null), request$, {
      onSuccess: () => {
        this.accounts.set(this.accounts().filter((a) => a.admin_id !== account.admin_id));
        this.accountPendingDelete.set(null);
      },
      successMessage: 'ลบบัญชีแอดมินแล้ว',
      errorMessage: 'ลบบัญชีไม่สำเร็จ',
    });
  }
}
