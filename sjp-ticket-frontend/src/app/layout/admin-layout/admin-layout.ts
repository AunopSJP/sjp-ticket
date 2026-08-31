import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { DepartmentService } from '../../core/services/department.service';
import { AdminNotification } from '../../core/models/notification.model';
import { environment } from '../../../environments/environment';
import { Icon } from '../../shared/icon/icon';
import { NotificationSoundService } from '../../core/services/notification-sound.service';

/** fallback เผื่อ SSE หลุด/เบราว์เซอร์บล็อก - ตอน SSE ทำงานปกติ fetchAndLoad จะข้ามรอบนี้ไป
 *  (ดู sseIsFresh) จึงร่นเหลือ 12 วิได้โดยไม่กระทบโหลดของ backend */
const POLL_INTERVAL_MS = 12_000;
/** ถ้า SSE ไม่ยิง event มาเลยในเวลานี้ (นับจาก connect/reconnect ล่าสุด) ถือว่าอาจหลุด - ให้ polling คุมแทน */
const SSE_STALE_MS = 45_000;

/**
 * Layout ครอบทุกหน้าฝั่งแอดมิน - render ได้ก็ต่อเมื่อผ่าน authGuard แล้ว (ดู app.routes.ts)
 * แจ้งเตือน real-time ผ่าน SSE + poll เป็น fallback เผื่อ SSE เชื่อมต่อไม่ได้/หลุดกลางทาง
 */
@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, Icon],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css',
})
export class AdminLayoutComponent implements OnInit, OnDestroy {
  protected readonly appName = environment.appName;
  protected readonly authService = inject(AuthService);
  private readonly notificationService = inject(NotificationService);
  private readonly departmentService = inject(DepartmentService);
  private readonly router = inject(Router);
  private readonly notificationSound = inject(NotificationSoundService);

  notifications = signal<AdminNotification[]>([]);
  currentAdminDepartmentName = signal<string | null>(null);
  unread_count = signal(0);
  notificationTab = signal<'work' | 'chat'>('work');
  isNotificationPanelOpen = signal(false);
  /** true = sidebar เปิดอยู่บนจอมือถือ/แท็บเล็ตแนวตั้ง (ต่ำกว่า breakpoint) - ควบคุมผ่านปุ่ม hamburger */
  isMobileSidebarOpen = signal(false);
  /** true = ต่อ SSE ได้อยู่ตอนนี้ (เฉพาะ debug/แสดงผลภายใน ไม่ได้โชว์ผู้ใช้) */
  private isSseConnected = signal(false);

  private pollHandle: ReturnType<typeof setInterval> | null = null;
  private eventSource: EventSource | null = null;
  private lastSseEventAt = 0;
  private sseWatchdogHandle: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.loadNotifications();
    this.loadCurrentAdminDepartment();
    this.connectSse();

