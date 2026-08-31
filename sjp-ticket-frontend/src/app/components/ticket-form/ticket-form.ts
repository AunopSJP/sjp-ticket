import { Component, OnInit, OnDestroy, AfterViewChecked, inject, signal, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastService } from '../../core/services/toast.service';
import { DepartmentService } from '../../core/services/department.service';
import { TicketService, ActivityFeedAdmin } from '../../core/services/ticket.service';
import { LiffService } from '../../core/services/liff.service';
import { UserNotificationService } from '../../core/services/user-notification.service';
import { TicketChatService } from '../../core/services/ticket-chat.service';
import { UserNotification, TicketMessage } from '../../core/models/notification.model';
import { Department } from '../../core/models/department.model';
import {
  IMPACT_LEVEL_HINT_TH,
  IMPACT_LEVEL_LABEL_TH,
  PRIORITY_LABEL_TH,
  PublicTicketResult,
  STATUS_LABEL_TH,
  Ticket,
  TicketImpactLevel,
  TicketStatus,
  MyTicketSummary,
} from '../../core/models/ticket.model';
import { runRequest } from '../../core/utils/request-runner';
import { debounce } from '../../core/utils/debounce';
import { environment } from '../../../environments/environment';
import { Icon } from '../../shared/icon/icon';
import { NotificationSoundService } from '../../core/services/notification-sound.service';

function createUuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

@Component({
  selector: 'app-ticket-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, Icon],
  templateUrl: './ticket-form.html',
  styleUrl: './ticket-form.css',
})
export class TicketFormComponent implements OnInit, OnDestroy, AfterViewChecked {
  protected readonly minDeadlineDate = new Date().toISOString().slice(0, 10);
  protected displayTrackingSubject(ticket: { subject: string; selected_symptoms?: string[] }): string {
    const symptoms = ticket.selected_symptoms ?? [];
    return symptoms.length > 0 && /^รายการ 1:/.test(ticket.subject)
      ? `สรุปจาก ${symptoms.length} อาการที่เลือก`
      : ticket.subject;
  }
  protected readonly statusLabels = STATUS_LABEL_TH;
  protected readonly priorityLabels = PRIORITY_LABEL_TH;
  protected readonly impactLevelLabels = IMPACT_LEVEL_LABEL_TH;
  protected readonly impactLevelHints = IMPACT_LEVEL_HINT_TH;
  protected readonly impactLevelOptions: TicketImpactLevel[] = ['individual', 'team', 'customer'];
  protected readonly liffService = inject(LiffService);

  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly departmentService = inject(DepartmentService);
  private readonly ticketService = inject(TicketService);
  private readonly userNotificationService = inject(UserNotificationService);
  private readonly ticketChatService = inject(TicketChatService);
  private readonly notificationSound = inject(NotificationSoundService);

  activeTab = signal<'submit' | 'track'>('submit');

  // แท็บ "แจ้งปัญหาใหม่" ต้อง login LINE ก่อนเสมอ - ยังไม่ login พาไปหน้า /line-login แยกต่างหาก
  goToSubmitTab(): void {
    if (!this.liffService.isUnavailable() && !this.liffService.isLoggedIn()) {
      this.router.navigate(['/line-login']);
      return;
    }
    this.activeTab.set('submit');
  }

  // สลับไปแท็บ "ติดตามสถานะ" - ไม่บังคับ login เผื่อคนอยากเช็คสถานะเฉยๆ ตอนนั้นไม่มี LINE
  goToTrackTab(): void {
    this.activeTab.set('track');
  }

  departments = signal<Department[]>([]);
  isLoadingDepartments = signal(false);

  // true ระหว่างรอผลตรวจสอบ LINE login (กันหน้าฟอร์มโผล่วาบๆ ก่อนจะ redirect ไป LINE Login)
  isCheckingLine = signal(true);

  // ลบฟีเจอร์ "เพิ่มแผนกใหม่" แล้ว - ไม่เจอแผนกที่ต้องการให้เลือก "อื่นๆ (โปรดระบุ)" แทน

  // ซ่อนฟิลด์ที่ไม่บังคับไว้ก่อน (อีเมล/สถานที่/รายละเอียด/แนบรูป) ลดความรกตาให้ผู้ใช้ทั่วไปเห็นแต่สิ่งที่ต้องกรอกจริงๆ ก่อน

  // ไอคอนต่อแผนก ช่วยคนที่อ่านไม่คล่องจำจากรูปได้ - จับคู่จาก department_code ที่ seed ไว้
  // ชื่อไอคอนต้องตรงกับ case ที่มีใน <app-icon> (frontend/src/app/shared/icon/icon.ts)
  private readonly departmentIconMap: Record<string, string> = {
    pm: 'clipboard',
    sales: 'banknote',
    technician_support: 'wrench',
    network_support: 'radio',
    it_support: 'monitor',
    accounting: 'receipt',
    post_sales: 'gift',
    developer: 'code',
    procurement_hr: 'users',
  };

  departmentIcon(dept: Department): string {
    return this.departmentIconMap[dept.department_code] ?? 'building';
  }


  ticketForm!: FormGroup;
  attachedImages = signal<{ file: File; preview: string }[]>([]);

  // อ้างอิง element ของแต่ละ field (ตามลำดับ step 1-5) ใช้ auto-scroll ไปยัง field แรกที่ invalid ตอน submit ไม่ผ่าน
  @ViewChild('fullNameField') private fullNameField?: ElementRef<HTMLElement>;
  @ViewChild('departmentField') private departmentField?: ElementRef<HTMLElement>;
  @ViewChild('subjectField') private subjectField?: ElementRef<HTMLElement>;
  @ViewChild('contactField') private contactField?: ElementRef<HTMLElement>;
  @ViewChild('priorityField') private priorityField?: ElementRef<HTMLElement>;

