import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';
import { classifyApiError } from './api-response';

export function handleParcelApiError(
  error: unknown,
  fallbackMessage: string,
  auth: AuthService,
  router: Router,
  notifications: NotificationService,
  notFoundMessage = 'The requested parcel record could not be found.',
): string {
  const classified = classifyApiError(error, fallbackMessage, {
    forbiddenMessage: 'Access denied.',
    notFoundMessage,
    validationTitle: 'Invalid Parcel Details',
    requestFailedTitle:
      error instanceof HttpErrorResponse ? 'Parcel Request Failed' : 'Parcel Error',
  });

  if (classified.isUnauthorized) {
    auth.logout();
    notifications.error(classified.title, classified.message);
    void router.navigate(['/login']);
    return classified.message;
  }

  if (
    error instanceof HttpErrorResponse &&
    error.status === 400 &&
    classified.message === fallbackMessage
  ) {
    const validationMessage = 'Invalid parcel details.';
    notifications.error('Invalid Parcel Details', validationMessage);
    return validationMessage;
  }

  notifications.error(classified.title, classified.message);
  return classified.message;
}
