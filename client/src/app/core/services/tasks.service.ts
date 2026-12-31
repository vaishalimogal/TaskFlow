import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import {
  TaskAssignRequest,
  TaskCreateRequest,
  TaskDetailDto,
  TaskListItemDto,
  TaskListQuery,
  TaskOrderMoveRequest,
  TaskStatusMoveRequest,
  TaskUpdateRequest,
} from '../models/task.models';

@Injectable({ providedIn: 'root' })
export class TasksService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  listByProject(projectId: string, query: TaskListQuery = {}): Observable<TaskListItemDto[]> {
    let params = new HttpParams();
    if (query.status !== undefined) {
      params = params.set('status', query.status);
    }
    if (query.assigneeId) {
      params = params.set('assigneeId', query.assigneeId);
    }
    if (query.priority !== undefined) {
      params = params.set('priority', query.priority);
    }
    if (query.dueDateFrom) {
      params = params.set('dueDateFrom', query.dueDateFrom);
    }
    if (query.dueDateTo) {
      params = params.set('dueDateTo', query.dueDateTo);
    }
    if (query.search) {
      params = params.set('search', query.search);
    }
    return this.http.get<TaskListItemDto[]>(`${this.apiBaseUrl}/v1/projects/${projectId}/tasks`, { params });
  }

  getById(id: string): Observable<TaskDetailDto> {
    return this.http.get<TaskDetailDto>(`${this.apiBaseUrl}/v1/tasks/${id}`);
  }

  create(projectId: string, request: TaskCreateRequest): Observable<TaskDetailDto> {
    return this.http.post<TaskDetailDto>(`${this.apiBaseUrl}/v1/projects/${projectId}/tasks`, request);
  }

  update(id: string, request: TaskUpdateRequest): Observable<TaskDetailDto> {
    return this.http.put<TaskDetailDto>(`${this.apiBaseUrl}/v1/tasks/${id}`, request);
  }

  moveStatus(id: string, request: TaskStatusMoveRequest): Observable<TaskDetailDto> {
    return this.http.patch<TaskDetailDto>(`${this.apiBaseUrl}/v1/tasks/${id}/status`, request);
  }

  moveOrder(id: string, request: TaskOrderMoveRequest): Observable<TaskDetailDto> {
    return this.http.patch<TaskDetailDto>(`${this.apiBaseUrl}/v1/tasks/${id}/order`, request);
  }

  assign(id: string, request: TaskAssignRequest): Observable<TaskDetailDto> {
    return this.http.patch<TaskDetailDto>(`${this.apiBaseUrl}/v1/tasks/${id}/assign`, request);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiBaseUrl}/v1/tasks/${id}`);
  }
}
