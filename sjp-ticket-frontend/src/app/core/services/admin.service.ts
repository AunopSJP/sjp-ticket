import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { z } from 'zod';
import { environment } from '../../../environments/environment';
import { AdminAccount, adminAccountListSchema, adminAccountSchema } from '../models/user.model';
import { validateResponse } from '../utils/validate-response';

export interface CreateAdminPayload {
  full_name: string;
  email: string;
  password: string;
  department_id: number | null;
  role: 'admin' | 'head_admin' | 'super_admin';
}

/** response wrapper เฉพาะ endpoint นี้ (ไม่ใช่ domain entity) จึงไม่ย้ายไป shared SSOT
 *  type ประกาศเอง (ไม่ใช้ z.infer ตรงๆ) เพราะ field "user" ต้อง narrow created_at เป็น string
 *  เหมือน AdminAccount ฝั่ง frontend (ดูเหตุผลที่ user.model.ts) ไม่งั้น type จะกว้างกว่าที่ frontend ใช้จริง */
const setActiveResponseSchema = z.object({
  user: adminAccountSchema,
  active_assigned_ticket_count: z.number().int(),
});
interface SetActiveResponse {
  user: AdminAccount;
  active_assigned_ticket_count: number;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admins`;

  list(): Observable<AdminAccount[]> {
    return this.http.get<unknown>(this.baseUrl).pipe(validateResponse(adminAccountListSchema)) as Observable<AdminAccount[]>;
  }

  /** เฉพาะ super admin เท่านั้นที่เรียกสำเร็จ (backend ตรวจสอบซ้ำอีกชั้น) - แทนหน้าลงทะเบียนสาธารณะเดิม */
  create(payload: CreateAdminPayload): Observable<AdminAccount> {
    return this.http
      .post<unknown>(this.baseUrl, {
        ...payload,
        department_id: payload.department_id ?? undefined,
      })
      .pipe(validateResponse(adminAccountSchema)) as Observable<AdminAccount>;
  }

  /** active_assigned_ticket_count = ตั๋วที่ยังไม่ปิดที่คนนี้ถืออยู่ ณ ตอนปิดใช้งาน
   *  ตั๋วเหล่านี้ไม่ถูกโอนอัตโนมัติ - ใช้เตือน super admin ให้ไปจัดการเอง */
  setActive(admin_id: number, is_active: boolean): Observable<SetActiveResponse> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${admin_id}/active`, { is_active })
      .pipe(validateResponse(setActiveResponseSchema)) as Observable<SetActiveResponse>;
  }

  updateProfile(admin_id: number, full_name: string, email: string): Observable<AdminAccount> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${admin_id}`, { full_name, email })
      .pipe(validateResponse(adminAccountSchema)) as Observable<AdminAccount>;
  }

  /** เฉพาะ super admin เท่านั้นที่เรียกสำเร็จ (backend ตรวจสอบซ้ำอีกชั้น) - department_id null = ปลดเป็น super admin */
  updateDepartment(admin_id: number, department_id: number | null): Observable<AdminAccount> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${admin_id}/department`, { department_id })
      .pipe(validateResponse(adminAccountSchema)) as Observable<AdminAccount>;
  }

  /** เฉพาะ super admin - ไม่มี endpoint "ดูรหัสผ่านเดิม" เพราะเก็บเป็น bcrypt hash ทางเดียว */
  resetPassword(admin_id: number, new_password: string): Observable<AdminAccount> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${admin_id}/password`, { new_password })
      .pipe(validateResponse(adminAccountSchema)) as Observable<AdminAccount>;
  }

  remove(admin_id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${admin_id}`);
  }
}
