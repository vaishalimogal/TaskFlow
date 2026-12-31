import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import { TaskActivityDto, TaskActivityListQuery } from '../models/activity.models';

@Injectable({ providedIn: 'root' })
export class ActivityService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  listByTask(taskId: string): Observable<TaskActivityDto[]> {
    return this.http.get<TaskActivityDto[]>(`${this.apiBaseUrl}/v1/tasks/${taskId}/activity`);
  }

  listByProject(projectId: string, query: TaskActivityListQuery = {}): Observable<TaskActivityDto[]> {
    let params = new HttpParams();
    if (query.page !== undefined) {
      params = params.set('page', query.page);
    }
    if (query.pageSize !== undefined) {
      params = params.set('pageSize', query.pageSize);
    }
    return this.http.get<TaskActivityDto[]>(`${this.apiBaseUrl}/v1/projects/${projectId}/activity`, { params });
  }
}
