// @ts-ignore: external Angular package resolution handled by the project build.
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// ล็อกระดับการซูมทั้งเว็บ: viewport ด้านบนจัดการมือถือ ส่วน event เหล่านี้ปิด
// Ctrl/Cmd + wheel, แป้น +/−/0 และ gesture ของ Safari โดยไม่กระทบการเลื่อนหน้าปกติ
document.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  },
  { passive: false },
);

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '_', '0'].includes(event.key)) {
    event.preventDefault();
  }
});

for (const gestureEvent of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(gestureEvent, (event) => event.preventDefault(), { passive: false });
}

bootstrapApplication(App, appConfig)
  .catch((err: unknown) => console.error(err));
