import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TicketMessage, TicketMessageListResponse } from '../models/notification.model';

/**
 * แชทผูกกับตั๋ว 1 ใบ - มีทั้งฝั่งผู้แจ้ง (line_id_token) และฝั่งแอดมิน (JWT ผ่าน interceptor)
 * เฉพาะ HTTP methods เท่านั้นอยู่ที่นี่ ส่วน EventSource (SSE) เปิด/ปิดตรงในคอมโพเนนต์ที่ใช้งาน
 */
@Injectable({ providedIn: 'root' })
export class TicketChatService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  inbox(): Observable<{ items: TicketChatInboxItem[] }> {
    return this.http.get<{ items: TicketChatInboxItem[] }>(`${this.baseUrl}/ticket-chat/inbox`);
  }


  getHistoryForUser(ticket_id: string, line_id_token: string): Observable<TicketMessageListResponse> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http.get<TicketMessageListResponse>(`${this.baseUrl}/tickets/${ticket_id}/chat/user`, { params });
  }

  sendFromUser(ticket_id: string, line_id_token: string, message: string): Observable<TicketMessage> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http.post<TicketMessage>(
      `${this.baseUrl}/tickets/${ticket_id}/chat/user`,
      { message },
      { params },
    );
  }

  markReadByUser(ticket_id: string, line_id_token: string): Observable<void> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http.patch<void>(`${this.baseUrl}/tickets/${ticket_id}/chat/user/read`, {}, { params });
  }

  userStreamUrl(ticket_id: string, line_id_token: string): string {
    return `${this.baseUrl}/tickets/${ticket_id}/chat/user/stream?line_id_token=${encodeURIComponent(line_id_token)}`;
  }


  getHistoryForAdmin(ticket_id: string): Observable<TicketMessageListResponse> {
    return this.http.get<TicketMessageListResponse>(`${this.baseUrl}/tickets/${ticket_id}/chat/admin`);
  }

  sendFromAdmin(ticket_id: string, message: string): Observable<TicketMessage> {
    return this.http.post<TicketMessage>(`${this.baseUrl}/tickets/${ticket_id}/chat/admin`, { message });
  }

  markReadByAdmin(ticket_id: string): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/tickets/${ticket_id}/chat/admin/read`, {});
  }

  adminStreamUrl(ticket_id: string, token: string): string {
    return `${this.baseUrl}/tickets/${ticket_id}/chat/admin/stream?token=${encodeURIComponent(token)}`;
  }
}

export interface TicketChatInboxItem { ticket_id: string; ticket_no: string; subject: string; status: string; department_id: number; department_name: string; user_name: string; assignee_name: string; last_message: string; last_message_at: string; unread_count: number; }
