import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';

export function handleProfileApiError(
  error: unknown,
  auth: AuthService,
  router: Router,
  notifications: NotificationService,
): boolean {
  if (!(error instanceof HttpErrorResponse)) {
    return false;
  }

  if (error.status === 401) {
    auth.logout();
    notifications.error(
      'Session Expired',
      'Session expired. Please log in again.',
    );
    void router.navigate(['/login']);
    return true;
  }

  if (error.status === 403) {
    notifications.error('Access Denied', 'Access denied.');
    return true;
  }

  return false;
}
