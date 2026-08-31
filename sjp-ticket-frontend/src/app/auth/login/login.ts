import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { runRequest } from '../../core/utils/request-runner';
import { Icon } from '../../shared/icon/icon';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, Icon],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  isSubmitting = signal(false);
  showPassword = signal(false);

  form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  get email() {
    return this.form.controls.email;
  }
  get password() {
    return this.form.controls.password;
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('กรุณากรอกอีเมลและรหัสผ่านให้ถูกต้อง');
      return;
    }

    const { email, password } = this.form.getRawValue();
    const request$ = this.authService.login(email!, password!);

    runRequest(this.toast, this.isSubmitting, request$, {
      onSuccess: () => this.router.navigate(['/admin']),
      successMessage: 'เข้าสู่ระบบสำเร็จ',
      errorMessage: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    });
  }
}
