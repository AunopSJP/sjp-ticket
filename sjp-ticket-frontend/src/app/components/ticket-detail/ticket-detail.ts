import { Component, OnInit, OnDestroy, inject, signal, computed, ViewChild, ElementRef, AfterViewChecked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { TicketService } from '../../core/services/ticket.service';
import { DepartmentService } from '../../core/services/department.service';
import { AdminService } from '../../core/services/admin.service';
import { AdminAccount } from '../../core/models/user.model';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { TicketChatService } from '../../core/services/ticket-chat.service';
import { Department } from '../../core/models/department.model';
import { IMPACT_LEVEL_LABEL_TH, PRIORITY_LABEL_TH, STATUS_LABEL_TH, Ticket } from '../../core/models/ticket.model';
import { TicketMessage } from '../../core/models/notification.model';
import { environment } from '../../../environments/environment';
import { runRequest } from '../../core/utils/request-runner';
import { Icon } from '../../shared/icon/icon';

@Component({
  selector: 'app-ticket-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, Icon],
  templateUrl: './ticket-detail.html',
  styleUrl: './ticket-detail.css',
})
export class TicketDetailComponent implements OnInit, OnDestroy, AfterViewChecked {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ticketService = inject(TicketService);
  private readonly departmentService = inject(DepartmentService);
  private readonly adminService = inject(AdminService);
  private readonly toast = inject(ToastService);
  protected readonly authService = inject(AuthService);
  private readonly ticketChatService = inject(TicketChatService);
  private readonly http = inject(HttpClient);

  protected readonly statusLabels = STATUS_LABEL_TH;
  protected readonly priorityLabels = PRIORITY_LABEL_TH;
  protected readonly impactLevelLabels = IMPACT_LEVEL_LABEL_TH;
  protected readonly filesUrl = environment.filesUrl;

  /** รูปแนบเก็บเป็น path แบบ relative (/api/uploads/tickets/xxx.jpg) ใช้กับ <img src> ได้ตรงๆ
   *  เผื่อมีข้อมูลเก่าที่เป็น URL เต็ม (ขึ้นต้นด้วย http) ให้ใช้ค่านั้นตามเดิม ไม่ต้องเติม prefix ซ้ำ */
  private readonly imageUrls = signal(new Map<number, string>());

  protected resolveImageUrl(file_path: string, imageId?: number): string {
    if (!imageId) return /^https?:\/\//i.test(file_path) ? file_path : `${this.filesUrl}${file_path}`;
    const cached = this.imageUrls().get(imageId);
    if (cached) return cached;
    this.http.get(`${this.filesUrl}/api/tickets/images/${imageId}`, { responseType: 'blob' }).subscribe({
      next: (blob) => this.imageUrls.update((urls) => new Map(urls).set(imageId, URL.createObjectURL(blob))),
    });
    return '';
  }

  ticket = signal<Ticket | null>(null);
  activeDetailTab = signal<'info' | 'actions'>('actions');

  setDetailTab(tab: 'info' | 'actions'): void { this.activeDetailTab.set(tab); }
  departments = signal<Department[]>([]);
  isLoading = signal(true);
  loadError = signal(false);
  // แยกสาเหตุ error ให้แอดมินเห็นชัด: 'not-found' = backend ตอบ 404 (ไม่มีตั๋วนี้/ถูกลบ)
  // 'connection' = ต่อเซิร์ฟเวอร์ไม่ได้
  loadErrorType = signal<'not-found' | 'connection' | null>(null);
  ticket_id = '';

  resolution_note = '';
  waitNote = '';
  forwardDepartmentId = '';
  assignUserId = '';
  admins = signal<AdminAccount[]>([]);
  forwardNote = '';

  /** รูปประกอบการดำเนินการ (ไม่บังคับ) แยกชุดตาม action เพราะแต่ละการ์ดยิง request เป็นอิสระต่อกัน
   *  จำกัด 5 รูป/5MB ต่อรูปเหมือนตอนแนบรูปหลักฐานตอนแจ้งปัญหา (ดู CreateTicketPayload) */
  resolveAttachedImages = signal<{ file: File; preview: string }[]>([]);
  waitAttachedImages = signal<{ file: File; preview: string }[]>([]);
  forwardAttachedImages = signal<{ file: File; preview: string }[]>([]);

  private addActionImages(
    files: FileList | null,
    signalRef: typeof this.resolveAttachedImages,
  ): void {
    if (!files || files.length === 0) return;

    if (signalRef().length + files.length > 5) {
      this.toast.error('แนบรูปภาพได้สูงสุด 5 รูปเท่านั้น');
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
      reader.onload = (e) => {
        signalRef.update((imgs) => [...imgs, { file, preview: e.target?.result as string }]);
      };
      reader.readAsDataURL(file);
    });
  }

  onResolveFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addActionImages(input.files, this.resolveAttachedImages);
    input.value = '';
  }

  onWaitFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addActionImages(input.files, this.waitAttachedImages);
    input.value = '';
  }

  onForwardFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addActionImages(input.files, this.forwardAttachedImages);
    input.value = '';
  }

  removeResolveImage(index: number): void {
    this.resolveAttachedImages.update((imgs) => imgs.filter((_, i) => i !== index));
  }

  removeWaitImage(index: number): void {
    this.waitAttachedImages.update((imgs) => imgs.filter((_, i) => i !== index));
  }

  removeForwardImage(index: number): void {
    this.forwardAttachedImages.update((imgs) => imgs.filter((_, i) => i !== index));
  }

  isAssigning = signal(false);
  isResolving = signal(false);
  isWaiting = signal(false);
  isForwarding = signal(false);

  /** ป๊อปอัพยืนยัน "กดดำเนินการต่อ" ก่อนยิง action จริงทุกครั้ง (assign/resolve/wait/forward)
   *  null = ไม่ได้เปิดอยู่ - เก็บ label + callback ที่จะเรียกจริงตอนกดยืนยันในโมดัล */
  pendingAction = signal<{ label: string; detail: string; run: () => void } | null>(null);

  confirmPendingAction(): void {
    const action = this.pendingAction();
    if (!action) return;
    this.pendingAction.set(null);
    action.run();
  }

  cancelPendingAction(): void {
    this.pendingAction.set(null);
  }

  /** รูปที่เปิดดูเต็มจอ (lightbox) - null = ไม่ได้เปิดอยู่ */
  lightboxImageUrl = signal<string | null>(null);

  openImageLightbox(url: string): void {
    this.lightboxImageUrl.set(url);
  }

  closeImageLightbox(): void {
    this.lightboxImageUrl.set(null);
  }

  isChatOpen = signal(false);
  chatMessages = signal<TicketMessage[]>([]);
  isLoadingChat = signal(false);
  isSendingChat = signal(false);
  chatDraftMessage = '';
  private chatEventSource: EventSource | null = null;
  private chatPollHandle: ReturnType<typeof setInterval> | null = null;
  private isChatPollInFlight = false;
  @ViewChild('chatMessagesEl') private chatMessagesEl?: ElementRef<HTMLDivElement>;
  private shouldScrollChatToBottom = false;

  private paramMapSub?: Subscription;

  ngOnInit(): void {
    this.departmentService.list().subscribe({
      next: (depts) => this.departments.set(depts),
    });
    if (this.canAssignToOtherAdmin) {
      this.adminService.list().subscribe({ next: (users) => this.admins.set(users.filter((u) => u.is_active)) });
    }

    // ต้อง subscribe route.paramMap ไม่ใช่อ่าน snapshot ครั้งเดียว - กดลิงก์ไปตั๋วใบอื่นจากหน้าตั๋วเดิม
    // (route เดียวกัน แค่ :id เปลี่ยน) Angular reuse component เดิม ngOnInit ไม่ทำงานซ้ำ หน้าจะค้างที่ตั๋วเก่า
    this.paramMapSub = this.route.paramMap.subscribe((params) => {
      const newTicketId = params.get('id') || '';
      if (newTicketId === this.ticket_id) {
        return;
      }
      this.ticket_id = newTicketId;
      this.resetTicketState();
      this.loadTicket();
    });
  }

  ngOnDestroy(): void {
    for (const url of this.imageUrls().values()) URL.revokeObjectURL(url);
    this.paramMapSub?.unsubscribe();
    this.chatEventSource?.close();
  }

  private resetTicketState(): void {
    this.ticket.set(null);
    this.resolution_note = '';
    this.waitNote = '';
    this.forwardDepartmentId = '';
    this.forwardNote = '';
    this.resolveAttachedImages.set([]);
    this.waitAttachedImages.set([]);
    this.forwardAttachedImages.set([]);
    this.lightboxImageUrl.set(null);
    // ปิดแชทของตั๋วเดิมเสมอเวลาสลับไปดูตั๋วใบอื่น (route :id เปลี่ยนแต่ component ถูก reuse)
    this.closeChat();
    this.chatMessages.set([]);
  }

  /** เจ้าของเคสคุยได้ และ Super Admin มีสิทธิ์ดูแล/ตอบได้ทุกตั๋ว */
  get isAssignee(): boolean {
    const t = this.ticket();
    const me = this.authService.currentUser();
    return !!t && !!me && (me.role === 'super_admin' || t.assignee_id === me.admin_id);
  }

  get canAssignToOtherAdmin(): boolean {
    const role = this.authService.currentUser()?.role;
    return role === 'super_admin' || role === 'head_admin';
  }

  openChat(): void {
    this.isChatOpen.set(true);
    this.chatDraftMessage = '';
    this.loadChatHistory();
    this.connectChatSse();
    this.startChatPolling();
  }

  closeChat(): void {
    this.isChatOpen.set(false);
    this.chatEventSource?.close();
    this.chatEventSource = null;
    if (this.chatPollHandle) {
      clearInterval(this.chatPollHandle);
      this.chatPollHandle = null;
    }
  }

  private loadChatHistory(): void {
    this.isLoadingChat.set(true);
    this.ticketChatService.getHistoryForAdmin(this.ticket_id).subscribe({
      next: (res) => {
        this.isLoadingChat.set(false);
        this.chatMessages.set(res.items);
        this.shouldScrollChatToBottom = true;
        this.scrollChatToBottomSoon();
      },
      error: () => {
        this.isLoadingChat.set(false);
        this.toast.error('โหลดประวัติแชทไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      },
    });
    this.ticketChatService.markReadByAdmin(this.ticket_id).subscribe({ error: () => {} });
  }

  sendChatMessage(): void {
    const message = this.chatDraftMessage.trim();
    if (!message) return;
    this.isSendingChat.set(true);
    this.ticketChatService.sendFromAdmin(this.ticket_id, message).subscribe({
      next: (saved) => {
        this.isSendingChat.set(false);
        this.chatDraftMessage = '';
        this.chatMessages.update((list) =>
          list.some((m) => m.ticket_message_id === saved.ticket_message_id) ? list : [...list, saved],
        );
        this.shouldScrollChatToBottom = true;
        this.scrollChatToBottomSoon();
      },
      error: (err) => {
        this.isSendingChat.set(false);
        this.toast.error(err?.error?.message || 'ส่งข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      },
    });
  }

  onChatKeydown(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.shiftKey || keyboardEvent.isComposing) return;
    event.preventDefault();
    this.sendChatMessage();
  }

  private connectChatSse(): void {
    const token = this.authService.token;
    if (!token || typeof EventSource === 'undefined') return;
    try {
      this.chatEventSource = new EventSource(this.ticketChatService.adminStreamUrl(this.ticket_id, token));
      this.chatEventSource.onmessage = (evt) => {
        try {
          const message = JSON.parse(evt.data) as TicketMessage;
          this.chatMessages.update((list) =>
            list.some((m) => m.ticket_message_id === message.ticket_message_id) ? list : [...list, message],
          );
          this.shouldScrollChatToBottom = true;
          this.scrollChatToBottomSoon();
          if (message.sender_type === 'reporter') {
            this.ticketChatService.markReadByAdmin(this.ticket_id).subscribe({ error: () => {} });
          }
        } catch {
          // ข้อความ SSE รูปแบบผิดปกติ - ข้ามไปเฉยๆ
        }
      };
    } catch {
      // เปิด SSE ไม่สำเร็จ - แอดมินยังกดปิด/เปิดแผงแชทใหม่เพื่อโหลดประวัติล่าสุดเองได้
    }
  }

  /** Quick Tunnel บางรอบรับ REST ได้แต่ไม่ relay SSE event ออกมา จึง sync เฉพาะตอนเปิดแชท
   * ทุก 3 วินาทีเป็น safety net โดย merge ตาม id เพื่อไม่สร้างข้อความซ้ำกับ SSE */
  private startChatPolling(): void {
    if (this.chatPollHandle) clearInterval(this.chatPollHandle);
    this.chatPollHandle = setInterval(() => this.syncChatHistory(), 3_000);
  }

  private syncChatHistory(): void {
    if (!this.isChatOpen() || this.isChatPollInFlight || !this.ticket_id) return;
    this.isChatPollInFlight = true;
    this.ticketChatService.getHistoryForAdmin(this.ticket_id).subscribe({
      next: (res) => {
        this.isChatPollInFlight = false;
        const currentIds = new Set(this.chatMessages().map((message) => message.ticket_message_id));
        const incoming = res.items.filter((message) => !currentIds.has(message.ticket_message_id));
        if (incoming.length === 0) return;
        this.chatMessages.update((list) => [...list, ...incoming]);
        this.shouldScrollChatToBottom = true;
        this.scrollChatToBottomSoon();
        if (incoming.some((message) => message.sender_type === 'reporter')) {
          this.ticketChatService.markReadByAdmin(this.ticket_id).subscribe({ error: () => {} });
        }
      },
      error: () => {
        this.isChatPollInFlight = false;
      },
    });
  }

  /** ใช้ setTimeout(0) แทนพึ่ง ngAfterViewChecked อย่างเดียว เพราะข้อความจาก SSE อาจอัปเดต signal
   *  ตอนที่ view ยังไม่ทัน re-render (โดยเฉพาะตอนเบราว์เซอร์ยัง reflow ความสูง bubble ไม่เสร็จ) */
  private scrollChatToBottomSoon(): void {
    setTimeout(() => {
      const el = this.chatMessagesEl?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 0);
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollChatToBottom && this.chatMessagesEl) {
      this.shouldScrollChatToBottom = false;
      const el = this.chatMessagesEl.nativeElement;
      el.scrollTop = el.scrollHeight;
    }
  }

  loadTicket(): void {
    this.loadError.set(false);
    this.loadErrorType.set(null);
    runRequest(this.toast, this.isLoading, this.ticketService.findById(this.ticket_id), {
      onSuccess: (ticket) => this.ticket.set(ticket),
      onError: (err) => {
        this.loadError.set(true);
        this.loadErrorType.set(err.status === 404 ? 'not-found' : 'connection');
      },
      errorMessage: 'ไม่พบตั๋วงานนี้ หรือเกิดข้อผิดพลาดในการเชื่อมต่อ',
    });
  }

  goBack(): void {
    this.router.navigate(['/admin']);
  }

  /** ปุ่มในหน้ากดแล้วเปิดโมดัลยืนยันก่อนเสมอ - ตัว action จริงอยู่ใน runXxx() ด้านล่าง
   *  เรียกจาก pendingAction().run() ตอนกด "ยืนยัน" ในโมดัลเท่านั้น */
  assign(): void {
    const selected = this.admins().find((u) => u.admin_id === Number(this.assignUserId));
    this.pendingAction.set({
      label: selected ? 'ยืนยันมอบหมายเคส' : 'ยืนยันรับเคส',
      detail: selected ? `มอบหมายให้ ${selected.full_name} ดูแลเคสนี้` : 'คุณจะรับเคสนี้ไปดูแลเอง ระบบจะแจ้งสถานะนี้ให้ผู้แจ้งทราบ',
      run: () => this.runAssign(),
    });
  }

  resolve(): void {
    if (!this.resolution_note.trim()) {
      this.toast.error('กรุณาบันทึกวิธีแก้ไขปัญหาก่อนแจ้งผู้ใช้');
      return;
    }
    this.pendingAction.set({
      label: 'ยืนยันบันทึกและแจ้งผู้ใช้ยืนยัน',
      detail: 'ตั๋วจะเปลี่ยนเป็น "รอผู้แจ้งยืนยัน" และระบบจะแจ้งผู้แจ้งให้เข้ามายืนยันผลการแก้ไข',
      run: () => this.runResolve(),
    });
  }

  wait(): void {
    this.pendingAction.set({
      label: 'ยืนยันเปลี่ยนสถานะเป็น "รอแก้ไข"',
      detail: 'ใช้เมื่อยังดำเนินการต่อไม่ได้ เช่น รออุปกรณ์หรือข้อมูลเพิ่มเติมจากผู้แจ้ง',
      run: () => this.runWait(),
    });
  }

  forward(): void {
    if (!this.forwardDepartmentId) {
      this.toast.error('กรุณาเลือกแผนกปลายทาง');
      return;
    }
    const targetDept = this.departments().find((d) => d.department_id === Number(this.forwardDepartmentId));
    this.pendingAction.set({
      label: 'ยืนยันส่งต่อเคส',
      detail: `ส่งต่อเคสนี้ให้แผนก "${targetDept?.department_name_th ?? ''}" ดูแลต่อ คุณจะไม่ใช่ผู้รับผิดชอบเคสนี้อีกต่อไป`,
      run: () => this.runForward(),
    });
  }

  private runAssign(): void {
    const assignee_id = this.canAssignToOtherAdmin && this.assignUserId ? Number(this.assignUserId) : undefined;
    runRequest(this.toast, this.isAssigning, this.ticketService.assign(this.ticket_id, assignee_id), {
      onSuccess: (ticket) => { this.ticket.set(ticket); this.assignUserId = ''; },
      successMessage: 'รับเคสนี้ไปดูแลเรียบร้อยแล้ว',
      errorMessage: 'รับเคสไม่สำเร็จ',
    });
  }

  private runResolve(): void {
    const images = this.resolveAttachedImages().map((img) => img.file);
    runRequest(
      this.toast,
      this.isResolving,
      this.ticketService.resolve(this.ticket_id, this.resolution_note.trim(), images),
      {
        onSuccess: (ticket) => {
          this.ticket.set(ticket);
          this.resolution_note = '';
          this.resolveAttachedImages.set([]);
        },
        successMessage:
          'บันทึกแล้ว - รอผู้แจ้งกดยืนยันว่าแก้ไขเรียบร้อย (ถ้าไม่ยืนยันภายใน 72 ชม. ระบบจะปิดงานให้อัตโนมัติ)',
        errorMessage: 'บันทึกไม่สำเร็จ',
      },
    );
  }

  private runWait(): void {
    const images = this.waitAttachedImages().map((img) => img.file);
    runRequest(
      this.toast,
      this.isWaiting,
      this.ticketService.wait(this.ticket_id, this.waitNote.trim() || undefined, images),
      {
        onSuccess: (ticket) => {
          this.ticket.set(ticket);
          this.waitNote = '';
          this.waitAttachedImages.set([]);
        },
        successMessage: 'เปลี่ยนสถานะเป็น "รอแก้ไข" แล้ว',
        errorMessage: 'เปลี่ยนสถานะไม่สำเร็จ',
      },
    );
  }

  private runForward(): void {
    const images = this.forwardAttachedImages().map((img) => img.file);
    runRequest(
      this.toast,
      this.isForwarding,
      this.ticketService.forward(this.ticket_id, Number(this.forwardDepartmentId), this.forwardNote.trim() || undefined, images),
      {
        onSuccess: (ticket) => {
          this.ticket.set(ticket);
          this.forwardDepartmentId = '';
          this.forwardNote = '';
          this.forwardAttachedImages.set([]);
        },
        successMessage: 'ส่งต่อเคสไปยังแผนกใหม่เรียบร้อยแล้ว',
        errorMessage: 'ส่งต่อไม่สำเร็จ',
      },
    );
  }

  get isClosed(): boolean {
    return this.ticket()?.status === 'closed';
  }

  get isPendingConfirmation(): boolean {
    return this.ticket()?.status === 'pending_confirmation';
  }

  get isUnassigned(): boolean {
    return !this.ticket()?.assignee;
  }

  get otherDepartments(): Department[] {
    const current = this.ticket();
    if (!current) return this.departments();
    return this.departments().filter((d) => d.department_id !== current.department_id);
  }
}
