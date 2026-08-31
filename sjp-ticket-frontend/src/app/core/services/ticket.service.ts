import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { EMPTY, expand, map, Observable, reduce } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  PublicTicketResult,
  Ticket,
  TicketListItem,
  TicketImpactLevel,
  TicketPriority,
  TicketStatus,
  MyTicketSummary,
  ticketSchema,
  ticketListSchema,
  publicTicketResultListSchema,
  myTicketSummaryListSchema,
} from '../models/ticket.model';
import { validateResponse } from '../utils/validate-response';

export type AdminTicketSort = 'newest' | 'department' | 'priority' | 'oldest_pending';

export interface ActivityFeedAdmin {
  assignee_name: string;
  ticket_nos: string[];
}

/** สรุปสถานะทำงานภาพรวมของระบบ ณ ตอนนี้ - ใช้โชว์เป็นปุ่ม bubble บนหน้า "แจ้งปัญหาใหม่" */
export interface ActivityFeed {
  active_count: number;
  admins: ActivityFeedAdmin[];
}

export interface CreateTicketPayload {
  full_name: string;
  department_id: number;
  contact: string;
  location?: string;
  priority: TicketPriority;
  /** บังคับกรอกเมื่อ priority === 'urgent' */
  urgent_detail?: string;
  impact_level?: TicketImpactLevel;
  deadline_note?: string;
  deadline_date?: string;
  urgent_phone?: string;
  subject: string;
  description?: string;
  /** ชื่อแผนกที่พิมพ์เอง - บังคับกรอกเฉพาะตอนเลือกแผนก "อื่นๆ (โปรดระบุ)" */
  custom_department_note?: string;
  images?: File[];
  selected_symptoms?: string[];
  /** ID token จาก LIFF ถ้า login สำเร็จ - backend verify กับ LINE server เองก่อนใช้ */
  line_id_token?: string;
  /** กันกดส่งฟอร์มซ้ำ (double-submit / network retry) - สร้างใหม่ 1 ครั้งต่อการเปิดฟอร์ม 1 รอบ */
  idempotency_key?: string;
}

/** ใช้เฉพาะตอนแอดมินสร้างตั๋วแทนผู้แจ้ง (เช่น รับแจ้งทางโทรศัพท์) - เหมือน CreateTicketPayload
 *  ทุกอย่างยกเว้นไม่มี line_id_token/idempotency_key เพราะแอดมิน login ด้วย JWT อยู่แล้ว */
export type AdminCreateTicketPayload = Omit<CreateTicketPayload, 'line_id_token' | 'idempotency_key'>;

export interface AdminTicketFilter {
  status?: TicketStatus | '';
  department_id?: number | '';
  /** 'unassigned' = ยังไม่มอบหมาย (แทนค่า null), '' = ไม่กรอง */
  assignee_id?: number | 'unassigned' | '';
  keyword?: string;
  priority?: TicketPriority | '';
  sort?: AdminTicketSort;
  /** true = กรองเฉพาะตั๋วที่เกินกำหนด SLA และยังไม่ปิด - ใช้ตอนกดการ์ดสรุป "เกินกำหนด SLA" หน้า dashboard */
  sla_breached_only?: boolean;
  /** รูปแบบ YYYY-MM-DD จาก <input type="date"> - กรองตั๋วที่แจ้งตั้งแต่วันนี้เป็นต้นไป */
  date_from?: string;
  /** รูปแบบ YYYY-MM-DD - กรองตั๋วที่แจ้งถึงวันนี้เป็นวันสุดท้าย (รวมทั้งวัน) */
  date_to?: string;
  page?: number;
  page_size?: number;
}

export interface AdminTicketPage {
  items: TicketListItem[];
  total: number;
  page: number;
  page_size: number;
}