    // Polling fallback: ทำงานตลอดเวลาแต่เบากว่าถ้า SSE ยังสดอยู่ (กันยิง GET ซ้ำซ้อนโดยไม่จำเป็น)
    this.pollHandle = setInterval(() => {
      const sseIsFresh = Date.now() - this.lastSseEventAt < SSE_STALE_MS;
      if (!this.isSseConnected() || !sseIsFresh) {
        this.loadNotifications();
      }
    }, POLL_INTERVAL_MS);
  }

  ngOnDestroy(): void {
    if (this.pollHandle) clearInterval(this.pollHandle);
    if (this.sseWatchdogHandle) clearInterval(this.sseWatchdogHandle);
    this.eventSource?.close();
  }

  /** EventSource แนบ Authorization header เองไม่ได้ จึงส่ง JWT ผ่าน query param แทน
   *  (backend รองรับผ่าน JwtStrategy) */
  private connectSse(): void {
    const token = this.authService.token;
    if (!token || typeof EventSource === 'undefined') return;

    try {
      this.eventSource = new EventSource(
        `${environment.apiUrl}/notifications/stream?token=${encodeURIComponent(token)}`,
      );

      this.eventSource.onopen = () => {
        this.isSseConnected.set(true);
        this.lastSseEventAt = Date.now();
      };

      this.eventSource.onmessage = () => {
        // ไม่ต้อง parse payload เอง - แค่รู้ว่ามีอะไรเปลี่ยน แล้วไปโหลดรายการเต็มจาก REST endpoint ต่อ
        this.lastSseEventAt = Date.now();
        this.loadNotifications();
      };

      this.eventSource.onerror = () => {
        // เบราว์เซอร์ reconnect ให้เองตามสเปก SSE - แค่ mark ว่าไม่สด ให้ polling fallback คุมแทน
        this.isSseConnected.set(false);
      };
    } catch {
      this.isSseConnected.set(false);
    }
  }

  private loadCurrentAdminDepartment(): void {
    const department_id = this.authService.currentUser()?.department_id;
    if (department_id == null) {
      this.currentAdminDepartmentName.set(
        this.authService.currentUser()?.role === 'super_admin' ? 'ซุปเปอร์แอดมิน' : 'ผู้ดูแลระบบ',
      );
      return;
    }
    this.departmentService.list().subscribe({
      next: (depts) => {
        const dept = depts.find((d) => d.department_id === department_id);
        this.currentAdminDepartmentName.set(dept?.department_name_th ?? 'แอดมินแผนก');
      },
      error: () => this.currentAdminDepartmentName.set('แอดมินแผนก'),
    });
  }

  private loadNotifications(): void {
    this.notificationService.list().subscribe({
      next: (res) => {
        const previousIds = new Set(this.notifications().map((n) => n.notification_id));
        const hasNewNotifications = this.notifications().length > 0 && res.items.some((n) => !previousIds.has(n.notification_id));
        this.notifications.set(res.items);
        this.unread_count.set(res.unread_count);
        if (hasNewNotifications) this.notificationSound.play();
      },
      error: () => {
        // เงียบไว้ - ไม่อยาก toast รบกวนถ้าโหลดแจ้งเตือนพื้นหลังไม่สำเร็จ
      },
    });
  }

  toggleNotificationPanel(): void {
    this.isNotificationPanelOpen.set(!this.isNotificationPanelOpen());
  }

  closeNotificationPanel(): void {
    this.isNotificationPanelOpen.set(false);
  }

  isChatNotification(notification: AdminNotification): boolean { return /ข้อความใหม่|ตอบข้อความ|แชท/i.test(notification.message); }
  visibleNotifications(): AdminNotification[] { return this.notifications().filter((n) => this.notificationTab() === 'chat' ? this.isChatNotification(n) : !this.isChatNotification(n)); }
  unreadForTab(tab: 'work' | 'chat'): number { return this.notifications().filter((n) => n.is_read === false && (tab === 'chat' ? this.isChatNotification(n) : !this.isChatNotification(n))).length; }

  markAllRead(): void {
    this.notificationService.markAllRead().subscribe({
      next: () => {
        this.notifications.set(this.notifications().map((n) => ({ ...n, is_read: true })));
        this.unread_count.set(0);
      },
      error: () => {},
    });
  }

  openNotification(notification: AdminNotification): void {
    if (!notification.is_read) {
      this.notificationService.markRead(notification.notification_id).subscribe({
        next: () => {
          this.notifications.set(
            this.notifications().map((n) =>
              n.notification_id === notification.notification_id ? { ...n, is_read: true } : n,
            ),
          );
          this.unread_count.set(Math.max(0, this.unread_count() - 1));
        },
        error: () => {},
      });
    }

    this.isNotificationPanelOpen.set(false);
    if (notification.ticket_id) {
      this.router.navigate(['/admin/tickets', notification.ticket_id]);
    }
  }

  logout(): void {
    this.authService.logout();
  }

  toggleMobileSidebar(): void {
    this.isMobileSidebarOpen.set(!this.isMobileSidebarOpen());
  }

  closeMobileSidebar(): void {
    this.isMobileSidebarOpen.set(false);
  }
}
