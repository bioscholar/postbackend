import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { timeout } from 'rxjs';
import { API_BASE_URL, LOGIN_API_URL, AuthService } from './auth.service';

export const API_REQUEST_TIMEOUT_MS = 30_000;
export const REPORT_DOWNLOAD_TIMEOUT_MS = 60_000;

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const isApiRequest =
    request.url === API_BASE_URL || request.url.startsWith(`${API_BASE_URL}/`);

  if (!isApiRequest) {
    return next(request);
  }

  const requestTimeoutMs = request.url.includes('/reports/')
    ? REPORT_DOWNLOAD_TIMEOUT_MS
    : API_REQUEST_TIMEOUT_MS;

  if (request.url === LOGIN_API_URL) {
    return next(request).pipe(timeout(requestTimeoutMs));
  }

  const token = inject(AuthService).getToken();
  if (!token) {
    return next(request).pipe(timeout(requestTimeoutMs));
  }

  return next(
    request.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    }),
  ).pipe(timeout(requestTimeoutMs));
};