  isSubmitting = signal(false);
  isSearching = signal(false);
  hasSearched = signal(false);

  // auto-search ตามที่พิมพ์ (debounce) แทนต้องกด Enter/ปุ่มค้นหา - กันยิง request ทุกตัวอักษร
  searchKeyword = '';
  private static readonly SEARCH_DEBOUNCE_MS = 400;
  private readonly debouncedSearch = debounce(
    (keyword: string) => this.onSearch(keyword),
    TicketFormComponent.SEARCH_DEBOUNCE_MS,
  );

  // ตั๋วที่เพิ่งส่งสำเร็จ - ใช้โชว์หน้าจอ "ส่งสำเร็จ" แบบเด่นชัด แทนที่จะพึ่ง toast เล็กๆ ที่หายไปเร็ว
  submittedTicket = signal<Ticket | null>(null);

  // กระดิ่งแจ้งเตือนฝั่งผู้แจ้ง - เก็บทั้งอ่านแล้ว/ยังไม่อ่าน mark-read เฉพาะตอนคลิกรายการ
  // real-time ผ่าน SSE + poll ทุก 20 วิเป็น fallback เผื่อ SSE หลุด/เบราว์เซอร์บล็อก
  userNotifications = signal<UserNotification[]>([]);
  userUnreadCount = signal(0);
  isUserNotificationPanelOpen = signal(false);
  userNotificationTab = signal<'work' | 'chat'>('work');
  private userNotificationPollHandle: ReturnType<typeof setInterval> | null = null;
  private readonly REPORTER_NOTIFICATION_POLL_MS = 12_000;
  /** ถ้า SSE ไม่ยิง event มาเลยในเวลานี้ (นับจาก connect/reconnect ล่าสุด) ถือว่าอาจหลุด - ให้ polling คุมแทน */
  private readonly REPORTER_SSE_STALE_MS = 45_000;
  private userEventSource: EventSource | null = null;
  private isUserSseConnected = false;
  private lastUserSseEventAt = 0;

  myTickets = signal<MyTicketSummary[]>([]);
  isMyTicketsOpen = signal(false);
  isLoadingMyTickets = signal(false);
  private hasLoadedMyTickets = false;

  // กันกดส่งฟอร์มซ้ำ (double-submit / เน็ตหลุดแล้วกดใหม่) - สร้างใหม่ 1 ค่าต่อการเปิดฟอร์ม 1 รอบ
  private idempotency_key = createUuid();

  searchResultTickets = signal<PublicTicketResult[]>([]);
  statusFilter = signal<TicketStatus | 'all'>('all');
  confirmingTicketId = signal<string | null>(null);

  // เปิดแชทได้ทีละ 1 ตั๋วเท่านั้น (accordion)
  openChatTicketId = signal<string | null>(null);
  ticketChatMessages = signal<TicketMessage[]>([]);
  ticketChatUnreadCount = signal(0);
  isChatTicketPickerOpen = signal(false);
  isLoadingChat = signal(false);
  isSendingChat = signal(false);
  chatDraftMessage = '';
  private chatEventSource: EventSource | null = null;
  private chatPollHandle: ReturnType<typeof setInterval> | null = null;
  private isChatPollInFlight = false;
  @ViewChild('ticketChatMessagesEl') private ticketChatMessagesEl?: ElementRef<HTMLDivElement>;
  private shouldScrollTicketChatToBottom = false;

  // ลิงก์กลุ่ม LINE ไว้ให้ผู้แจ้งติดต่อแอดมิน / แจ้งว่ายังไม่ถูกแก้ไข (ตอนสถานะ "รอผู้แจ้งยืนยัน")
  readonly lineGroupUrl = 'https://line.me/ti/g/5UeMzXjLAk';

  // ยุบเป็นปุ่มเล็กตอนปกติ - แผงแสดงภาพรวมทั้งระบบ ไม่ใช่ตั๋วของผู้แจ้งคนนี้เอง
  activityFeedCount = signal(0);
  activityFeedAdmins = signal<ActivityFeedAdmin[]>([]);
  isActivityFeedOpen = signal(false);
  private activityFeedPollHandle: ReturnType<typeof setInterval> | null = null;
  private readonly ACTIVITY_FEED_POLL_MS = 30_000;

  toggleActivityFeed(): void {
    this.isActivityFeedOpen.set(!this.isActivityFeedOpen());
  }

  private loadActivityFeed(): void {
    this.ticketService.activityFeed().subscribe({
      next: (feed) => {
        this.activityFeedCount.set(feed.active_count);
        this.activityFeedAdmins.set(feed.admins);
      },
      error: () => {
        // เงียบไว้พอ - ปุ่ม bubble เป็นแค่ของตกแต่งบอกสถานะ ไม่ควร error มาบล็อกการใช้งานฟอร์มหลัก
      },
    });

    if (!this.activityFeedPollHandle) {
      this.activityFeedPollHandle = setInterval(() => this.loadActivityFeed(), this.ACTIVITY_FEED_POLL_MS);
    }
  }

  // ใช้ getter ธรรมดา ไม่ใช้ computed() เพราะค่ามาจาก FormControl.value ซึ่งไม่ใช่ signal
  // computed() จะไม่ track การเปลี่ยนแปลงนี้ - ให้ CD รอบปกติจาก ReactiveFormsModule พาค่าล่าสุดมาแทน
  get isUrgent(): boolean {
    return this.ticketForm?.get('priority')?.value === 'urgent';
  }

