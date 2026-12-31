import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';
import { AuthService } from '../services/auth.service';
import { APP_ROUTES } from '../constants/app-routes';

describe('auth guards', () => {
  const authServiceMock = {
    isAuthenticated: vi.fn(),
  };

  beforeEach(() => {
    authServiceMock.isAuthenticated.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: authServiceMock }, provideRouter([])],
    });
  });

  it('authGuard allows navigation when authenticated', () => {
    authServiceMock.isAuthenticated.mockReturnValue(true);

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as never, { url: '/projects' } as never),
    );

    expect(result).toBe(true);
  });

  it('authGuard redirects to login with returnUrl when not authenticated', () => {
    authServiceMock.isAuthenticated.mockReturnValue(false);
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as never, { url: '/projects/42' } as never),
    ) as UrlTree;

    expect(router.serializeUrl(result)).toBe('/auth/login?returnUrl=%2Fprojects%2F42');
  });

  it('guestGuard allows navigation when not authenticated', () => {
    authServiceMock.isAuthenticated.mockReturnValue(false);

    const result = TestBed.runInInjectionContext(() => guestGuard({} as never, {} as never));

    expect(result).toBe(true);
  });

  it('guestGuard redirects authenticated users to dashboard', () => {
    authServiceMock.isAuthenticated.mockReturnValue(true);
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() => guestGuard({} as never, {} as never)) as UrlTree;

    expect(router.serializeUrl(result)).toBe(`/${APP_ROUTES.dashboard}`);
  });
});
