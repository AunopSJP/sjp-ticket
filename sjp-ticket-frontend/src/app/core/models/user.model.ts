import type { AdminAccount as SharedAdminAccount, Role as SharedRole } from '@it-ticket/shared';
export { roleSchema, adminAccountSchema, adminAccountListSchema } from '@it-ticket/shared';

/**
 * SSOT: derive มาจาก @it-ticket/shared (Zod schema เดียวกับที่ backend ใช้ validate)
 * ห้ามประกาศ field ของ "user/admin account" ซ้ำมือในไฟล์นี้อีก - แก้ shape ต้องแก้ที่
 * shared/src/schemas/user.schema.ts เท่านั้น
 */
export type Role = SharedRole;

/** narrow created_at/updated_at เป็น string เสมอ (ข้าม HTTP JSON ฝั่ง frontend เป็น string เสมอ) */
export type AdminAccount = Omit<SharedAdminAccount, 'created_at' | 'updated_at'> & {
  created_at: string;
  updated_at?: string;
};

/** session ปัจจุบัน (จาก /auth/login, /auth/me) - เป็น subset ของ AdminAccount ที่ไม่ต้องรู้ is_active/created_at */
export type AdminUser = Pick<AdminAccount, 'admin_id' | 'full_name' | 'email' | 'role' | 'department_id'>;

export interface AuthResponse {
  access_token: string;
  user: AdminUser;
}
