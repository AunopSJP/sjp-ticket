import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** ยังไม่ login = เด้งไป /admin/login ทันที - หน้าแอดมินทุกหน้าเข้าถึงไม่ได้เลยถ้าไม่ผ่านตัวนี้ */
export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isLoggedIn) {
    return true;
  }

  router.navigate(['/admin/login']);
  return false;
};

/** กันไม่ให้แอดมินที่ login อยู่แล้วย้อนกลับไปหน้า login/register อีก */
export const guestOnlyGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isLoggedIn) {
    return true;
  }

  router.navigate(['/admin']);
  return false;
};