  // นับขั้นที่กรอกผ่านแล้วจาก step-num 1-5 เพื่อโชว์ progress ที่หัวฟอร์ม (valid = ผ่านขั้นนั้น)
  get completedStepCount(): number {
    if (!this.ticketForm) return 0;
    const steps = ['full_name', 'department_id', 'subject', 'contact', 'priority'];
    return steps.filter((name) => this.ticketForm.get(name)?.valid).length;
  }

  protected readonly totalSteps = 5;

  selectImpactLevel(level: TicketImpactLevel): void {
    const ctrl = this.ticketForm.get('impact_level');
    ctrl?.setValue(level);
    ctrl?.markAsTouched();
  }

  ngOnInit(): void {
    // ความยาวต้องตรงกับ @MaxLength ฝั่ง backend เป๊ะ ให้ผู้ใช้เห็น error ในฟอร์มก่อนกดส่ง
    this.ticketForm = this.fb.group({
      full_name: ['', [Validators.required, Validators.minLength(3)]],
      department_id: ['', Validators.required],
      contact: ['', Validators.required],
      location: ['', [Validators.required, Validators.maxLength(200)]],
      priority: ['normal', Validators.required],
      urgent_detail: ['', Validators.maxLength(1000)],
      impact_level: [''],
      deadline_note: ['', Validators.maxLength(200)],
      deadline_date: [''],
      urgent_phone: ['', Validators.maxLength(50)],
      subject: ['', [Validators.required, Validators.maxLength(300)]],
      description: ['', Validators.maxLength(2000)],
      custom_department_note: [''],
    });

    // เลือก "เร่งด่วน" = บังคับเหตุผล + ระดับผลกระทบ + เบอร์ติดต่อด่วน
    // ไม่เร่งด่วนต้องล้างค่าที่เคยกรอกด้วย กันข้อมูลเก่าหลงติดไปกับตั๋วที่เป็น "ปกติ"
    this.ticketForm.get('priority')?.valueChanges.subscribe((value) => {
      const urgentDetailCtrl = this.ticketForm.get('urgent_detail');
      const impactLevelCtrl = this.ticketForm.get('impact_level');
      const urgentPhoneCtrl = this.ticketForm.get('urgent_phone');

      if (value === 'urgent') {
        // ต้องใส่ maxLength กำกับทุกครั้ง ไม่งั้น setValidators() จะทับของเดิมที่ตั้งไว้ตอนสร้างฟอร์มจนหายไปเงียบๆ
        urgentDetailCtrl?.setValidators([Validators.required, Validators.maxLength(1000)]);
        impactLevelCtrl?.setValidators([Validators.required]);
        urgentPhoneCtrl?.setValidators([Validators.required, Validators.maxLength(50)]);
      } else {
        urgentDetailCtrl?.setValidators([Validators.maxLength(1000)]);
        impactLevelCtrl?.clearValidators();
        urgentPhoneCtrl?.setValidators([Validators.maxLength(50)]);
        urgentDetailCtrl?.setValue('');
        impactLevelCtrl?.setValue('');
        urgentPhoneCtrl?.setValue('');
        this.ticketForm.get('deadline_note')?.setValue('');
        this.ticketForm.get('deadline_date')?.setValue('');
      }
      urgentDetailCtrl?.updateValueAndValidity();
      impactLevelCtrl?.updateValueAndValidity();
      urgentPhoneCtrl?.updateValueAndValidity();
    });

    this.loadDepartments();
    this.initLiff();
    this.loadActivityFeed();
  }

  ngOnDestroy(): void {
    if (this.userNotificationPollHandle) {
      clearInterval(this.userNotificationPollHandle);
    }
    if (this.activityFeedPollHandle) {
      clearInterval(this.activityFeedPollHandle);
    }
    this.userEventSource?.close();
    this.chatEventSource?.close();
    if (this.chatPollHandle) clearInterval(this.chatPollHandle);
    this.debouncedSearch.cancel();
  }

  openFloatingChat(ticket_id: string): void {
    this.chatEventSource?.close();
    this.chatEventSource = null;
    this.openChatTicketId.set(ticket_id);
    this.chatDraftMessage = '';
    this.ticketChatMessages.set([]);
    this.loadTicketChatHistory(ticket_id);
    // LINE WebView ตัด long-lived EventSource บ่อย ทำให้ tunnel มี stream error ต่อเนื่อง
    // polling ด้านล่างเพียงพอสำหรับผู้แจ้งและเสถียรกว่าในมือถือ
    if (!this.liffService.isInClient) this.connectChatSse(ticket_id);
    this.startChatPolling(ticket_id);
  }

  chattableTickets(): PublicTicketResult[] {
    return this.searchResultTickets().filter((t) => t.is_own_ticket && t.has_assignee && t.status !== 'closed');
  }

  selectChatTicket(event: Event): void {
    const ticket_id = (event.target as HTMLSelectElement).value;
    if (ticket_id) this.openFloatingChat(ticket_id);
    this.isChatTicketPickerOpen.set(false);
  }

  toggleChatTicketPicker(): void { this.isChatTicketPickerOpen.update((open) => !open); }

  chooseChatTicket(ticket_id: string): void {
    this.openFloatingChat(ticket_id);
    this.isChatTicketPickerOpen.set(false);
  }

  closeFloatingChat(): void {
    this.openChatTicketId.set(null);
    this.chatEventSource?.close();
    this.chatEventSource = null;
    if (this.chatPollHandle) {
      clearInterval(this.chatPollHandle);
      this.chatPollHandle = null;
    }
  }

