import { publicConfig } from './public-config';

export const environment = {
  production: true,
  appName: publicConfig.appName,
  // relative path - ให้ frontend ยิง /api ไปที่ origin เดียวกับหน้าเว็บเสมอ (nginx proxy ต่อให้)
  apiUrl: publicConfig.apiUrl,
  // ปล่อยว่าง = รูปแนบเสิร์ฟที่ /api/uploads/... ผ่าน nginx ตัวเดียวกับหน้าเว็บอยู่แล้ว
  // (เดิมเป็น placeholder 'https://your-backend-domain.com' ที่ถ้าลืมแก้ก่อน deploy รูปจะพังเงียบๆ)
  filesUrl: publicConfig.filesUrl,
  // LIFF ID เดียวกับ dev (ค่าเดียวกันใช้ได้ทั้ง dev/prod เพราะผูกกับ LINE Developers Console ไม่ใช่ environment)
  liffId: publicConfig.lineLiffId,
};
