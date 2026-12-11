import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { NotificationService, safeApiMessage } from '../notifications/notification.service';

export function handleParcelApiError(
  error: unknown,
  fallbackMessage: string,
  auth: AuthService,
  router: Router,
  notifications: NotificationService,
): void {
  if (error instanceof HttpErrorResponse && error.status === 401) {
    auth.logout();
    notifications.error(
      'Session Expired',
      'Session expired. Please log in again.',
    );
    void router.navigate(['/login']);
    return;
  }

  if (error instanceof HttpErrorResponse && error.status === 403) {
    notifications.error('Access Denied', 'Access denied.');
    return;
  }

  const message = safeApiMessage(error);
  if (error instanceof HttpErrorResponse && error.status === 400) {
    notifications.error(
      'Invalid Parcel Details',
      message ?? 'Invalid parcel details.',
    );
    return;
  }

  notifications.error(
    error instanceof HttpErrorResponse ? 'Parcel Request Failed' : 'Parcel Error',
    message ?? fallbackMessage,
  );
}
