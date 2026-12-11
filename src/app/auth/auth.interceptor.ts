import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { API_BASE_URL, LOGIN_API_URL, AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (
    request.url === LOGIN_API_URL ||
    (request.url !== API_BASE_URL && !request.url.startsWith(`${API_BASE_URL}/`))
  ) {
    return next(request);
  }

  const token = inject(AuthService).getToken();
  if (!token) {
    return next(request);
  }

  return next(
    request.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    }),
  );
};
