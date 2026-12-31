import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpBackend, HttpClient } from '@angular/common/http';
import {
  Observable,
  catchError,
  finalize,
  firstValueFrom,
  map,
  of,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import {
  AuthResponse,
  LoginRequest,
  LogoutRequest,
  RefreshTokenRequest,
  RegisterRequest,
  UserDto,
} from '../models/auth.models';

const REFRESH_TOKEN_STORAGE_KEY = 'taskflow.refresh_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly httpBackend = inject(HttpBackend);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly rawHttp = new HttpClient(this.httpBackend);

  private readonly currentUserSignal = signal<UserDto | null>(null);
  private readonly accessTokenSignal = signal<string | null>(null);
  private readonly authReadySignal = signal(false);

  private refreshInFlight$: Observable<AuthResponse> | null = null;
  private sessionVersion = 0;

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly accessToken = this.accessTokenSignal.asReadonly();
  readonly isAuthenticated = computed(
    () => this.currentUserSignal() !== null && this.accessTokenSignal() !== null,
  );
  readonly authReady = this.authReadySignal.asReadonly();

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiBaseUrl}/v1/auth/login`, request)
      .pipe(tap((response) => this.handleAuthSuccess(response)));
  }

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiBaseUrl}/v1/auth/register`, request)
      .pipe(tap((response) => this.handleAuthSuccess(response)));
  }

  logout(): Observable<void> {
    const refreshToken = this.getRefreshToken();
    const accessToken = this.accessTokenSignal();

    if (!refreshToken || !accessToken) {
      this.clearSession();
      return of(void 0);
    }

    const request: LogoutRequest = { refreshToken };
    return this.http.post<void>(`${this.apiBaseUrl}/v1/auth/logout`, request).pipe(
      catchError(() => of(void 0)),
      finalize(() => this.clearSession()),
      map(() => void 0),
    );
  }

  refresh(): Observable<AuthResponse> {
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      this.clearSession();
      return throwError(() => new Error('No refresh token available.'));
    }

    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    const request: RefreshTokenRequest = { refreshToken };
    const version = this.sessionVersion;
    this.refreshInFlight$ = this.rawHttp
      .post<AuthResponse>(`${this.apiBaseUrl}/v1/auth/refresh`, request)
      .pipe(
        tap((response) => {
          if (this.sessionVersion === version) {
            this.handleAuthSuccess(response);
          }
        }),
        catchError((error) => {
          if (this.sessionVersion === version) {
            this.clearSession();
          }
          return throwError(() => error);
        }),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1),
      );

    return this.refreshInFlight$;
  }

  me(): Observable<UserDto> {
    return this.http
      .get<UserDto>(`${this.apiBaseUrl}/v1/auth/me`)
      .pipe(tap((user) => this.currentUserSignal.set(user)));
  }

  getAccessToken(): string | null {
    return this.accessTokenSignal();
  }

  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  }

  hasRefreshToken(): boolean {
    return !!this.getRefreshToken();
  }

  clearSession(): void {
    this.sessionVersion++;
    this.accessTokenSignal.set(null);
    this.currentUserSignal.set(null);
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  }

  async restoreSession(): Promise<void> {
    if (this.authReadySignal()) {
      return;
    }

    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      this.authReadySignal.set(true);
      return;
    }

    try {
      await firstValueFrom(this.refresh());
    } catch {
      this.clearSession();
    } finally {
      this.authReadySignal.set(true);
    }
  }

  private handleAuthSuccess(response: AuthResponse): void {
    this.accessTokenSignal.set(response.accessToken);
    this.currentUserSignal.set(response.user);
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, response.refreshToken);
  }
}
