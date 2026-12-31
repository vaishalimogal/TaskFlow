import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from '../services/auth.service';
import { API_BASE_URL } from '../services/api-base-url.token';
import { SignalRService } from '../services/signalr.service';
import { APP_ROUTES } from '../constants/app-routes';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let router: Router;
  const apiBaseUrl = 'https://api.test';

  const authServiceMock = {
    getAccessToken: vi.fn(),
    refresh: vi.fn(),
    clearSession: vi.fn(),
  };

  const signalRServiceMock = {
    getConnectionId: vi.fn(),
    disconnect: vi.fn(),
  };

  beforeEach(() => {
    authServiceMock.getAccessToken.mockReset();
    authServiceMock.refresh.mockReset();
    authServiceMock.clearSession.mockReset();
    signalRServiceMock.getConnectionId.mockReset();
    signalRServiceMock.disconnect.mockReset();
    signalRServiceMock.disconnect.mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        { provide: AuthService, useValue: authServiceMock },
        { provide: SignalRService, useValue: signalRServiceMock },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('adds bearer token and SignalR connection id for API requests', () => {
    authServiceMock.getAccessToken.mockReturnValue('access-token');
    signalRServiceMock.getConnectionId.mockReturnValue('conn-123');

    http.get(`${apiBaseUrl}/v1/projects`).subscribe();

    const req = httpMock.expectOne(`${apiBaseUrl}/v1/projects`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(req.request.headers.get('X-SignalR-ConnectionId')).toBe('conn-123');
    req.flush([]);
  });

  it('does not attach bearer token to auth login requests', () => {
    authServiceMock.getAccessToken.mockReturnValue('access-token');
    signalRServiceMock.getConnectionId.mockReturnValue('conn-123');

    http.post(`${apiBaseUrl}/v1/auth/login`, {}).subscribe();

    const req = httpMock.expectOne(`${apiBaseUrl}/v1/auth/login`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.headers.get('X-SignalR-ConnectionId')).toBe('conn-123');
    req.flush({});
  });

  it('refreshes and retries once after a 401 from an API request', () => {
    authServiceMock.getAccessToken.mockReturnValue('expired-token');
    signalRServiceMock.getConnectionId.mockReturnValue(null);
    authServiceMock.refresh.mockImplementation(() => {
      authServiceMock.getAccessToken.mockReturnValue('new-token');
      return of({});
    });

    let responseBody: unknown;
    http.get(`${apiBaseUrl}/v1/projects`).subscribe((body) => {
      responseBody = body;
    });

    const first = httpMock.expectOne(`${apiBaseUrl}/v1/projects`);
    expect(first.request.headers.get('Authorization')).toBe('Bearer expired-token');
    first.flush({}, { status: 401, statusText: 'Unauthorized' });

    const retry = httpMock.expectOne(`${apiBaseUrl}/v1/projects`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    retry.flush([{ id: 'p1' }]);

    expect(responseBody).toEqual([{ id: 'p1' }]);
    expect(authServiceMock.refresh).toHaveBeenCalledTimes(1);
  });

  it('clears session and redirects to login when refresh fails after 401', () => {
    authServiceMock.getAccessToken.mockReturnValue('expired-token');
    signalRServiceMock.getConnectionId.mockReturnValue(null);
    authServiceMock.refresh.mockReturnValue(throwError(() => new Error('refresh failed')));

    let error: unknown;
    http.get(`${apiBaseUrl}/v1/projects`).subscribe({
      error: (err) => {
        error = err;
      },
    });

    const first = httpMock.expectOne(`${apiBaseUrl}/v1/projects`);
    first.flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(authServiceMock.clearSession).toHaveBeenCalledTimes(1);
    expect(signalRServiceMock.disconnect).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/', APP_ROUTES.auth, 'login']);
    expect(error).toBeInstanceOf(Error);
  });
});