@Injectable({ providedIn: 'root' })
export class TicketService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/tickets`;

  create(payload: CreateTicketPayload): Observable<Ticket> {
    const formData = new FormData();
    formData.append('full_name', payload.full_name);
    formData.append('department_id', String(payload.department_id));
    formData.append('contact', payload.contact);
    if (payload.location) formData.append('location', payload.location);
    formData.append('priority', payload.priority);
    if (payload.urgent_detail) formData.append('urgent_detail', payload.urgent_detail);
    if (payload.impact_level) formData.append('impact_level', payload.impact_level);
    if (payload.deadline_note) formData.append('deadline_note', payload.deadline_note);
    if (payload.deadline_date) formData.append('deadline_date', payload.deadline_date);
    if (payload.urgent_phone) formData.append('urgent_phone', payload.urgent_phone);
    formData.append('subject', payload.subject);
    if (payload.description) formData.append('description', payload.description);
    if (payload.custom_department_note) formData.append('custom_department_note', payload.custom_department_note);
    (payload.selected_symptoms ?? []).forEach((label) => formData.append('selected_symptoms', label));
    if (payload.line_id_token) formData.append('line_id_token', payload.line_id_token);
    if (payload.idempotency_key) formData.append('idempotency_key', payload.idempotency_key);
    (payload.images ?? []).forEach((file) => formData.append('images', file));

    return this.http.post<unknown>(this.baseUrl, formData).pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }

  /** แอดมินสร้างตั๋วแทนผู้แจ้ง (เช่น รับแจ้งทางโทรศัพท์) - เรียก endpoint แยกที่ต้อง login (JWT)
   *  แทนที่จะยิง create() สาธารณะซึ่งบังคับ line_id_token/idempotency_key ที่แอดมินไม่มี */
  adminCreate(payload: AdminCreateTicketPayload): Observable<Ticket> {
    const formData = new FormData();
    formData.append('full_name', payload.full_name);
    formData.append('department_id', String(payload.department_id));
    formData.append('contact', payload.contact);
    if (payload.location) formData.append('location', payload.location);
    formData.append('priority', payload.priority);
    if (payload.urgent_detail) formData.append('urgent_detail', payload.urgent_detail);
    if (payload.impact_level) formData.append('impact_level', payload.impact_level);
    if (payload.deadline_note) formData.append('deadline_note', payload.deadline_note);
    if (payload.deadline_date) formData.append('deadline_date', payload.deadline_date);
    if (payload.urgent_phone) formData.append('urgent_phone', payload.urgent_phone);
    formData.append('subject', payload.subject);
    if (payload.description) formData.append('description', payload.description);
    if (payload.custom_department_note) formData.append('custom_department_note', payload.custom_department_note);
    (payload.selected_symptoms ?? []).forEach((label) => formData.append('selected_symptoms', label));
    (payload.images ?? []).forEach((file) => formData.append('images', file));

    return this.http
      .post<unknown>(`${this.baseUrl}/admin-create`, formData)
      .pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }

  /** สาธารณะ: ส่ง line_id_token ไปด้วยถ้ามี เพื่อให้ backend คำนวณ is_own_ticket กลับมาต่อรายการ */
  search(keyword: string, line_id_token?: string | null): Observable<PublicTicketResult[]> {
    let params = new HttpParams().set('keyword', keyword);
    if (line_id_token) params = params.set('line_id_token', line_id_token);
    return this.http
      .get<unknown>(`${this.baseUrl}/search`, { params })
      .pipe(validateResponse(publicTicketResultListSchema)) as Observable<PublicTicketResult[]>;
  }

  /** สาธารณะ: รายการตั๋วที่เคยแจ้งของผู้แจ้งคนนี้ (ผูกจาก LINE admin_id ที่ verify แล้ว) - ใช้ในป๊อปอัพเล็กๆ บนหัวฟอร์ม */
  mine(line_id_token: string): Observable<MyTicketSummary[]> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http
      .get<unknown>(`${this.baseUrl}/mine`, { params })
      .pipe(validateResponse(myTicketSummaryListSchema)) as Observable<MyTicketSummary[]>;
  }

  activityFeed(): Observable<ActivityFeed> {
    return this.http.get<ActivityFeed>(`${this.baseUrl}/activity-feed`);
  }

  /** สาธารณะ: ต้องส่ง line_id_token ของผู้แจ้งเสมอ - backend ตรวจว่าเป็นผู้แจ้งตัวจริงก่อนอนุญาต */
  confirmResolution(ticket_id: string, line_id_token: string): Observable<Ticket> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${ticket_id}/confirm-resolution`, { line_id_token })
      .pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }

  /** รายการตั๋วฝั่งแอดมิน - ไม่มี images/history เพราะ backend จงใจไม่ join มาให้ในหน้ารายการ
   *  (ดูเหตุผลที่ shared/src/schemas/ticket.schema.ts) เปิดดูทีละใบด้วย findById() ถึงจะได้ Ticket เต็ม */
  findAll(filter: AdminTicketFilter = {}): Observable<AdminTicketPage> {
    let params = new HttpParams();
    if (filter.status) params = params.set('status', filter.status);
    if (filter.department_id) params = params.set('department_id', filter.department_id);
    if (filter.assignee_id) params = params.set('assignee_id', filter.assignee_id);
    if (filter.keyword) params = params.set('keyword', filter.keyword);
    if (filter.priority) params = params.set('priority', filter.priority);
    if (filter.sort) params = params.set('sort', filter.sort);
    if (filter.sla_breached_only) params = params.set('sla_breached_only', 'true');
    if (filter.date_from) params = params.set('date_from', filter.date_from);
    if (filter.date_to) params = params.set('date_to', filter.date_to);
    if (filter.page) params = params.set('page', filter.page);
    if (filter.page_size) params = params.set('page_size', filter.page_size);
    return this.http
      .get<unknown>(this.baseUrl, { params })
      .pipe(
        map((raw) => {
          const page = raw as Partial<AdminTicketPage> & { items?: unknown };
          if (!Array.isArray(page.items) || !Number.isInteger(page.total) || !Number.isInteger(page.page) || !Number.isInteger(page.page_size)) {
            throw new Error('รูปแบบรายการตั๋วจาก backend ไม่ถูกต้อง');
          }
          return {
            items: ticketListSchema.parse(page.items) as unknown as TicketListItem[],
            total: page.total as number,
            page: page.page as number,
            page_size: page.page_size as number,
          };
        }),
      );
  }

  /** โหลดรายการตาม filter ครบทุกหน้า ใช้เฉพาะงาน export ไม่ใช้กับตารางบนหน้าจอ */
  findAllPages(filter: AdminTicketFilter = {}, page_size = 100): Observable<TicketListItem[]> {
    return this.findAll({ ...filter, page: 1, page_size }).pipe(
      expand((page) =>
        page.items.length === 0 || page.page * page.page_size >= page.total
          ? EMPTY
          : this.findAll({ ...filter, page: page.page + 1, page_size }),
      ),
      reduce((all, page) => all.concat(page.items), [] as TicketListItem[]),
    );
  }

  findById(ticket_id: string): Observable<Ticket> {
    return this.http
      .get<unknown>(`${this.baseUrl}/${ticket_id}`)
      .pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }

  assign(ticket_id: string, assignee_id?: number): Observable<Ticket> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${ticket_id}/assign`, assignee_id ? { assignee_id } : {})
      .pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }

  /** images ไม่บังคับ - ถ้ามีจะแนบเป็นรูปประกอบการดำเนินการ ผูกกับ history ของ action นี้โดยเฉพาะ
   *  (แยกจากรูปหลักฐานตอนแจ้งปัญหา) ใช้ FormData เสมอแม้ไม่มีรูปเพื่อให้ตรงกับ Content-Type ที่ backend รับ */
  resolve(ticket_id: string, resolution_note: string, images?: File[]): Observable<Ticket> {
    const formData = new FormData();
    formData.append('resolution_note', resolution_note);
    (images ?? []).forEach((file) => formData.append('images', file));
    return this.http
      .patch<unknown>(`${this.baseUrl}/${ticket_id}/resolve`, formData)
      .pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }

  wait(ticket_id: string, note?: string, images?: File[]): Observable<Ticket> {
    const formData = new FormData();
    if (note) formData.append('note', note);
    (images ?? []).forEach((file) => formData.append('images', file));
    return this.http
      .patch<unknown>(`${this.baseUrl}/${ticket_id}/wait`, formData)
      .pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }

  forward(ticket_id: string, department_id: number, note?: string, images?: File[]): Observable<Ticket> {
    const formData = new FormData();
    formData.append('department_id', String(department_id));
    if (note) formData.append('note', note);
    (images ?? []).forEach((file) => formData.append('images', file));
    return this.http
      .patch<unknown>(`${this.baseUrl}/${ticket_id}/forward`, formData)
      .pipe(validateResponse(ticketSchema)) as Observable<Ticket>;
  }
}
