import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DashboardSummary {
  open: number;
  in_progress: number;
  waiting: number;
  forwarded: number;
  pending_confirmation: number;
  closed: number;
  total: number;
  sla_breached: number;
}

/** แจกแจงจำนวนตั๋วที่ยังไม่ปิดแยกตามสถานะย่อย - ใช้แสดงรายละเอียดเพิ่มเติมในแถวสรุปภาระงาน */
export interface GroupStatusBreakdown {
  open_count: number;
  in_progress_count: number;
  /** รวม waiting + forwarded เป็นก้อนเดียว (แสดงเป็น "รอแก้ไข/ส่งต่อ" เหมือนการ์ดสรุปด้านบน) */
  waiting_count: number;
  pending_confirmation_count: number;
}

export interface DepartmentGroupRow extends GroupStatusBreakdown {
  department_id: number;
  department_name_th: string;
  /** จำนวนตั๋วที่ยังไม่ปิดของแผนกนี้ (ไม่นับ closed) - ใช้ดูภาระงานปัจจุบัน */
  active_count: number;
  /** จำนวนตั๋วทั้งหมดตลอดกาลของแผนกนี้ (รวม closed ด้วย) - ใช้ดูสถิติสะสม */
  total_count: number;
}

export interface AssigneeGroupRow extends GroupStatusBreakdown {
  assignee_id: number | null;
  assignee_name: string;
  /** จำนวนตั๋วที่ยังไม่ปิดที่แอดมินคนนี้ถืออยู่ตอนนี้ (ไม่นับ closed) - ใช้ดูภาระงานปัจจุบันจริงๆ */
  active_count: number;
  /** จำนวนตั๋วทั้งหมดตลอดกาลที่เคยรับผิดชอบ (รวม closed ด้วย) - ใช้ดูสถิติสะสม ไม่ใช่ภาระงานตอนนี้ */
  total_count: number;
}

export type GroupByType = 'department' | 'assignee';

export interface DashboardAnalytics {
  avg_response_minutes: number | null;
  avg_resolution_minutes: number | null;
  response_sample_size: number;
  resolution_sample_size: number;
}

export interface TrendPoint {
  date: string;
  count: number;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  summary(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${environment.apiUrl}/dashboard/summary`);
  }

  analytics(from: string, to: string): Observable<DashboardAnalytics> {
    return this.http.get<DashboardAnalytics>(`${environment.apiUrl}/dashboard/analytics`, {
      params: { from, to },
    });
  }

  trend(from: string, to: string): Observable<TrendPoint[]> {
    return this.http.get<TrendPoint[]>(`${environment.apiUrl}/dashboard/trend`, {
      params: { from, to },
    });
  }

  groupBy(type: 'department'): Observable<DepartmentGroupRow[]>;
  groupBy(type: 'assignee'): Observable<AssigneeGroupRow[]>;
  groupBy(type: GroupByType): Observable<DepartmentGroupRow[] | AssigneeGroupRow[]> {
    return this.http.get<DepartmentGroupRow[] | AssigneeGroupRow[]>(
      `${environment.apiUrl}/dashboard/group-by`,
      { params: { type } },
    );
  }
}
