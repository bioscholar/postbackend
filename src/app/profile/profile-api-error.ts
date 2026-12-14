import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';
import { classifyApiError } from '../services/api-response';

export function handleProfileApiError(
  error: unknown,
  auth: AuthService,
  router: Router,
  notifications: NotificationService,
): boolean {
  if (!(error instanceof HttpErrorResponse)) {
    return false;
  }

  if (error.status === 401 || error.status === 403) {
    const classified = classifyApiError(error, 'Access denied.', {
      forbiddenMessage: 'Access denied.',
    });
    if (classified.isUnauthorized) {
      auth.logout();
      notifications.error(classified.title, classified.message);
      void router.navigate(['/login']);
      return true;
    }

    notifications.error(classified.title, classified.message);
    return true;
  }

  return false;
}