  openChatTicketNo(): string {
    const id = this.openChatTicketId();
    return this.searchResultTickets().find((t) => t.ticket_id === id)?.ticket_no ?? '';
  }

  /** สถานะของตั๋วที่กำลังเปิดแชทลอยอยู่ - ใช้ตัดสินใจว่าควร disable ช่องพิมพ์ไหม (ตั๋วปิดแล้ว = read-only) */
  openChatTicketStatus(): TicketStatus | null {
    const id = this.openChatTicketId();
    return this.searchResultTickets().find((t) => t.ticket_id === id)?.status ?? null;
  }

  /** ตั๋วล่าสุดที่แชทได้ (มี assignee แล้ว + เป็นของตัวเอง) - ใช้โชว์ปุ่มลอยมุมขวาล่าง */
  latestChattableTicketId(): string | null {
    const chattable = this.searchResultTickets().filter((t) => t.is_own_ticket && t.has_assignee && t.status !== 'closed');
    if (chattable.length === 0) return null;
    return chattable[0].ticket_id;
  }

  private loadTicketChatHistory(ticket_id: string): void {
    const idToken = this.liffService.idToken;
    if (!idToken) {
      this.toast.error('กรุณา login ผ่าน LINE ก่อนใช้งานแชท');
      return;
    }
    this.isLoadingChat.set(true);
    this.ticketChatService.getHistoryForUser(ticket_id, idToken).subscribe({
      next: (res) => {
        this.isLoadingChat.set(false);
        this.ticketChatMessages.set(res.items);
        this.shouldScrollTicketChatToBottom = true;
        this.scrollTicketChatToBottomSoon();
      },
      error: () => {
        this.isLoadingChat.set(false);
        this.toast.error('โหลดประวัติแชทไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      },
    });
    this.ticketChatService.markReadByUser(ticket_id, idToken).subscribe({
      error: () => {
      },
    });
  }

  sendTicketChatMessage(ticket_id: string): void {
    const message = this.chatDraftMessage.trim();
    if (!message) return;
    const idToken = this.liffService.idToken;
    if (!idToken) {
      this.toast.error('กรุณา login ผ่าน LINE ก่อนใช้งานแชท');
      return;
    }
    this.isSendingChat.set(true);
    this.ticketChatService.sendFromUser(ticket_id, idToken, message).subscribe({
      next: (saved) => {
        this.isSendingChat.set(false);
        this.chatDraftMessage = '';
        // เผื่อ SSE ของตัวเองมาช้า/ไม่มา - append ข้อความที่เพิ่งส่งเองทันที (กัน duplicate ด้วย id check ใน onmessage)
        this.ticketChatMessages.update((list) =>
          list.some((m) => m.ticket_message_id === saved.ticket_message_id) ? list : [...list, saved],
        );
        this.shouldScrollTicketChatToBottom = true;
        this.scrollTicketChatToBottomSoon();
      },
      error: (err) => {
        this.isSendingChat.set(false);
        const msg = err?.error?.message || 'ส่งข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
        this.toast.error(msg);
      },
    });
  }

  private connectChatSse(ticket_id: string): void {
    const idToken = this.liffService.idToken;
    if (!idToken || typeof EventSource === 'undefined') return;
    try {
      this.chatEventSource = new EventSource(this.ticketChatService.userStreamUrl(ticket_id, idToken));
      this.chatEventSource.onmessage = (evt) => {
        try {
          const message = JSON.parse(evt.data) as TicketMessage;
          this.ticketChatMessages.update((list) =>
            list.some((m) => m.ticket_message_id === message.ticket_message_id) ? list : [...list, message],
          );
          this.shouldScrollTicketChatToBottom = true;
          this.scrollTicketChatToBottomSoon();
          // ข้อความจากแอดมินเข้ามาขณะเปิดหน้าแชทอยู่ - mark อ่านทันที (ไม่ต้องรอ toggle เปิดใหม่)
          if (message.sender_type === 'admin') {
            this.ticketChatService.markReadByUser(ticket_id, idToken).subscribe({ error: () => {} });
          }
        } catch {
          // ข้อความ SSE รูปแบบผิดปกติ - ข้ามไปเฉยๆ ไม่ทำให้ stream หลุด
        }
      };
    } catch {
      // เปิด SSE ไม่สำเร็จ - ผู้แจ้งยังกดรีเฟรช/toggle แผงแชทใหม่เพื่อโหลดประวัติล่าสุดเองได้
    }
  }

  /** Quick Tunnel บางรอบรับ REST ได้แต่ไม่ relay SSE event ออกมา จึง sync เฉพาะตอนเปิดแชท
   * ทุก 3 วินาทีเป็น safety net โดย merge ตาม id เพื่อไม่สร้างข้อความซ้ำกับ SSE */
  private startChatPolling(ticket_id: string): void {
    if (this.chatPollHandle) clearInterval(this.chatPollHandle);
    this.chatPollHandle = setInterval(() => this.syncTicketChatHistory(ticket_id), 3_000);
  }

  private syncTicketChatHistory(ticket_id: string): void {
    const idToken = this.liffService.idToken;
    if (this.openChatTicketId() !== ticket_id || !idToken || this.isChatPollInFlight) return;
    this.isChatPollInFlight = true;
    this.ticketChatService.getHistoryForUser(ticket_id, idToken).subscribe({
      next: (res) => {
        this.isChatPollInFlight = false;
        const currentIds = new Set(this.ticketChatMessages().map((message) => message.ticket_message_id));
        const incoming = res.items.filter((message) => !currentIds.has(message.ticket_message_id));
        if (incoming.length === 0) return;
        this.ticketChatMessages.update((list) => [...list, ...incoming]);
        this.shouldScrollTicketChatToBottom = true;
        this.scrollTicketChatToBottomSoon();
        if (incoming.some((message) => message.sender_type === 'admin')) {
          this.ticketChatService.markReadByUser(ticket_id, idToken).subscribe({ error: () => {} });
        }
      },
      error: () => {
        this.isChatPollInFlight = false;
      },
    });
  }

  /** ใช้ setTimeout(0) แทนพึ่ง ngAfterViewChecked เพราะข้อความจาก SSE อาจอัปเดต signal
   *  ตอนที่ view ยังไม่ทัน re-render */
  private scrollTicketChatToBottomSoon(): void {
    const scroll = () => {
      const el = this.ticketChatMessagesEl?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    };
    // Angular อาจวาด bubble ใหม่หลัง signal update อีกหนึ่งรอบ จึงเลื่อนซ้ำหลัง layout เสร็จ
    setTimeout(scroll, 0);
    setTimeout(scroll, 60);
    setTimeout(scroll, 180);
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollTicketChatToBottom && this.ticketChatMessagesEl) {
      this.shouldScrollTicketChatToBottom = false;
      const el = this.ticketChatMessagesEl.nativeElement;
      el.scrollTop = el.scrollHeight;
    }
  }

  // เช็ค LIFF แบบไม่บังคับก่อน (ไม่ redirect) เพื่อไม่ให้แท็บ "ติดตามสถานะ" โดนบล็อกไปด้วย
  private async initLiff(): Promise<void> {
    try {
      await this.liffService.init({ forceLogin: false });

      const profile = this.liffService.profile();
      if (profile) {
        // ใช้ชื่อจาก LINE เป็นชื่อผู้แจ้งเสมอและล็อกไม่ให้แก้ กันสวมรอยแจ้งแทนคนอื่น
        // ส่วนช่องทางติดต่อกลับให้กรอกเอง (LINE ไม่มีเบอร์โทรให้)
        this.ticketForm.patchValue({
          full_name: profile.displayName,
        });
        this.ticketForm.get('full_name')?.disable();
        const idToken = this.liffService.idToken;
        if (idToken) this.loadUserNotifications(idToken);
      } else {
        // ไม่มี LINE profile (fallback กรณี LIFF ใช้งานไม่ได้) - ให้กรอกชื่อเองได้ตามปกติ
        this.ticketForm.get('full_name')?.enable();
      }

      if (this.activeTab() === 'submit' && !this.liffService.isUnavailable() && !this.liffService.isLoggedIn()) {
        const navigated = await this.router.navigate(['/line-login']);
        if (navigated) return;
        console.error('[ticket-form] เปิดหน้า LINE login ไม่สำเร็จ');
      }
    } catch (err) {
      console.error('[ticket-form] ตรวจสอบ LINE session ล้มเหลว:', err);
      this.ticketForm.get('full_name')?.enable();
    } finally {
      // ปิด loading เสมอ รวมถึงกรณี router ปฏิเสธ navigation หรือ LIFF เกิด error นอก service
      this.isCheckingLine.set(false);
    }
  }

  onChatKeydown(event: Event, ticket_id: string): void {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.shiftKey || keyboardEvent.isComposing) return;
    event.preventDefault();
    this.sendTicketChatMessage(ticket_id);
  }

