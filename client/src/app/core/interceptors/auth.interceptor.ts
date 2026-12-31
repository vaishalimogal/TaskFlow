import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { API_BASE_URL } from '../services/api-base-url.token';
import { APP_ROUTES } from '../constants/app-routes';
import { SignalRService } from '../services/signalr.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const apiBaseUrl = inject(API_BASE_URL);
  const signalRService = inject(SignalRService);

  const isApiRequest = req.url.startsWith(apiBaseUrl);
  const isAuthRequest =
    req.url.includes('/v1/auth/login') ||
    req.url.includes('/v1/auth/register') ||
    req.url.includes('/v1/auth/refresh') ||
    req.url.includes('/v1/auth/logout');

  const shouldAttachToken =
    isApiRequest &&
    !req.url.includes('/v1/auth/login') &&
    !req.url.includes('/v1/auth/register') &&
    !req.url.includes('/v1/auth/refresh');

  let authReq = req;
  const headers: Record<string, string> = {};
  const token = auth.getAccessToken();
  if (token && shouldAttachToken) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const connectionId = signalRService.getConnectionId();
  if (isApiRequest && connectionId) {
    headers['X-SignalR-ConnectionId'] = connectionId;
  }
  if (Object.keys(headers).length > 0) {
    authReq = req.clone({ setHeaders: headers });
  }

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }

      if (error.status !== 401 || !isApiRequest || isAuthRequest) {
        return throwError(() => error);
      }

      return auth.refresh().pipe(
        switchMap(() => {
          const nextToken = auth.getAccessToken();
          const retryHeaders: Record<string, string> = {};
          if (nextToken) {
            retryHeaders['Authorization'] = `Bearer ${nextToken}`;
          }
          const retryConnectionId = signalRService.getConnectionId();
          if (isApiRequest && retryConnectionId) {
            retryHeaders['X-SignalR-ConnectionId'] = retryConnectionId;
          }
          const retryReq = Object.keys(retryHeaders).length > 0 ? req.clone({ setHeaders: retryHeaders }) : req;
          return next(retryReq);
        }),
        catchError((refreshError) => {
          auth.clearSession();
          void signalRService.disconnect();
          void router.navigate(['/', APP_ROUTES.auth, 'login']);
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};
