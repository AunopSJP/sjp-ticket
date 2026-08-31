/**
 * SSOT: derive มาจาก @it-ticket/shared (Zod schema เดียวกับที่ backend ใช้ validate)
 * ห้ามประกาศ field ของ "department" ซ้ำมือในไฟล์นี้อีก - แก้ shape ต้องแก้ที่ shared/src/schemas/department.schema.ts เท่านั้น
 */
export type { Department } from '@it-ticket/shared';
export { departmentSchema, departmentListSchema, OTHER_DEPARTMENT_CODE } from '@it-ticket/shared';