  // ID token อายุสั้น (หลักสิบนาที) ทุกจุดที่ใช้ต้องดึงค่าสดจาก LIFF SDK เอง ห้าม cache ค่าเก่าไว้ยิงซ้ำ
  private loadUserNotifications(_initialIdToken: string): void {
    const fetchAndLoad = () => {
      const idToken = this.liffService.idToken;
      if (!idToken) return;
      this.userNotificationService.listRecent(idToken).subscribe({
        next: (res) => {
          const previousIds = new Set(this.userNotifications().map((n) => n.user_notification_id));
          const hasNewNotifications = this.userNotifications().length > 0 && res.items.some((n) => !previousIds.has(n.user_notification_id));
          this.userNotifications.set(res.items);
          this.userUnreadCount.set(res.unread_count);
          if (hasNewNotifications) this.notificationSound.play();
        },
        error: () => {
        },
      });
    };

    fetchAndLoad();
    // ไม่เปิด SSE ใน LINE WebView: WebView มักยกเลิก connection เองและทำให้เกิด
    // reconnect loop/หน้าค้างผ่าน Quick Tunnel ให้ polling ทำหน้าที่แทน
    if (!this.liffService.isInClient) this.connectUserSse(fetchAndLoad);

    // Polling fallback: ทำงานตลอดเวลาแต่เบากว่าถ้า SSE ยังสดอยู่ (กันยิง GET ซ้ำซ้อนโดยไม่จำเป็น)
    if (!this.userNotificationPollHandle) {
      this.userNotificationPollHandle = setInterval(() => {
        const sseIsFresh = Date.now() - this.lastUserSseEventAt < this.REPORTER_SSE_STALE_MS;
        if (!this.isUserSseConnected || !sseIsFresh) {
          fetchAndLoad();
        }
      }, this.REPORTER_NOTIFICATION_POLL_MS);
    }
  }

