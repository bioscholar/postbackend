import { HttpErrorResponse } from '@angular/common/http';
import { NotificationService, safeApiMessage } from './notification.service';

describe('NotificationService', () => {
  let notifications: NotificationService;

  beforeEach(() => {
    vi.useFakeTimers();
    notifications = new NotificationService();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('deduplicates active notifications and dismisses them automatically', () => {
    notifications.error('Login Failed', 'Invalid username or password.');
    notifications.error('Login Failed', 'Invalid username or password.');
    expect(notifications.notifications()).toHaveLength(1);

    vi.advanceTimersByTime(3600);
    expect(notifications.notifications()[0].leaving).toBe(true);

    vi.advanceTimersByTime(220);
    expect(notifications.notifications()).toHaveLength(0);
  });

  it('closes a notification on demand', () => {
    notifications.warning('Attention', 'Please check the selected dates.');
    const id = notifications.notifications()[0].id;
    notifications.dismiss(id);
    expect(notifications.notifications()[0].leaving).toBe(true);

    vi.advanceTimersByTime(220);
    expect(notifications.notifications()).toHaveLength(0);
  });

  it('uses safe API response messages and rejects stack traces or sensitive text', () => {
    expect(
      safeApiMessage(
        new HttpErrorResponse({
          status: 400,
          error: { message: 'Email is already registered.' },
        }),
      ),
    ).toBe('Email is already registered.');

    expect(
      safeApiMessage(
        new HttpErrorResponse({
          status: 500,
          error: { message: 'java.lang.Exception: password failed\n at Auth.login' },
        }),
      ),
    ).toBeNull();
  });

  it('extracts readable field validation messages from Spring-style errors', () => {
    expect(
      safeApiMessage(
        new HttpErrorResponse({
          status: 400,
          error: {
            message: 'Validation failed',
            errors: [
              { field: 'email', defaultMessage: 'Email already exists.' },
              { field: 'mobileNumber', defaultMessage: 'Invalid mobile number.' },
            ],
          },
        }),
      ),
    ).toBe('Email already exists. Invalid mobile number.');
  });

  it('resolves an active confirmation as cancelled when a newer one replaces it', async () => {
    const first = notifications.confirm('First', 'First confirmation');
    const second = notifications.confirm('Second', 'Second confirmation');
    await expect(first).resolves.toBe(false);

    notifications.resolveConfirmation(true);
    await expect(second).resolves.toBe(true);
    expect(notifications.confirmation()).toBeNull();
  });
});
