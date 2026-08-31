import { Component, Input } from '@angular/core';

/**
 * ชุดไอคอนเส้น (outline) แบบเดียวกันทั้งเว็บ แทนการใช้ emoji ที่หน้าตาต่างกันไปตามอุปกรณ์/OS
 * ใช้ currentColor เสมอ - สีคุมจาก CSS ของจุดที่เรียกใช้ (สืบทอด color ปกติ)
 * เพิ่มไอคอนใหม่: เติม case ใน @switch ด้านล่าง ใช้ viewBox 24x24 กับ stroke-width 2 ให้เข้าชุดกัน
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  // display ต้องไม่ใช่ inline (ค่า default ของ custom element ที่ยังไม่รู้จัก) เพราะ transform/animation
  // (เช่น .icon-spin ตอนโหลด) ใช้ไม่ได้กับ non-replaced inline element ตามสเปก CSS
  styles: [':host { display: inline-flex; align-items: center; justify-content: center; }'],
  template: `
    <svg
      [attr.width]="size"
      [attr.height]="size"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      style="display: block; flex-shrink: 0"
      aria-hidden="true"
    >
      @switch (name) {
        @case ('wrench') {
          <path
            d="M14.7 6.3a4 4 0 0 0-5.6 4.8L3 17.2V21h3.8l6.1-6.1a4 4 0 0 0 4.8-5.6l-2.6 2.6-2.2-2.2 2.6-2.6Z"
          />
        }
        @case ('bell') {
          <path d="M18 8a6 6 0 0 0-12 0c0 5-2 6-2 6h16s-2-1-2-6" />
          <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
        }
        @case ('folder') {
          <path
            d="M3 7a1 1 0 0 1 1-1h4.5l1.8 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7Z"
          />
        }
        @case ('log-out') {
          <path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        }
        @case ('x') {
          <path d="M18 6 6 18" />
          <path d="M6 6l12 12" />
        }
        @case ('edit') {
          <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
          <path d="M13.5 6.5l3 3" />
        }
        @case ('search') {
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        }
        @case ('clock') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        }
        @case ('check-circle') {
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5" />
          <path d="M12 7.5v.01" />
        }
        @case ('inbox') {
          <path d="M4 12h4l2 3h4l2-3h4" />
          <path d="M5.5 5h13l2 7v6a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1v-6l2-7Z" />
        }
        @case ('camera') {
          <path
            d="M4 8a1 1 0 0 1 1-1h2l1.2-2h7.6L17 7h2a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8Z"
          />
          <circle cx="12" cy="13" r="3.3" />
        }
        @case ('lock') {
          <rect x="4.5" y="10.5" width="15" height="9.5" rx="1.5" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        }
        @case ('user') {
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c0-3.6 3.1-6.5 7-6.5s7 2.9 7 6.5" />
        }
        @case ('users') {
          <circle cx="9" cy="8.5" r="3" />
          <path d="M3.5 19.5c0-3.2 2.5-5.5 5.5-5.5s5.5 2.3 5.5 5.5" />
          <path d="M16 9a2.7 2.7 0 1 0 0-5.4" />
          <path d="M18 14.2c2 .5 3.5 2.4 3.5 5.3" />
        }
        @case ('message-circle') {
          <path
            d="M4 12a8 8 0 1 1 3.3 6.5L4 20l1.3-3.5A7.9 7.9 0 0 1 4 12Z"
          />
        }
        @case ('megaphone') {
          <path d="M3 10v4a1 1 0 0 0 1 1h2l7 4V5l-7 4H4a1 1 0 0 0-1 1Z" />
          <path d="M18 9a4 4 0 0 1 0 6" />
        }
        @case ('check') {
          <path d="M20 6 9 17l-5-5" />
        }
        @case ('alert-triangle') {
          <path d="M12 4 21.5 20h-19L12 4Z" />
          <path d="M12 10v4.5" />
          <path d="M12 17.5v.01" />
        }
        @case ('send') {
          <path d="M21 3 3 10.5l7.5 3L14 21l7-18Z" />
          <path d="M10.5 13.5 21 3" />
        }
        @case ('chevron-right') {
          <path d="m9 6 6 6-6 6" />
        }
        @case ('download') {
          <path d="M12 3v12" />
          <path d="m7 10.5 5 5 5-5" />
          <path d="M4.5 19.5h15" />
        }
        @case ('arrow-left') {
          <path d="M19 12H5" />
          <path d="m11 18-6-6 6-6" />
        }
        @case ('clipboard') {
          <rect x="6" y="4.5" width="12" height="16" rx="1.5" />
          <path d="M9.5 4.5V4a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 4v.5" />
          <path d="M9 12h6" />
          <path d="M9 15.5h6" />
        }
        @case ('banknote') {
          <rect x="3" y="6.5" width="18" height="11" rx="1.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6.5 9v.01" />
          <path d="M17.5 15v.01" />
        }
        @case ('radio') {
          <circle cx="12" cy="12" r="2" />
          <path d="M8.5 15.5a5 5 0 0 1 0-7" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M5.5 18.5a9 9 0 0 1 0-13" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        }
        @case ('monitor') {
          <rect x="3" y="4.5" width="18" height="12" rx="1.5" />
          <path d="M8 20h8" />
          <path d="M12 16.5V20" />
        }
        @case ('receipt') {
          <path
            d="M6 3h12v18l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5V3Z"
          />
          <path d="M9 8h6" />
          <path d="M9 12h6" />
        }
        @case ('gift') {
          <rect x="4" y="9.5" width="16" height="11" rx="1" />
          <path d="M4 9.5h16v4H4z" />
          <path d="M12 9.5V21" />
          <path
            d="M12 9.5c0-2.5-1.8-4.5-4-4.5-1.4 0-2.5 1-2.5 2.2 0 1.6 1.6 2.3 2.5 2.3H12Z"
          />
          <path
            d="M12 9.5c0-2.5 1.8-4.5 4-4.5 1.4 0 2.5 1 2.5 2.2 0 1.6-1.6 2.3-2.5 2.3H12Z"
          />
        }
        @case ('code') {
          <path d="m9 8-4.5 4L9 16" />
          <path d="m15 8 4.5 4L15 16" />
        }
        @case ('building') {
          <rect x="5" y="3" width="14" height="18" rx="1" />
          <path d="M9 7h.01" />
          <path d="M15 7h.01" />
          <path d="M9 11h.01" />
          <path d="M15 11h.01" />
          <path d="M9 15h.01" />
          <path d="M15 15h.01" />
          <path d="M10 21v-3.5h4V21" />
        }
        @case ('phone') {
          <path
            d="M6 3.5h3l1.5 4-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4 1.5v3a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 4.5 5.1 1.5 1.5 0 0 1 6 3.5Z"
          />
        }
        @case ('plus') {
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        }
        @case ('minus') {
          <path d="M5 12h14" />
        }
        @case ('loader') {
          <path d="M12 3v3.5" />
          <path d="M12 17.5V21" opacity=".3" />
          <path d="m18.4 5.6-2.5 2.5" opacity=".85" />
          <path d="m8.1 15.9-2.5 2.5" opacity=".45" />
          <path d="M21 12h-3.5" opacity=".7" />
          <path d="M6.5 12H3" opacity=".55" />
          <path d="m18.4 18.4-2.5-2.5" opacity=".6" />
          <path d="m8.1 8.1-2.5-2.5" opacity=".4" />
        }
        @case ('dot') {
          <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" />
        }
        @case ('key') {
          <circle cx="8" cy="15" r="4" />
          <path d="m11 12 8.5-8.5" />
          <path d="m16 6 2.5 2.5" />
          <path d="m13.5 8.5 2 2" />
        }
        @case ('trash') {
          <path d="M5 7h14" />
          <path d="M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2" />
          <path d="M7 7v12a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 19V7" />
          <path d="M10.5 11v6" />
          <path d="M13.5 11v6" />
        }
        @case ('calendar') {
          <rect x="4" y="5.5" width="16" height="15" rx="1.5" />
          <path d="M8 3.5v3.5" />
          <path d="M16 3.5v3.5" />
          <path d="M4 10h16" />
        }
        @case ('eye') {
          <path d="M3 12s3.5-6.5 9-6.5 9 6.5 9 6.5-3.5 6.5-9 6.5S3 12 3 12Z" />
          <circle cx="12" cy="12" r="2.6" />
        }
        @case ('eye-off') {
          <path d="M3 3l18 18" />
          <path
            d="M10.6 5.7A8.7 8.7 0 0 1 12 5.6c5.5 0 9 6.4 9 6.4a15.6 15.6 0 0 1-3.3 4M6.3 6.9C4 8.6 3 12 3 12s3.5 6.4 9 6.4a9 9 0 0 0 3.4-.65"
          />
          <path d="M9.5 9.7a2.6 2.6 0 0 0 3.7 3.7" />
        }
        @case ('mail') {
          <rect x="3.5" y="5.5" width="17" height="13" rx="1.5" />
          <path d="m4 6.5 8 6.5 8-6.5" />
        }
        @case ('pin') {
          <path
            d="M12 21s6.5-5.9 6.5-11A6.5 6.5 0 0 0 5.5 10c0 5.1 6.5 11 6.5 11Z"
          />
          <circle cx="12" cy="10" r="2.3" />
        }
        @case ('shuffle') {
          <path d="M3 6h3.5l7 12H21" />
          <path d="M17.5 5.5 21 6l-.5 3.5" />
          <path d="M3 18h3.5l2.3-3.9" />
          <path d="M14.3 9.9 17.5 6" />
          <path d="M17.5 18.5 21 18l-.5-3.5" />
        }
        @case ('target') {
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.7" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
        }
        @case ('menu') {
          <path d="M4 6.5h16" />
          <path d="M4 12h16" />
          <path d="M4 17.5h16" />
        }
        @case ('bar-chart') {
          <path d="M5 20V11" />
          <path d="M12 20V4" />
          <path d="M19 20v-7" />
        }
        @case ('activity') {
          <path d="M3 12h4l2.3-6 4.1 12 2.4-6H21" />
        }
        @case ('globe') {
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17" />
          <path d="M12 3.5c2.5 2.4 3.8 5.4 3.8 8.5s-1.3 6.1-3.8 8.5c-2.5-2.4-3.8-5.4-3.8-8.5S9.5 5.9 12 3.5Z" />
        }
        @case ('zap') {
          <path d="M12.5 3 5 13.5h5.5L11 21l7.5-10.5H13L12.5 3Z" />
        }
        @case ('flag') {
          <path d="M6 21V4" />
          <path d="M6 4.5s1.3-1 3.5-1 3.2 1.5 5.3 1.5 3.2-1 3.2-1v9s-1 1-3.2 1-3.1-1.5-5.3-1.5-3.5 1-3.5 1" />
        }
        @case ('tag') {
          <path
            d="M11.5 4H6a2 2 0 0 0-2 2v5.5a2 2 0 0 0 .6 1.4l8 8a2 2 0 0 0 2.8 0l5.1-5.1a2 2 0 0 0 0-2.8l-8-8a2 2 0 0 0-1-.5Z"
          />
          <circle cx="8.3" cy="8.3" r="1.3" fill="currentColor" stroke="none" />
        }
        @case ('bookmark') {
          <path d="M6 4h12v16l-6-4-6 4V4Z" />
        }
        @case ('ticket') {
          <path
            d="M4 8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.3a2 2 0 0 0 0 3.4v1.3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.3a2 2 0 0 0 0-3.4V8.5Z"
          />
          <path d="M14 6.5v11" stroke-dasharray="2.5 2.5" />
        }
        @case ('image') {
          <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
          <circle cx="8.5" cy="9.5" r="1.6" />
          <path d="m5 17 4.5-4.5a2 2 0 0 1 2.8 0L15 15.2M14 14l1.3-1.3a2 2 0 0 1 2.8 0L20.5 15" />
        }
        @case ('help-circle') {
          <circle cx="12" cy="12" r="9" />
          <path d="M9.2 9.3a2.8 2.8 0 1 1 4 2.5c-.9.5-1.2 1-1.2 2" />
          <path d="M12 16.7v.01" />
        }
        @case ('pause') {
          <rect x="6.5" y="5" width="4" height="14" rx="1" />
          <rect x="13.5" y="5" width="4" height="14" rx="1" />
        }
        @case ('play') {
          <path d="M7.5 5.5v13l11-6.5-11-6.5Z" />
        }
        @case ('smile') {
          <circle cx="12" cy="12" r="9" />
          <path d="M8 13.5s1.5 2.3 4 2.3 4-2.3 4-2.3" />
          <path d="M8.5 9.5v.01" />
          <path d="M15.5 9.5v.01" />
        }
      }
    </svg>
  `,
})
export class Icon {
  @Input() name = '';
  @Input() size: number | string = 20;
}