  /** ผู้แจ้งไม่มี JWT จึงส่ง line_id_token ผ่าน query param (backend verify เอง)
   *  token หมดอายุระหว่างเปิดค้าง = server ปิด connection เงียบๆ ให้ polling fallback คุมต่อ */
  private connectUserSse(onEvent: () => void): void {
    const idToken = this.liffService.idToken;
    if (!idToken || typeof EventSource === 'undefined') return;

    try {
      this.userEventSource = new EventSource(
        `${environment.apiUrl}/users/notifications/stream?line_id_token=${encodeURIComponent(idToken)}`,
      );

      this.userEventSource.onopen = () => {
        this.isUserSseConnected = true;
        this.lastUserSseEventAt = Date.now();
      };

      this.userEventSource.onmessage = () => {
        // ไม่ต้อง parse payload เอง - แค่รู้ว่ามีอะไรเปลี่ยน แล้วไปโหลดรายการเต็มจาก REST endpoint ต่อ
        this.lastUserSseEventAt = Date.now();
        onEvent();
      };

      this.userEventSource.onerror = () => {
        // เบราว์เซอร์ reconnect ให้เองตามสเปก SSE แต่จะใช้ query param เดิมที่ token อาจหมดอายุแล้ว
        // แค่ mark ว่าไม่สดไว้ ให้ polling fallback คุมแทน
        this.isUserSseConnected = false;
      };
    } catch {
      this.isUserSseConnected = false;
    }
  }

  toggleUserNotificationPanel(): void {
    this.isUserNotificationPanelOpen.set(!this.isUserNotificationPanelOpen());
  }

  closeUserNotificationPanel(): void {
    this.isUserNotificationPanelOpen.set(false);
  }

  isUserChatNotification(n: UserNotification): boolean { return /ข้อความใหม่|เจ้าหน้าที่ตอบ|แชท/i.test(n.message); }
  visibleUserNotifications(): UserNotification[] { return this.userNotifications().filter((n) => this.userNotificationTab() === 'chat' ? this.isUserChatNotification(n) : !this.isUserChatNotification(n)); }
  userUnreadForTab(tab: 'work' | 'chat'): number { return this.userNotifications().filter((n) => !n.is_read && (tab === 'chat' ? this.isUserChatNotification(n) : !this.isUserChatNotification(n))).length; }

  openUserNotification(notification: UserNotification): void {
    const idToken = this.liffService.idToken;
    if (idToken && !notification.is_read) {
      this.userNotificationService.markRead(idToken, notification.user_notification_id).subscribe({
        next: () => {
          this.userNotifications.set(
            this.userNotifications().map((n) =>
              n.user_notification_id === notification.user_notification_id ? { ...n, is_read: true } : n,
            ),
          );
          this.userUnreadCount.set(Math.max(0, this.userUnreadCount() - 1));
        },
        error: () => {
        },
      });
    }
    this.isUserNotificationPanelOpen.set(false);
    this.goToTicketFromNotification(notification.ticket_id, idToken ?? undefined, this.isUserChatNotification(notification));
  }

  // endpoint ค้นหาสาธารณะรับแค่ ticket_no ไม่รับ ticket_id จึงต้องหา ticket_no จาก myTickets ก่อน
  private goToTicketFromNotification(ticket_id: string, line_id_token?: string, openChat = false): void {
    const cached = this.myTickets().find((t) => t.ticket_id === ticket_id);
    if (cached) {
      this.activeTab.set('track');
      this.onSearch(cached.ticket_no);
      this.openChatAfterSearch(cached.ticket_id, openChat);
      return;
    }

    if (!line_id_token) return;

    this.ticketService.mine(line_id_token).subscribe({
      next: (tickets) => {
        this.myTickets.set(tickets);
        const match = tickets.find((t) => t.ticket_id === ticket_id);
        this.activeTab.set('track');
        if (match) {
          this.onSearch(match.ticket_no);
          if (match) this.openChatAfterSearch(match.ticket_id, openChat);
        }
      },
      error: () => {
        this.activeTab.set('track');
      },
    });
  }

  private openChatAfterSearch(ticket_id: string, openChat: boolean): void {
    if (!openChat) return;
    // ผลค้นหาถูกอัปเดตแบบ async ให้รอ Angular วาดรายการก่อนเปิดห้องที่ตรงกับแจ้งเตือน
    setTimeout(() => {
      const found = this.searchResultTickets().find((ticket) => ticket.ticket_id === ticket_id && ticket.has_assignee);
      if (found) this.openFloatingChat(found.ticket_id);
    }, 250);
  }

  markAllUserNotificationsRead(): void {
    const idToken = this.liffService.idToken;
    if (!idToken) return;
    this.userNotificationService.markAllRead(idToken).subscribe({
      next: () => {
        this.userNotifications.set(this.userNotifications().map((n) => ({ ...n, is_read: true })));
        this.userUnreadCount.set(0);
      },
      error: () => {
      },
    });
  }

  // เปิด/ปิด popup "ตั๋วที่เคยแจ้งของฉัน" - โหลดข้อมูลครั้งแรกที่เปิดเท่านั้น (แคชไว้ในรอบเปิดฟอร์มนี้)
  toggleMyTickets(): void {
    const opening = !this.isMyTicketsOpen();
    this.isMyTicketsOpen.set(opening);
    if (opening && !this.hasLoadedMyTickets) {
      this.loadMyTickets();
    }
  }

  closeMyTickets(): void {
    this.isMyTicketsOpen.set(false);
  }

  private loadMyTickets(): void {
    const idToken = this.liffService.idToken;
    if (!idToken) return;
    runRequest(this.toast, this.isLoadingMyTickets, this.ticketService.mine(idToken), {
      onSuccess: (tickets) => {
        this.myTickets.set(tickets);
        this.hasLoadedMyTickets = true;
      },
      errorMessage: 'โหลดรายการตั๋วที่เคยแจ้งไม่สำเร็จ',
    });
  }

