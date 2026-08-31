import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { UserNotification, UserNotificationListResponse } from '../models/notification.model';

/** แจ้งเตือนฝั่งผู้แจ้ง - endpoint สาธารณะ ระบุตัวตนผ่าน LINE ID token (backend verify กับ LINE server)
 *  ส่งเป็น query param เสมอ ไม่ใช่ path param (ดูเหตุผลเต็มที่ UsersController ฝั่ง backend) */
@Injectable({ providedIn: 'root' })
export class UserNotificationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/users`;

  listUnread(line_id_token: string): Observable<UserNotification[]> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http.get<UserNotification[]>(`${this.baseUrl}/notifications`, { params });
  }

  listRecent(line_id_token: string): Observable<UserNotificationListResponse> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http.get<UserNotificationListResponse>(`${this.baseUrl}/notifications/recent`, { params });
  }

  markRead(line_id_token: string, notification_id: number): Observable<void> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http.patch<void>(`${this.baseUrl}/notifications/${notification_id}/read`, {}, { params });
  }

  markAllRead(line_id_token: string): Observable<void> {
    const params = new HttpParams().set('line_id_token', line_id_token);
    return this.http.patch<void>(`${this.baseUrl}/notifications/mark-read`, {}, { params });
  }
}
