import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import { MarkAllReadResult, NotificationDto, NotificationListQuery } from '../models/notification.models';

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly basePath = `${this.apiBaseUrl}/v1/notifications`;

  list(query: NotificationListQuery = {}): Observable<NotificationDto[]> {
    let params = new HttpParams();
    if (query.isRead !== undefined) {
      params = params.set('isRead', query.isRead);
    }
    if (query.page !== undefined) {
      params = params.set('page', query.page);
    }
    if (query.pageSize !== undefined) {
      params = params.set('pageSize', query.pageSize);
    }
    return this.http.get<NotificationDto[]>(this.basePath, { params });
  }

  markRead(id: string): Observable<void> {
    return this.http.patch<void>(`${this.basePath}/${id}/read`, {});
  }

  markAllRead(): Observable<MarkAllReadResult> {
    return this.http.patch<MarkAllReadResult>(`${this.basePath}/read-all`, {});
  }
}
