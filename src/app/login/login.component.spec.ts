import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { AuthService, LOGIN_API_URL, AUTH_SESSION_STORAGE_KEY } from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import { LoginComponent } from './login.component';
import { NotificationService } from '../notifications/notification.service';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let element: HTMLElement;
  let httpTesting: HttpTestingController;
  let router: Router;
  let auth: AuthService;
  let notifications: NotificationService;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    element = fixture.nativeElement as HTMLElement;
    httpTesting = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthService);
    notifications = TestBed.inject(NotificationService);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
    sessionStorage.clear();
  });

  it('renders the login form without the welcome heading', () => {
    expect(element.textContent).not.toContain('Welcome Back!');
    expect(element.querySelector('.brand__logo')?.getAttribute('src')).toBe(
      '/aroora-logo.webp',
    );
    expect(element.querySelector('label[for="identifier"]')?.textContent).toContain(
      'Username or Email Address',
    );
    expect(element.querySelector('label[for="password"]')?.textContent).toContain(
      'Password',
    );
    expect(element.querySelector('.visibility-button')).not.toBeNull();
    expect(element.textContent).toContain('Remember Me');
    expect(element.textContent).toContain('Forgot Password?');
    expect(element.querySelector('.submit-button')?.textContent).toContain('Sign In');
  });

  it('submits an email identifier as username, stores the session, and routes the admin', () => {
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    setField('identifier', 'ui-test@example.invalid');
    setField('password', 'test-password-value');
    element.querySelector<HTMLButtonElement>('.submit-button')?.click();
    fixture.detectChanges();

    expect(element.querySelector<HTMLButtonElement>('.submit-button')?.disabled).toBe(true);
    expect(element.textContent).toContain('Signing in');

    const request = httpTesting.expectOne(LOGIN_API_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      username: 'ui-test@example.invalid',
      password: 'test-password-value',
    });
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({
      token: 'jwt-token',
      tokenType: 'Bearer',
      userId: 1,
      name: 'Test Admin',
      email: 'ui-test@example.invalid',
      role: 'ADMIN',
      message: 'Login successful',
    });

    expect(auth.currentUser()?.name).toBe('Test Admin');
    expect(JSON.parse(sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY) ?? '{}').token).toBe(
      'jwt-token',
    );
    expect(navigate).toHaveBeenCalledWith('/parcel-reports');
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      title: 'Login Successful',
      message: 'Welcome back, Test Admin!',
    });
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('.submit-button')?.disabled).toBe(
      false,
    );
  });

  it('shows server validation errors and invalid-credential feedback', () => {
    setField('identifier', 'ui-test@example.invalid');
    setField('password', 'test-password-value');
    element.querySelector<HTMLButtonElement>('.submit-button')?.click();
    httpTesting
      .expectOne(LOGIN_API_URL)
      .flush(
        { errors: { email: 'Email is not registered.' } },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();
    expect(notifications.notifications().at(-1)?.message).toContain(
      'Email is not registered.',
    );
    expect(element.querySelector<HTMLButtonElement>('.submit-button')?.disabled).toBe(
      false,
    );

    element.querySelector<HTMLButtonElement>('.submit-button')?.click();
    httpTesting
      .expectOne(LOGIN_API_URL)
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(notifications.notifications().at(-1)?.message).toBe(
      'Invalid username or password.',
    );
  });

  it('shows a backend connection message for network failures', () => {
    setField('identifier', 'employee@example.invalid');
    setField('password', 'test-password-value');
    element.querySelector<HTMLButtonElement>('.submit-button')?.click();
    httpTesting.expectOne(LOGIN_API_URL).error(new ProgressEvent('error'));
    fixture.detectChanges();

    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'error',
      message: 'Backend server connection failed.',
    });
  });

  it('maps access, disabled-account, and server failures to safe error toasts', () => {
    setField('identifier', 'employee@example.invalid');
    setField('password', 'test-password-value');

    element.querySelector<HTMLButtonElement>('.submit-button')?.click();
    httpTesting.expectOne(LOGIN_API_URL).flush(
      { message: 'Access denied.' },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(notifications.notifications().at(-1)).toMatchObject({
      title: 'Access Denied',
      message: 'Access denied.',
    });

    element.querySelector<HTMLButtonElement>('.submit-button')?.click();
    httpTesting.expectOne(LOGIN_API_URL).flush(
      { message: 'Account disabled.' },
      { status: 401, statusText: 'Unauthorized' },
    );
    expect(notifications.notifications().at(-1)).toMatchObject({
      title: 'Account Disabled',
      message: 'Account disabled.',
    });

    element.querySelector<HTMLButtonElement>('.submit-button')?.click();
    httpTesting.expectOne(LOGIN_API_URL).flush(
      { message: 'java.lang.Exception: failure\n at Auth.login' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    expect(notifications.notifications().at(-1)).toMatchObject({
      title: 'Server Error',
      message: 'Unexpected server error.',
    });
    expect(notifications.notifications().map((toast) => toast.message).join(' '))
      .not.toContain('java.lang.Exception');
  });

  it('accepts a username and sends it through the API username field', () => {
    setField('identifier', 'employee.user');
    setField('password', 'test-password-value');
    element.querySelector<HTMLButtonElement>('.submit-button')?.click();

    const request = httpTesting.expectOne(LOGIN_API_URL);
    expect(request.request.body).toEqual({
      username: 'employee.user',
      password: 'test-password-value',
    });
    request.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();

    expect(notifications.notifications().at(-1)?.message).toBe(
      'Invalid username or password.',
    );
  });

  function setField(name: string, value: string): void {
    const field = element.querySelector<HTMLInputElement>(`[formControlName="${name}"]`);
    if (!field) {
      throw new Error(`Missing login field: ${name}`);
    }

    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }
});
