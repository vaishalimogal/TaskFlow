import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import { PagedResult } from '../models/common.models';
import {
  ProjectCreateRequest,
  ProjectDetailDto,
  ProjectListItemDto,
  ProjectListQuery,
  ProjectMemberAddRequest,
  ProjectUpdateRequest,
} from '../models/project.models';

@Injectable({ providedIn: 'root' })
export class ProjectsService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly basePath = `${this.apiBaseUrl}/v1/projects`;

  list(query: ProjectListQuery): Observable<PagedResult<ProjectListItemDto>> {
    let params = new HttpParams();
    if (query.page !== undefined) {
      params = params.set('page', query.page);
    }
    if (query.pageSize !== undefined) {
      params = params.set('pageSize', query.pageSize);
    }
    if (query.search) {
      params = params.set('search', query.search);
    }
    if (query.teamId) {
      params = params.set('teamId', query.teamId);
    }
    return this.http.get<PagedResult<ProjectListItemDto>>(this.basePath, { params });
  }

  getById(id: string): Observable<ProjectDetailDto> {
    return this.http.get<ProjectDetailDto>(`${this.basePath}/${id}`);
  }

  create(request: ProjectCreateRequest): Observable<ProjectDetailDto> {
    return this.http.post<ProjectDetailDto>(this.basePath, request);
  }

  update(id: string, request: ProjectUpdateRequest): Observable<ProjectDetailDto> {
    return this.http.put<ProjectDetailDto>(`${this.basePath}/${id}`, request);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.basePath}/${id}`);
  }

  addMember(projectId: string, request: ProjectMemberAddRequest): Observable<ProjectDetailDto> {
    return this.http.post<ProjectDetailDto>(`${this.basePath}/${projectId}/members`, request);
  }

  removeMember(projectId: string, userId: string): Observable<void> {
    return this.http.delete<void>(`${this.basePath}/${projectId}/members/${userId}`);
  }
}
