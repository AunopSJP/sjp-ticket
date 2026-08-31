import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { LiffService } from '../services/liff.service';

/**
 * แนบ Authorization: Bearer ให้ทุก request อัตโนมัติ และ logout ให้เองถ้า backend ตอบ 401
 * กันหน้าจอค้างในสถานะ "เหมือน login" ทั้งที่ token ใช้ไม่ได้แล้ว
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const liffService = inject(LiffService);
  const token = authService.token;

  const authorizedReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authorizedReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // สำคัญ: ต้อง "token" (แปลว่า request นี้แนบ Bearer ของแอดมินไปด้วย) ไม่ใช่แค่เช็ค isLoggedIn เฉยๆ
      // ไม่งั้น endpoint สาธารณะที่ไม่ใช้ JWT เลย (เช่น POST /tickets ที่ยืนยันตัวตนด้วย LINE ID token)
      // จะโดน logout+เด้งไปหน้า /admin/login ไปด้วยทุกครั้งที่ 401 ด้วยเหตุผลอื่นที่ไม่เกี่ยวกับ session แอดมินเลย
      // (บั๊กจริงที่เจอ: ผู้แจ้งที่เผลอมี admin token เก่าค้างใน localStorage แล้ว LINE ID token หมดอายุตอนส่งฟอร์ม
      // ทำให้ระบบเข้าใจผิดว่า admin session หมดอายุ)
      const responseMessage = typeof error.error?.message === 'string' ? error.error.message : '';
      const isLineTokenFailure =
        error.status === 401 &&
        (/ID token ของ LINE/i.test(responseMessage) || /LINE token/i.test(responseMessage));

      if (isLineTokenFailure) {
        // LINE session หมดอายุ: ล้างสถานะใน LIFF แล้วกลับไป gate เพื่อขอ token ใหม่
        liffService.logout();
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/line-login')) {
          window.location.assign('/line-login');
        }
      } else if (error.status === 401 && token && authService.isLoggedIn) {
        authService.logout();
      }
      return throwError(() => error);
    }),
  );
};
