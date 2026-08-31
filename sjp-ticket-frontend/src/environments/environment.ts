import { publicConfig } from './public-config';

export const environment = {
  production: false,
  appName: publicConfig.appName,
  // relative path สำคัญมาก - ถ้า hardcode เป็น http://localhost:4200 แล้วเปิดผ่าน origin อื่น
  // (เช่น ngrok) เบราว์เซอร์จะยิง request ผิดที่ ปล่อยให้ dev server proxy ส่งต่อ /api ไป backend แทน
  apiUrl: publicConfig.apiUrl,
  // ปล่อยว่าง = เรียกรูปแบบ relative ผ่าน proxy ของ dev server (ดู proxy.conf.json)
  filesUrl: publicConfig.filesUrl,
  // LIFF ID จาก LINE Developers Console > LIFF tab - เว้นว่างไว้ LiffService จะ mark isUnavailable()
  // แทนการ throw (ฟอร์มยังใช้ได้ แค่ไม่ auto-fill และไม่บังคับ login LINE)
  liffId: publicConfig.lineLiffId,
};
