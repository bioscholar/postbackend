import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AUTH_SESSION_STORAGE_KEY,
  AuthService,
} from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import { NotificationService } from '../notifications/notification.service';
import { Profile } from '../services/profile.models';
import { PROFILE_API_URL } from '../services/profile.service';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent API integration', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let notifications: NotificationService;
  let auth: AuthService;

  beforeEach(async () => {
    sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(adminUser));
    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
    auth = TestBed.inject(AuthService);
    fixture = TestBed.createComponent(ProfileComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  });

  it('loads the authenticated profile with the bearer token and displays account fields', () => {
    const request = http.expectOne(PROFILE_API_URL);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    request.flush({ ...profile, companyName: 'Aroora Biotech' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Test Administrator');
    expect(element.textContent).toContain('test.admin');
    expect(element.textContent).toContain('admin@example.test');
    expect(element.textContent).toContain('9876543210');
    expect(element.textContent).not.toContain('Company Name');
    expect(element.querySelector('[formControlName="companyName"]')).toBeNull();
    expect(element.textContent).toContain('Administrator');
    expect(element.textContent).toContain('Active');
    expect(element.textContent).toContain('Dec 11, 2026');
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      message: 'Profile loaded successfully.',
    });
    expect(element.querySelector('.profile-photo__initials')?.textContent?.trim())
      .toBe('TA');
    expect(
      element.querySelector('.sidebar__item[aria-current="page"]')?.textContent,
    ).toContain('Profile');
    expect(
      element.querySelector<HTMLButtonElement>('.profile-photo__button')?.disabled,
    ).toBe(true);
    expect(element.querySelector('input[type="file"]')).toBeNull();
    expect(auth.currentUser()?.name).toBe('Test Administrator');
  });

  it('updates profile fields, reloads the server profile, and syncs the session identity', () => {
    http.expectOne(PROFILE_API_URL).flush(profile);
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.profile-card__actions button')?.click();
    fixture.detectChanges();
    setField('name', 'Updated Administrator');
    setField('username', 'updated.admin');
    setField('email', 'updated@example.test');
    setField('mobileNumber', '9123456780');
    element
      .querySelector<HTMLButtonElement>('.profile-edit-dialog button[type="submit"]')
      ?.click();
    fixture.detectChanges();

    const update = http.expectOne(PROFILE_API_URL);
    expect(update.request.method).toBe('PUT');
    expect(update.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    expect(update.request.body).toEqual({
      name: 'Updated Administrator',
      username: 'updated.admin',
      email: 'updated@example.test',
      mobileNumber: '9123456780',
    });
    update.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    http.expectOne(PROFILE_API_URL).flush({
      ...profile,
      name: 'Updated Administrator',
      username: 'updated.admin',
      email: 'updated@example.test',
      mobileNumber: '9123456780',
      companyName: 'Aroora Biotech',
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Updated Administrator');
    expect(element.textContent).toContain('updated.admin');
    expect(element.textContent).not.toContain('Company Name');
    expect(element.textContent).not.toContain('Aroora Biotech');
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      message: 'Profile updated successfully.',
    });
    expect(auth.currentUser()?.email).toBe('updated@example.test');
  });

  it('validates password confirmation and sends the password-change request', () => {
    http.expectOne(PROFILE_API_URL).flush(profile);
    fixture.detectChanges();

    setField('currentPassword', 'Current@123');
    setField('newPassword', 'NewPassword@123');
    setField('confirmPassword', 'Different@123');
    element.querySelector<HTMLButtonElement>('.profile-password-card button[type="submit"]')
      ?.click();
    fixture.detectChanges();

    http.expectNone(`${PROFILE_API_URL}/change-password`);
    expect(notifications.notifications().at(-1)?.message).toBe(
      'New passwords do not match.',
    );

    setField('confirmPassword', 'NewPassword@123');
    element.querySelector<HTMLButtonElement>('.profile-password-card button[type="submit"]')
      ?.click();
    fixture.detectChanges();
    const request = http.expectOne(`${PROFILE_API_URL}/change-password`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      currentPassword: 'Current@123',
      newPassword: 'NewPassword@123',
      confirmPassword: 'NewPassword@123',
    });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    request.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      message: 'Password changed successfully.',
    });
    expect(element.textContent).not.toContain('NewPassword@123');
  });

  it('toggles visibility for the password fields', () => {
    http.expectOne(PROFILE_API_URL).flush(profile);
    fixture.detectChanges();

    const newPassword = element.querySelector<HTMLInputElement>(
      '[formControlName="newPassword"]',
    );
    expect(newPassword?.type).toBe('password');
    element.querySelector<HTMLButtonElement>('.profile-password-toggle')?.click();
    fixture.detectChanges();
    expect(newPassword?.type).toBe('text');
  });

  it('displays the safe backend message for an incorrect current password', () => {
    http.expectOne(PROFILE_API_URL).flush(profile);
    fixture.detectChanges();
    setField('currentPassword', 'Wrong@123');
    setField('newPassword', 'NewPassword@123');
    setField('confirmPassword', 'NewPassword@123');
    element
      .querySelector<HTMLButtonElement>('.profile-password-card button[type="submit"]')
      ?.click();
    fixture.detectChanges();

    http.expectOne(`${PROFILE_API_URL}/change-password`).flush(
      { message: 'Current password is incorrect.' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'error',
      message: 'Current password is incorrect.',
    });
  });

  it('maps duplicate-account API errors to safe user-facing notifications', () => {
    http.expectOne(PROFILE_API_URL).flush(profile);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.profile-card__actions button')?.click();
    fixture.detectChanges();
    setField('name', 'Test Administrator');
    setField('username', 'taken.username');
    setField('email', 'admin@example.test');
    setField('mobileNumber', '9876543210');
    element
      .querySelector<HTMLButtonElement>('.profile-edit-dialog button[type="submit"]')
      ?.click();
    fixture.detectChanges();
    http.expectOne(PROFILE_API_URL).flush(
      { message: 'Username already exists' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'error',
      message: 'Username already exists.',
    });
  });

  it('prepopulates the edit dialog and cancels without changing profile data', () => {
    http.expectOne(PROFILE_API_URL).flush(profile);
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.profile-card__actions button')?.click();
    fixture.detectChanges();

    expect(
      element.querySelector<HTMLInputElement>('[formControlName="name"]')?.value,
    ).toBe('Test Administrator');
    expect(element.querySelector('[formControlName="companyName"]')).toBeNull();
    element
      .querySelector<HTMLButtonElement>('.profile-edit-dialog__actions .profile-button--secondary')
      ?.click();
    fixture.detectChanges();

    expect(element.querySelector('.profile-edit-dialog')).toBeNull();
    expect(element.textContent).toContain('Test Administrator');
    http.expectNone(PROFILE_API_URL);
  });

  it('blocks invalid profile data before making an update request', () => {
    http.expectOne(PROFILE_API_URL).flush(profile);
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.profile-card__actions button')?.click();
    fixture.detectChanges();
    setField('email', 'not-an-email');
    element
      .querySelector<HTMLButtonElement>('.profile-edit-dialog button[type="submit"]')
      ?.click();
    fixture.detectChanges();

    http.expectNone(PROFILE_API_URL);
    expect(element.querySelector('.profile-edit-dialog')?.textContent).toContain(
      'Enter a valid email address.',
    );
  });

  function setField(name: string, value: string): void {
    const field = element.querySelector<HTMLInputElement>(
      `[formControlName="${name}"]`,
    );
    if (!field) {
      throw new Error(`Missing profile form field: ${name}`);
    }

    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }
});

const adminUser = {
  token: 'test-jwt',
  tokenType: 'Bearer' as const,
  userId: 7,
  name: 'Logged In Admin',
  email: 'login@example.test',
  role: 'ADMIN' as const,
  message: 'Login successful',
};

const profile: Profile = {
  id: 1,
  name: 'Test Administrator',
  username: 'test.admin',
  email: 'admin@example.test',
  mobileNumber: '9876543210',
  role: 'ADMIN',
  active: true,
  createdAt: '2026-12-11T09:30:00',
};