  openMyTicket(ticket_no: string): void {
    this.isMyTicketsOpen.set(false);
    this.activeTab.set('track');
    this.onSearch(ticket_no);
  }

  // reload หน้าใหม่ทั้งหมดให้ล้าง state สะอาดที่สุด แล้วแท็บแจ้งปัญหาจะบังคับ login ใหม่เอง
  logoutFromLine(): void {
    this.liffService.logout();
    window.location.reload();
  }

  private loadDepartments(): void {
    runRequest(this.toast, this.isLoadingDepartments, this.departmentService.list(), {
      onSuccess: (depts) => {
        this.departments.set(depts);
        if (depts.length === 0) {
          console.warn(
            '[ticket-form] GET /departments คืนค่าว่างเปล่า - ตรวจสอบว่ารัน "npm run seed" ที่ backend แล้วหรือยัง',
          );
        }
      },
      onError: (err) => console.error('[ticket-form] โหลดรายชื่อแผนกไม่สำเร็จ:', err),
      errorMessage: 'โหลดรายชื่อแผนกไม่สำเร็จ ตรวจสอบว่า backend รันอยู่หรือไม่ (ดู console)',
    });
  }

  // เทียบว่าปุ่มแผนกนี้ถูกเลือกอยู่หรือไม่ (ค่าใน FormControl เก็บเป็น string เสมอ ส่วน dept.department_id เป็น number)
  isDepartmentSelected(department_id: number): boolean {
    return this.ticketForm.get('department_id')?.value === String(department_id);
  }

  // แผนก "อื่นๆ (โปรดระบุ)" -> โชว์ช่องให้พิมพ์ชื่อแผนกเอง (แทนฟีเจอร์สร้างแผนกถาวรที่ถูกลบไปแล้ว)
  get isOtherDepartmentSelected(): boolean {
    const selectedId = this.ticketForm?.get('department_id')?.value;
    if (!selectedId) return false;
    const dept = this.departments().find((d) => String(d.department_id) === selectedId);
    return dept?.department_code === 'other';
  }

  // เลือกแผนกจากปุ่มใหญ่ (แทนการใช้ <select> เดิม เพื่อให้เด็ก/ผู้สูงอายุแตะเลือกได้ง่ายกว่า)
  selectDepartment(department_id: number): void {
    this.ticketForm.get('department_id')?.setValue(String(department_id));
    this.ticketForm.get('department_id')?.markAsTouched();

    const customNoteCtrl = this.ticketForm.get('custom_department_note');
    const dept = this.departments().find((d) => d.department_id === department_id);
    if (dept?.department_code === 'other') {
      customNoteCtrl?.setValidators([Validators.required, Validators.maxLength(100)]);
    } else {
      customNoteCtrl?.clearValidators();
      customNoteCtrl?.setValue('');
    }
    customNoteCtrl?.updateValueAndValidity();
  }

  onSubjectInput(): void {
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files || files.length === 0) return;

