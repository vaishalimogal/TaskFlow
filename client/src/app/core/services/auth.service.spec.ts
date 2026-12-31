import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './api-base-url.token';
import { AuthResponse } from '../models/auth.models';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  const apiBaseUrl = 'https://api.test';

  const authResponse: AuthResponse = {
    accessToken: 'access-token',
    accessTokenExpiresAt: '2026-12-31T00:00:00Z',
    refreshToken: 'refresh-token',
    refreshTokenExpiresAt: '2027-01-01T00:00:00Z',
    user: {
      id: 'user-1',
      email: 'user@example.com',
      displayName: 'Test User',
      roles: ['User'],
    },
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
      ],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('stores tokens and user on successful login', () => {
    service.login({ email: 'user@example.com', password: 'Password123!' }).subscribe();

    const req = httpMock.expectOne(`${apiBaseUrl}/v1/auth/login`);
    expect(req.request.method).toBe('POST');
    req.flush(authResponse);

    expect(service.getAccessToken()).toBe('access-token');
    expect(service.getRefreshToken()).toBe('refresh-token');
    expect(service.currentUser()?.email).toBe('user@example.com');
    expect(service.isAuthenticated()).toBe(true);
  });

  it('clears the session on logout and posts the refresh token', () => {
    localStorage.setItem('taskflow.refresh_token', 'refresh-token');
    service.login({ email: 'user@example.com', password: 'Password123!' }).subscribe();
    httpMock.expectOne(`${apiBaseUrl}/v1/auth/login`).flush(authResponse);

    service.logout().subscribe();

    const req = httpMock.expectOne(`${apiBaseUrl}/v1/auth/logout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'refresh-token' });
    req.flush(null);

    expect(service.getAccessToken()).toBeNull();
    expect(service.getRefreshToken()).toBeNull();
    expect(service.currentUser()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });

  it('restoreSession marks auth ready when there is no refresh token', async () => {
    await service.restoreSession();

    expect(service.authReady()).toBe(true);
    expect(service.isAuthenticated()).toBe(false);
  });

  it('restoreSession refreshes the session when a refresh token exists', async () => {
    localStorage.setItem('taskflow.refresh_token', 'stored-refresh');

    const promise = service.restoreSession();
    const req = httpMock.expectOne(`${apiBaseUrl}/v1/auth/refresh`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'stored-refresh' });
    req.flush(authResponse);
    await promise;

    expect(service.authReady()).toBe(true);
    expect(service.isAuthenticated()).toBe(true);
    expect(service.getAccessToken()).toBe('access-token');
  });

  it('clearSession removes stored tokens and user state', () => {
    localStorage.setItem('taskflow.refresh_token', 'refresh-token');
    service.login({ email: 'user@example.com', password: 'Password123!' }).subscribe();
    httpMock.expectOne(`${apiBaseUrl}/v1/auth/login`).flush(authResponse);

    service.clearSession();

    expect(service.getAccessToken()).toBeNull();
    expect(service.getRefreshToken()).toBeNull();
    expect(service.currentUser()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });
});
