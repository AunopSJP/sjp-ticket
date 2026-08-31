import { Component, OnInit, OnDestroy, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { AdminTicketFilter, AdminTicketSort, TicketService } from '../../core/services/ticket.service';
import { AuthService } from '../../core/services/auth.service';
import { DepartmentService } from '../../core/services/department.service';
import {
  AssigneeGroupRow,
  DashboardService,
  DashboardSummary,
  DepartmentGroupRow,
  GroupByType,
} from '../../core/services/dashboard.service';
import { ToastService } from '../../core/services/toast.service';
import { Department } from '../../core/models/department.model';
import { PRIORITY_LABEL_TH, STATUS_LABEL_TH, TicketImpactLevel, TicketListItem, TicketPriority, TicketStatus } from '../../core/models/ticket.model';
import { TICKET_STATUS_ORDER } from '../../core/models/ticket.model';
import { runRequest } from '../../core/utils/request-runner';
import { barPercent } from '../../core/utils/bar-percent';
import { debounce } from '../../core/utils/debounce';
import { Icon } from '../../shared/icon/icon';

type SortColumn = 'created_at' | 'priority' | 'status';

type MetricKey = 'open' | 'in_progress' | 'waitingForwarded' | 'closed' | 'sla_breached';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, Icon],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css',
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  protected readonly minDeadlineDate = new Date().toISOString().slice(0, 10);
  protected symptomPreview(ticket: { selected_symptoms?: string[] }): string[] {
    return (ticket.selected_symptoms ?? []).slice(0, 3);
  }

  protected symptomOverflow(ticket: { selected_symptoms?: string[] }): number {
    return Math.max(0, (ticket.selected_symptoms ?? []).length - 3);
  }

  protected displaySubject(ticket: { subject: string; selected_symptoms?: string[] }): string {
    const symptoms = ticket.selected_symptoms ?? [];
    if (symptoms.length > 0 && /^รายการ 1:/.test(ticket.subject)) {
      return `สรุปจาก ${symptoms.length} อาการที่เลือก`;
    }

    // รายการจาก endpoint แอดมินบางชุดไม่มี selected_symptoms จึงนับจากหัวข้อที่ระบบสร้างไว้แทน
    const generatedItems = ticket.subject.match(/รายการ \d+:/g);
    return generatedItems?.length
      ? `สรุปจาก ${generatedItems.length} อาการที่เลือก`
      : ticket.subject;
  }
  private readonly ticketService = inject(TicketService);
  protected readonly authService = inject(AuthService);
  private readonly departmentService = inject(DepartmentService);
  private readonly dashboardService = inject(DashboardService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly statusLabels = STATUS_LABEL_TH;
  protected readonly priorityLabels = PRIORITY_LABEL_TH;

  isCreateModalOpen = signal(false);
  isSubmittingCreate = signal(false);
  createAttachedImages = signal<{ file: File; preview: string }[]>([]);

  isLoadingSummary = signal(false);
  isLoadingTickets = signal(false);
  isLoadingGroupBy = signal(false);

  summary = signal<DashboardSummary | null>(null);
  tickets = signal<TicketListItem[]>([]);
  departments = signal<Department[]>([]);

  // เรียงลำดับทำฝั่ง frontend ล้วนจากข้อมูลที่โหลดมาแล้ว (แทน backend sort ที่ปิดไปเพราะมีปัญหา 500)
  // กดคอลัมน์เดิมซ้ำ = สลับทิศ, กดคอลัมน์ใหม่ = เริ่มที่ 'desc' เสมอ
  sortColumn = signal<SortColumn>('created_at');
  sortDirection = signal<'asc' | 'desc'>('desc');

  toggleSort(column: SortColumn): void {
    if (this.sortColumn() === column) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortColumn.set(column);
      this.sortDirection.set('desc');
    }
    this.currentPage.set(1);
  }

  // การแบ่งหน้า (pagination) - ทำฝั่ง frontend จากข้อมูลที่โหลดมาแล้ว (backend คืนสูงสุด 200 แถวต่อครั้งอยู่แล้ว)
  private static readonly DEFAULT_PAGE_SIZE = 10;
  readonly pageSizeOptions: number[] = [AdminDashboardComponent.DEFAULT_PAGE_SIZE, 20, 30];
  page_size = signal<number>(AdminDashboardComponent.DEFAULT_PAGE_SIZE);
  currentPage = signal<number>(1);

  /** ใช้ computed() แทน getter ธรรมดา กันไม่ให้ sort ทั้งลิสต์ใหม่ทุกครั้งที่ template อ่านค่า */
  readonly sortedTickets = computed<TicketListItem[]>(() => {
    const list = [...this.tickets()];
    const column = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      let diff = 0;
      if (column === 'created_at') {
        diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      } else if (column === 'priority') {
        // urgent > normal ตอน desc (ค่าเริ่มต้นตอนกดคอลัมน์นี้ครั้งแรก = เร่งด่วนขึ้นก่อน)
        diff = (a.priority === 'urgent' ? 1 : 0) - (b.priority === 'urgent' ? 1 : 0);
      } else {
        diff = TICKET_STATUS_ORDER[a.status] - TICKET_STATUS_ORDER[b.status];
      }
      return diff * dir;
    });
    return list;
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.sortedTickets().length / this.page_size())));

  readonly displayedTickets = computed(() => {
    const start = (this.currentPage() - 1) * this.page_size();
    return this.sortedTickets().slice(start, start + this.page_size());
  });

  trackByTicketId(_index: number, ticket: TicketListItem): string {
    return ticket.ticket_id;
  }

  onPageSizeChange(value: string | number): void {
    this.page_size.set(Number(value));
    this.currentPage.set(1);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.currentPage.set(page);
  }

  groupByType = signal<GroupByType>('assignee');
  departmentGroups = signal<DepartmentGroupRow[]>([]);
  assigneeGroups = signal<AssigneeGroupRow[]>([]);

  // ยุบไว้เป็น default เพื่อให้ตารางตั๋วงาน (จุดสำคัญของหน้านี้) ไม่ต้องเลื่อนลงไปดูไกล
  isWorkloadExpanded = signal(false);

  get workloadSummaryHint(): string {
    const rows: Array<{ active_count: number }> =
      this.groupByType() === 'department' ? this.departmentGroups() : this.assigneeGroups();
    if (rows.length === 0) return '';
    const totalActive = rows.reduce((sum, r) => sum + r.active_count, 0);
    if (totalActive === 0) return '· ไม่มีงานค้าง';
    const topRow = rows.reduce((max, r) => (r.active_count > max.active_count ? r : max), rows[0]);
    const topLabel =
      this.groupByType() === 'department'
        ? (topRow as DepartmentGroupRow).department_name_th
        : (topRow as AssigneeGroupRow).assignee_name;
    return `· ค้างรวม ${totalActive} ใบ (${topLabel} ค้างมากสุด ${topRow.active_count} ใบ)`;
  }

  statusFilter: TicketStatus | '' = '';
  departmentFilter = '';
  /** '' = ไม่กรอง, 'unassigned' = ยังไม่มอบหมาย, ตัวเลข (string) = รหัสผู้รับผิดชอบ - ตั้งได้จากกดแท่งสรุป
   *  แยกตามผู้รับผิดชอบเท่านั้น (ไม่มี dropdown เลือกตรงๆ แล้ว) */
  assigneeFilter: number | 'unassigned' | '' = '';
  keyword = '';
  sortOption: AdminTicketSort = 'newest';

  get isSuperAdmin(): boolean {
    return this.authService.currentUser()?.department_id == null;
  }

  // ปิดตัวเลือก "ความเร่งด่วนก่อน"/"ค้างนานสุดก่อน" ไว้ - backend query CASE expression มีปัญหา 500
  // (ดูคอมเมนต์ที่ tickets.service.ts findAllForAdmin)
  readonly sortOptions: Array<{ value: AdminTicketSort; label: string }> = [
    { value: 'newest', label: 'ล่าสุดก่อน' },
    { value: 'department', label: 'แผนก (ก-ฮ)' },
  ];

  private static readonly KEYWORD_DEBOUNCE_MS = 400;
  private readonly debouncedLoadTickets = debounce(() => this.loadTickets(), AdminDashboardComponent.KEYWORD_DEBOUNCE_MS);

  createForm = this.fb.group({
    full_name: ['', [Validators.required, Validators.minLength(3)]],
    department_id: ['', Validators.required],
    contact: ['', Validators.required],
    location: [''],
    priority: ['normal', Validators.required],
    urgent_detail: [''],
    impact_level: [''],
    deadline_note: [''],
    deadline_date: [''],
    urgent_phone: [''],
    subject: ['', [Validators.required, Validators.maxLength(300)]],
    description: [''],
  });

  ngOnInit(): void {
    this.loadSummary();
    this.loadTickets();
    this.departmentService.list().subscribe({
      next: (depts) => this.departments.set(depts),
      error: () => this.toast.error('โหลดรายชื่อแผนกไม่สำเร็จ'),
    });

    if (!this.isSuperAdmin) {
      this.groupByType.set('assignee');
    }
    this.loadGroupBy();
  }

  loadSummary(): void {
    runRequest(this.toast, this.isLoadingSummary, this.dashboardService.summary(), {
      onSuccess: (summary) => this.summary.set(summary),
    });
  }


  loadGroupBy(): void {
    if (this.groupByType() === 'department') {
      runRequest(this.toast, this.isLoadingGroupBy, this.dashboardService.groupBy('department'), {
        onSuccess: (rows) => this.departmentGroups.set(rows),
        errorMessage: 'โหลดสรุปจำนวนตั๋วแยกตามแผนกไม่สำเร็จ',
      });
    } else {
      runRequest(this.toast, this.isLoadingGroupBy, this.dashboardService.groupBy('assignee'), {
        onSuccess: (rows) => this.assigneeGroups.set(rows),
        errorMessage: 'โหลดสรุปจำนวนตั๋วแยกตามผู้รับผิดชอบไม่สำเร็จ',
      });
    }
  }

  switchGroupByType(type: GroupByType): void {
    if (this.groupByType() === type) return;
    this.groupByType.set(type);
    this.loadGroupBy();
  }

  /** ใช้ active_count (งานที่ยังไม่ปิด) แทน total เพราะแท่งควรสื่อ "ภาระงานตอนนี้" ไม่ใช่สถิติสะสม */
  readonly maxGroupCount = computed(() => {
    const rows: Array<{ active_count: number }> =
      this.groupByType() === 'department' ? this.departmentGroups() : this.assigneeGroups();
    return rows.reduce((max, r) => Math.max(max, r.active_count), 0) || 1;
  });

  /** ความยาวแท่ง bar เป็น % เทียบกับแถวที่มีงานค้างมากที่สุดในกลุ่มปัจจุบัน (ขั้นต่ำ 6% ให้ยังเห็นแท่งเสมอ) */
  barWidthPercent(active_count: number): number {
    return barPercent(active_count, this.maxGroupCount(), 6);
  }

  /** true เฉพาะตอนกรองมาจากการกดแถวสรุป "ภาระงานปัจจุบัน" - ต้องซ่อนตั๋วที่ปิดแล้วด้วย เพราะตัวเลข
   *  ในการ์ดสรุปนับเฉพาะตั๋วที่ยังไม่ปิด ถ้าตารางโชว์ปนกันจะดูไม่ตรง (dropdown สถานะปกติทำแบบนี้ไม่ได้
   *  เพราะเลือกได้ทีละสถานะ ไม่มีตัวเลือก "ทั้งหมดยกเว้นปิดแล้ว") */
  private excludeClosedForGroupFilter = false;

  loadTickets(): void {
    const request$ = this.ticketService.findAll({
      status: this.statusFilter || undefined,
      department_id: this.departmentFilter ? Number(this.departmentFilter) : undefined,
      assignee_id: this.assigneeFilter || undefined,
      keyword: this.keyword || undefined,
      sort: this.sortOption,
    });
    runRequest(this.toast, this.isLoadingTickets, request$, {
      onSuccess: (page) => {
        const tickets = page.items;
        this.tickets.set(
          this.excludeClosedForGroupFilter ? tickets.filter((t) => t.status !== 'closed') : tickets,
        );
        this.currentPage.set(1);
      },
      errorMessage: 'โหลดรายการตั๋วงานไม่สำเร็จ',
    });
  }

  onFilterChange(): void {
    this.excludeClosedForGroupFilter = false;
    this.loadTickets();
  }

  /** กดซ้ำแท่งเดิมเพื่อยกเลิกกรอง - แสดงเฉพาะตั๋วที่ยังไม่ปิดให้ตรงกับตัวเลขในการ์ดสรุป */
  filterByDepartment(department_id: number): void {
    const value = String(department_id);
    this.departmentFilter = this.departmentFilter === value ? '' : value;
    this.excludeClosedForGroupFilter = !!this.departmentFilter;
    this.loadTickets();
    if (this.departmentFilter) {
      this.isWorkloadExpanded.set(false);
    }
  }

  /** assignee_id = null คือแท่ง "ยังไม่มอบหมาย" - แสดงเฉพาะตั๋วที่ยังไม่ปิดให้ตรงกับการ์ดสรุป */
  filterByAssignee(assignee_id: number | null): void {
    const value: number | 'unassigned' = assignee_id === null ? 'unassigned' : assignee_id;
    this.assigneeFilter = this.assigneeFilter === value ? '' : value;
    this.excludeClosedForGroupFilter = !!this.assigneeFilter;
    this.loadTickets();
    if (this.assigneeFilter) {
      this.isWorkloadExpanded.set(false);
    }
  }

  isDepartmentFilterActive(department_id: number): boolean {
    return this.departmentFilter === String(department_id);
  }

  isAssigneeFilterActive(assignee_id: number | null): boolean {
    const value: number | 'unassigned' = assignee_id === null ? 'unassigned' : assignee_id;
    return this.assigneeFilter === value;
  }

  onKeywordChange(): void {
    this.debouncedLoadTickets();
  }

  hasActiveFilters(): boolean {
    return !!(this.statusFilter || this.departmentFilter || this.assigneeFilter || this.keyword);
  }

  /** จำนวนตัวกรองที่กำลังใช้งานอยู่ - แสดงเป็นตัวเลขบนปุ่ม/แถบ เพื่อให้เห็นชัดว่ากำลังกรองอยู่กี่เงื่อนไข
   *  ไม่ได้ทำเป็น computed() เพราะ statusFilter ฯลฯ เป็น property ธรรมดา (ผูกกับ ngModel) ไม่ใช่ signal
   *  เรียกเป็นเมธอดจาก template แทน คำนวณใหม่ทุกครั้งที่ change detection รันซึ่งเพียงพอสำหรับกรณีนี้ */
  activeFilterCount(): number {
    let count = 0;
    if (this.statusFilter) count++;
    if (this.departmentFilter) count++;
    if (this.assigneeFilter) count++;
    if (this.keyword) count++;
    return count;
  }

  clearFilters(): void {
    this.debouncedLoadTickets.cancel();
    this.statusFilter = '';
    this.departmentFilter = '';
    this.assigneeFilter = '';
    this.keyword = '';
    this.excludeClosedForGroupFilter = false;
    this.loadTickets();
  }

  ngOnDestroy(): void {
    this.debouncedLoadTickets.cancel();
  }

  openCreateModal(): void {
    this.createForm.reset({
      full_name: '',
      department_id: '',
      contact: '',
      location: '',
      priority: 'normal',
      urgent_detail: '',
      impact_level: '',
      deadline_note: '',
      deadline_date: '',
      urgent_phone: '',
      subject: '',
      description: '',
    });
    this.createAttachedImages.set([]);
    this.isCreateModalOpen.set(true);
  }

  closeModals(): void {
    this.isCreateModalOpen.set(false);
    this.createAttachedImages.set([]);
  }

  onCreateFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files || files.length === 0) return;

    if (this.createAttachedImages().length + files.length > 5) {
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
      reader.onload = (e) => {
        this.createAttachedImages.update((imgs) => [
          ...imgs,
          { file, preview: e.target?.result as string },
        ]);
      };
      reader.readAsDataURL(file);
    });

    input.value = '';
  }

  removeCreateImage(index: number): void {
    this.createAttachedImages.update((imgs) => imgs.filter((_, i) => i !== index));
  }

  submitCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      this.toast.error('กรุณากรอกข้อมูลในช่องที่จำเป็น (*) ให้ครบถ้วน');
      return;
    }

    const value = this.createForm.getRawValue();
    const request$ = this.ticketService.adminCreate({
      full_name: value.full_name!,
      department_id: Number(value.department_id),
      contact: value.contact!,
      location: value.location || undefined,
      priority: value.priority as TicketPriority,
      urgent_detail: value.priority === 'urgent' ? value.urgent_detail || undefined : undefined,
      impact_level: value.priority === 'urgent' ? (value.impact_level as TicketImpactLevel) || undefined : undefined,
      deadline_note: value.priority === 'urgent' ? value.deadline_note || undefined : undefined,
      deadline_date: value.priority === 'urgent' ? value.deadline_date || undefined : undefined,
      urgent_phone: value.priority === 'urgent' ? value.urgent_phone || undefined : undefined,
      subject: value.subject!,
      description: value.description || undefined,
      images: this.createAttachedImages().map((img) => img.file),
    });

    runRequest(this.toast, this.isSubmittingCreate, request$, {
      onSuccess: () => {
        this.closeModals();
        this.loadTickets();
        this.loadSummary();
        this.loadGroupBy();
      },
      successMessage: 'สร้างตั๋วงานใหม่เรียบร้อยแล้ว',
      errorMessage: 'สร้างตั๋วงานไม่สำเร็จ',
    });
  }

  openDetail(ticket_id: string): void {
    this.router.navigate(['/admin/tickets', ticket_id]);
  }

  // ป็อปอัพยิง request แยกด้วย filter ของการ์ดนั้นๆ ไม่ใช้ tickets() ที่โหลดไว้ในตาราง
  // เพราะตารางอาจมี filter อื่นค้างอยู่ ทำให้ตัวเลขไม่ตรงกับยอดในการ์ด
  activeMetricKey = signal<MetricKey | null>(null);
  isLoadingMetricModal = signal(false);
  metricModalTickets = signal<TicketListItem[]>([]);

  private readonly metricTitles: Record<MetricKey, string> = {
    open: 'งานใหม่รอดำเนินการ',
    in_progress: 'กำลังเร่งแก้ไข',
    waitingForwarded: 'รอแก้ไข / ส่งต่อ',
    closed: 'ปิดเคสสำเร็จแล้ว',
    sla_breached: 'เกินกำหนด SLA (ยังไม่ปิด)',
  };

  get metricModalTitle(): string {
    const key = this.activeMetricKey();
    return key ? this.metricTitles[key] : '';
  }

  /** filter ของแต่ละการ์ด (ยกเว้น 'waitingForwarded' ที่ต้องยิง 2 รอบเพราะ backend filter สถานะได้ทีละค่า) */
  private readonly metricFilters: Partial<Record<MetricKey, AdminTicketFilter>> = {
    open: { status: 'open' },
    in_progress: { status: 'in_progress' },
    closed: { status: 'closed' },
    sla_breached: { sla_breached_only: true },
  };

  openMetricModal(key: MetricKey): void {
    this.activeMetricKey.set(key);
    this.metricModalTickets.set([]);

    const request$ =
      key === 'waitingForwarded'
        ? forkJoin([
            this.ticketService.findAll({ status: 'waiting' }),
            this.ticketService.findAll({ status: 'forwarded' }),
          ]).pipe(
            map(([waitingPage, forwardedPage]) =>
              [...waitingPage.items, ...forwardedPage.items].sort(
                (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
              ),
            ),
          )
        : this.ticketService.findAll(this.metricFilters[key]).pipe(map((page) => page.items));

    runRequest(this.toast, this.isLoadingMetricModal, request$, {
      onSuccess: (result) => this.metricModalTickets.set(result),
      errorMessage: 'โหลดรายการตั๋วไม่สำเร็จ',
    });
  }

  closeMetricModal(): void {
    this.activeMetricKey.set(null);
    this.metricModalTickets.set([]);
  }

  openDetailFromMetricModal(ticket_id: string): void {
    this.closeMetricModal();
    this.openDetail(ticket_id);
  }

  /** Export รายการตั๋วตาม filter + การเรียงปัจจุบัน (ทุกหน้า ไม่ใช่แค่หน้าที่แสดงอยู่) เป็นไฟล์ CSV
   *  ใส่ BOM นำหน้าเพื่อให้ Excel เปิดภาษาไทยได้ไม่เพี้ยน */
  exportCsv(): void {
    const rows = this.sortedTickets();
    if (rows.length === 0) {
      this.toast.info('ไม่มีรายการตั๋วให้ export ตามตัวกรองปัจจุบัน');
      return;
    }

    const esc = (v: unknown): string => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const fmtDate = (v: string | null): string =>
      v ? new Date(v).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '';

    const header = [
      'เลขที่ตั๋ว', 'วันที่แจ้ง', 'หัวข้อ', 'ผู้แจ้ง', 'ช่องทางติดต่อ', 'แผนก',
      'ความเร่งด่วน', 'สถานะ', 'ผู้รับผิดชอบ', 'กำหนดแก้ไข (SLA)', 'เกิน SLA', 'ปิดงานเมื่อ',
    ];
    const lines = rows.map((t) =>
      [
        t.ticket_no,
        fmtDate(t.created_at),
        t.subject,
        t.full_name,
        t.contact,
        t.department?.department_name_th ?? '',
        this.priorityLabels[t.priority],
        this.statusLabels[t.status],
        t.assignee?.full_name ?? 'ยังไม่มอบหมาย',
        fmtDate(t.resolve_by),
        t.sla_breached ? 'ใช่' : '',
        fmtDate(t.closed_at),
      ]
        .map(esc)
        .join(','),
    );

    const csv = '\uFEFF' + [header.map(esc).join(','), ...lines].join('\r\n');
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const file_name = `tickets-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.csv`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file_name;
    a.click();
    URL.revokeObjectURL(url);
    this.toast.success(`Export ${rows.length} รายการเป็น ${file_name} แล้ว`);
  }
}
