import { Routes } from '@angular/router';
import { authGuard, guestOnlyGuard } from './core/guards/auth.guard';
import { superAdminGuard } from './core/guards/super-admin.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./components/ticket-form/ticket-form').then((m) => m.TicketFormComponent),
    title: 'แจ้งปัญหา IT',
  },

  // ticket-form จะ navigate มาที่นี่เองถ้ายังไม่ได้ login LINE ตอนเข้าแท็บ "แจ้งปัญหาใหม่"
  {
    path: 'line-login',
    loadComponent: () =>
      import('./auth/line-login-gate/line-login-gate').then((m) => m.LineLoginGateComponent),
    title: 'เข้าสู่ระบบเพื่อใช้งาน',
  },

  // ไม่มีหน้าลงทะเบียนสาธารณะแล้ว - สร้างบัญชีแอดมินใหม่ได้เฉพาะจากหน้า "จัดการบัญชีแอดมิน"
  {
    path: 'admin/login',
    canActivate: [guestOnlyGuard],
    loadComponent: () => import('./auth/login/login').then((m) => m.LoginComponent),
    title: 'เข้าสู่ระบบแอดมิน',
  },

  // โซนแอดมินทั้งหมดต้องผ่าน authGuard ก่อนเสมอ
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/admin-layout/admin-layout').then((m) => m.AdminLayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./components/admin-dashboard/admin-dashboard').then(
            (m) => m.AdminDashboardComponent,
          ),
        title: 'แดชบอร์ดแอดมิน',
      },
      {
        path: 'tickets/:id',
        loadComponent: () =>
          import('./components/ticket-detail/ticket-detail').then((m) => m.TicketDetailComponent),
        title: 'รายละเอียดตั๋วงาน',
      },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./components/admin-analytics/admin-analytics').then(
            (m) => m.AdminAnalyticsComponent,
          ),
        title: 'วิเคราะห์ประสิทธิภาพงาน',
      },
      {
        path: 'messages',
        loadComponent: () =>
          import('./components/admin-messages/admin-messages').then(
            (m) => m.AdminMessagesComponent,
          ),
        title: 'กล่องข้อความ',
      },
      {
        path: 'users',
        canActivate: [superAdminGuard],
        loadComponent: () => import('./admin/users/admin-users').then((m) => m.AdminUsersComponent),
        title: 'จัดการบัญชีแอดมิน',
      },
    ],
  },

  {
    path: '**',
    redirectTo: '',
  },
];
