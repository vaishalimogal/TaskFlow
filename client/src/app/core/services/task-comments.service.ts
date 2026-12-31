import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import { TaskCommentCreateRequest, TaskCommentDto } from '../models/comment.models';

@Injectable({ providedIn: 'root' })
export class TaskCommentsService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  list(taskId: string): Observable<TaskCommentDto[]> {
    return this.http.get<TaskCommentDto[]>(`${this.apiBaseUrl}/v1/tasks/${taskId}/comments`);
  }

  create(taskId: string, request: TaskCommentCreateRequest): Observable<TaskCommentDto> {
    return this.http.post<TaskCommentDto>(`${this.apiBaseUrl}/v1/tasks/${taskId}/comments`, request);
  }
}
