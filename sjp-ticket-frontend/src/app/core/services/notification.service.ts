import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NotificationListResponse } from '../models/notification.model';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/notifications`;

  list(): Observable<NotificationListResponse> {
    return this.http.get<NotificationListResponse>(this.baseUrl);
  }

  markRead(notification_id: number): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/${notification_id}/read`, {});
  }

  markAllRead(): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/read-all`, {});
  }
}

