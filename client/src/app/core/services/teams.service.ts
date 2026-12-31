import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import { TeamDetailDto, TeamListItemDto } from '../models/team.models';

@Injectable({ providedIn: 'root' })
export class TeamsService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly basePath = `${this.apiBaseUrl}/v1/teams`;

  list(): Observable<TeamListItemDto[]> {
    return this.http.get<TeamListItemDto[]>(this.basePath);
  }

  getById(id: string): Observable<TeamDetailDto> {
    return this.http.get<TeamDetailDto>(`${this.basePath}/${id}`);
  }
}