    if (this.attachedImages().length + files.length > 5) {
      this.toast.error('คุณสามารถแนบรูปภาพได้สูงสุด 5 รูปเท่านั้น');
      input.value = '';
      return;
    }

    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) {
        this.toast.error('กรุณาเลือกเฉพาะไฟล์รูปภาพ');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        this.toast.error(`ไฟล์ ${file.name} มีขนาดใหญ่เกิน 5MB`);
        return;
      }

      const reader = new FileReader();
      reader.onload = (e: ProgressEvent<FileReader>) => {
        this.attachedImages.update((imgs) => [
          ...imgs,
          { file, preview: e.target?.result as string },
        ]);
      };
      reader.readAsDataURL(file);
    });

    input.value = '';
  }

  removeImage(index: number): void {
    this.attachedImages.update((imgs) => imgs.filter((_, i) => i !== index));
  }

  onSubmit(): void {
    const line_id_token = this.liffService.idToken;
    if (!line_id_token) {
      this.toast.error('เซสชัน LINE หมดอายุ กรุณาเข้าสู่ระบบใหม่ก่อนส่งข้อมูล');
      this.router.navigate(['/line-login']);
      return;
    }

    if (this.ticketForm.invalid) {
      this.ticketForm.markAllAsTouched();
      this.toast.error('กรุณากรอกข้อมูลในช่องที่จำเป็น (*) ให้ครบถ้วน');
      this.scrollToFirstInvalidField();
      return;
    }

    const value = this.ticketForm.getRawValue();

    const request$ = this.ticketService.create({
      full_name: value.full_name,
      department_id: Number(value.department_id),
      contact: value.contact,
      location: value.location || undefined,
      priority: value.priority,
      urgent_detail: value.priority === 'urgent' ? value.urgent_detail : undefined,
      impact_level: value.priority === 'urgent' ? value.impact_level : undefined,
      deadline_note: value.priority === 'urgent' ? value.deadline_note || undefined : undefined,
      deadline_date: value.priority === 'urgent' ? value.deadline_date || undefined : undefined,
      urgent_phone: value.priority === 'urgent' ? value.urgent_phone : undefined,
      subject: value.subject,
      description: value.description || undefined,
      custom_department_note: this.isOtherDepartmentSelected ? value.custom_department_note || undefined : undefined,
      images: this.attachedImages().map((img) => img.file),
      selected_symptoms: [],
      line_id_token,
      idempotency_key: this.idempotency_key,
    });

    runRequest(this.toast, this.isSubmitting, request$, {
      onSuccess: (ticket) => {
        this.submittedTicket.set(ticket);
        this.idempotency_key = createUuid(); // เผื่อกดแจ้งปัญหาใหม่ต่อ กันชนกับรอบก่อนหน้า
        this.ticketForm.reset({
          priority: 'normal',
          department_id: '',
          impact_level: '',
          deadline_note: '',
          deadline_date: '',
          urgent_phone: '',
          custom_department_note: '',
        });
        // reset() clears full_name value too (but not its disabled state) - if LINE profile exists, patch the name back in
        const currentProfile = this.liffService.profile();
        if (currentProfile) {
          this.ticketForm.patchValue({ full_name: currentProfile.displayName });
        }
        this.attachedImages.set([]);

        // เผื่อผู้แจ้งเปิด popup "ตั๋วที่เคยแจ้งของฉัน" ต่อ ให้เห็นตั๋วที่เพิ่งส่งอยู่บนสุดทันที ไม่ต้องรอโหลดใหม่
        if (!ticket.is_duplicate) {
          this.myTickets.update((list) => [
            {
              ticket_id: ticket.ticket_id,
              ticket_no: ticket.ticket_no,
              subject: ticket.subject,
              selected_symptoms: ticket.selected_symptoms ?? [],
              status: ticket.status,
              department: ticket.department,
              created_at: ticket.created_at,
            },
            ...list,
          ]);
          this.hasLoadedMyTickets = true;
        }
      },
      successMessage: (ticket) =>
        ticket.is_duplicate
          ? 'พบตั๋วเดิมของคุณที่ยังไม่ปิดอยู่แล้ว พาไปดูตั๋วเดิมให้เลย'
          : 'ส่งเรื่องเรียบร้อยแล้ว!',
      errorMessage: 'ส่งข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
    });
  }

  // เลื่อนไป field แรกที่ invalid ให้อัตโนมัติ (ลำดับตาม step-num 1-5) แทนให้ผู้ใช้ scroll หาเอง
  private scrollToFirstInvalidField(): void {
    const orderedFields: Array<[string, ElementRef<HTMLElement> | undefined]> = [
      ['full_name', this.fullNameField],
      ['department_id', this.departmentField],
      ['subject', this.subjectField],
      ['contact', this.contactField],
      ['priority', this.priorityField],
    ];

    const firstInvalid = orderedFields.find(([name]) => this.ticketForm.get(name)?.invalid);
    const target = firstInvalid?.[1]?.nativeElement;

    if (target) {
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
    }
  }

  startNewTicket(): void {
    this.submittedTicket.set(null);
  }

  trackSubmittedTicket(): void {
    const ticket = this.submittedTicket();
    if (!ticket) return;
    this.submittedTicket.set(null);
    this.activeTab.set('track');
    this.onSearch(ticket.ticket_no);
  }

  // ส่ง ID token ไปด้วยถ้ามี ให้ backend คำนวณ is_own_ticket กลับมา - โชว์ปุ่มยืนยันเฉพาะตั๋วของตัวเอง
  // ไม่กรอกคำค้นเลย: login อยู่ = backend คืนตั๋วทั้งหมดของคนนั้น / ยังไม่ login = เคลียร์ผลลัพธ์
  onSearch(keyword: string): void {
    const trimmedKeyword = keyword.trim();
    const line_id_token = this.liffService.idToken;

    if (!trimmedKeyword && !line_id_token) {
      this.searchResultTickets.set([]);
      this.hasSearched.set(false);
      return;
    }
    this.hasSearched.set(true);
    runRequest(this.toast, this.isSearching, this.ticketService.search(trimmedKeyword, line_id_token), {
      onSuccess: (results) => this.searchResultTickets.set(results),
      errorMessage: 'ค้นหาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
    });
  }

  /** auto-search แบบ debounce (ปุ่ม "ค้นหา" ยังกดเองได้ถ้าไม่อยากรอ debounce) */
  onSearchInputChange(): void {
    this.debouncedSearch(this.searchKeyword);
  }

  confirmTicketResolution(ticket_id: string): void {
    const line_id_token = this.liffService.idToken;
    if (!line_id_token) {
      this.toast.error('กรุณา login ผ่าน LINE ก่อนยืนยัน');
      return;
    }
    const request$ = this.ticketService.confirmResolution(ticket_id, line_id_token);
    runRequest(this.toast, (busy) => this.confirmingTicketId.set(busy ? ticket_id : null), request$, {
      onSuccess: () =>
        this.searchResultTickets.update((list) =>
          list.map((t) => (t.ticket_id === ticket_id ? { ...t, status: 'closed' } : t)),
        ),
      successMessage: 'ยืนยันเรียบร้อย ขอบคุณที่แจ้งกลับมาครับ',
      errorMessage: 'ยืนยันไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
    });
  }

  get filteredTickets(): PublicTicketResult[] {
    const filter = this.statusFilter();
    if (filter === 'all') return this.searchResultTickets();
    return this.searchResultTickets().filter((t) => t.status === filter);
  }

  get statusFilterOptions(): Array<{ value: TicketStatus | 'all'; label: string }> {
    return [
      { value: 'all', label: 'ทั้งหมด' },
      { value: 'open', label: this.statusLabels.open },
      { value: 'in_progress', label: this.statusLabels.in_progress },
      { value: 'waiting', label: this.statusLabels.waiting },
      { value: 'forwarded', label: this.statusLabels.forwarded },
      { value: 'pending_confirmation', label: this.statusLabels.pending_confirmation },
      { value: 'closed', label: this.statusLabels.closed },
    ];
  }
}
