import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_SESSION_STORAGE_KEY, AuthService } from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import { NotificationService } from '../notifications/notification.service';
import { Employee } from './employee.models';
import { EMPLOYEES_API_URL } from './employee.service';
import { UserManagementComponent } from './user-management.component';

describe('UserManagementComponent', () => {
  let fixture: ComponentFixture<UserManagementComponent>;
  let element: HTMLElement;
  let httpTesting: HttpTestingController;
  let notifications: NotificationService;
  let auth: AuthService;
  let router: Router;

  const employee: Employee = {
    id: 21,
    name: 'Taylor Employee',
    username: 'taylor.employee',
    email: 'taylor@aroora.com',
    mobileNumber: '9876543210',
    role: 'EMPLOYEE',
    active: true,
    createdAt: '2026-03-15T10:20:30',
  };

  beforeEach(async () => {
    sessionStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({
        token: 'test-admin-token',
        tokenType: 'Bearer',
        userId: 1,
        name: 'Test Admin',
        email: 'admin@aroora.com',
        role: 'ADMIN',
        message: 'Login successful',
      }),
    );
    await TestBed.configureTestingModule({
      imports: [UserManagementComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserManagementComponent);
    element = fixture.nativeElement as HTMLElement;
    httpTesting = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
    sessionStorage.clear();
  });

  it('loads real employee records with the admin bearer token and shows the requested columns', () => {
    const request = httpTesting.expectOne(EMPLOYEES_API_URL);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-admin-token');
    request.flush([employee]);
    fixture.detectChanges();

    expect(element.textContent).toContain('EMPLOYEE');
    expect(element.textContent).toContain('taylor.employee');
    expect(element.textContent).toContain('taylor@aroora.com');
    expect(element.textContent).toContain('9876543210');
    expect(element.textContent).toContain('Mar 15, 2026');
    expect(element.textContent).not.toContain('Test Admin</strong>');
    expect(element.textContent).not.toContain('Password');
  });

  it('creates an employee with the requested payload and refreshes the list', () => {
    httpTesting.expectOne(EMPLOYEES_API_URL).flush([]);
    fixture.detectChanges();
    openCreateForm();
    fillValidCreateForm();
    element.querySelector<HTMLButtonElement>('.user-editor__actions button[type="submit"]')?.click();
    fixture.detectChanges();

    const createRequest = httpTesting.expectOne(EMPLOYEES_API_URL);
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.headers.get('Authorization')).toBe('Bearer test-admin-token');
    expect(createRequest.request.body).toEqual({
      name: 'Morgan Employee',
      username: 'morgan.employee',
      email: 'morgan@aroora.com',
      mobileNumber: '9876543211',
      password: 'Employee@123',
      confirmPassword: 'Employee@123',
      active: true,
    });
    createRequest.flush({ message: 'Employee created successfully.' }, { status: 201, statusText: 'Created' });

    httpTesting.expectOne(EMPLOYEES_API_URL).flush([
      { ...employee, id: 22, name: 'Morgan Employee', username: 'morgan.employee' },
    ]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Morgan Employee');
    expect(element.textContent).not.toContain('Employee@123');
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      message: 'Employee created successfully.',
    });
  });

  it('blocks invalid mobile numbers and mismatched passwords before sending a request', () => {
    httpTesting.expectOne(EMPLOYEES_API_URL).flush([]);
    fixture.detectChanges();
    openCreateForm();
    fillValidCreateForm();
    setField('mobileNumber', '123');
    element.querySelector<HTMLButtonElement>('.user-editor__actions button[type="submit"]')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Enter a valid 10-digit mobile number.');
    expect(notifications.notifications().at(-1)).toMatchObject({
      title: 'Invalid Mobile Number',
      message: 'Invalid mobile number.',
    });
    httpTesting.expectNone(EMPLOYEES_API_URL, 'invalid mobile must not be submitted');

    setField('mobileNumber', '9876543211');
    setField('confirmPassword', 'different-password');
    element.querySelector<HTMLButtonElement>('.user-editor__actions button[type="submit"]')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Passwords do not match.');
    expect(notifications.notifications().at(-1)?.message).toBe('Passwords do not match.');
    httpTesting.expectNone(EMPLOYEES_API_URL, 'mismatched passwords must not be submitted');
  });

  it('shows backend duplicate validation messages and restores the save state', () => {
    httpTesting.expectOne(EMPLOYEES_API_URL).flush([]);
    fixture.detectChanges();
    openCreateForm();
    fillValidCreateForm();
    element.querySelector<HTMLButtonElement>('.user-editor__actions button[type="submit"]')?.click();
    const createRequest = httpTesting.expectOne(EMPLOYEES_API_URL);
    createRequest.flush(
      { message: 'Username already exists.' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(notifications.notifications().at(-1)).toMatchObject({
      title: 'Username Already Exists',
      message: 'Username already exists.',
    });
    expect(element.querySelector<HTMLButtonElement>('.user-editor__actions button[type="submit"]')?.disabled).toBe(false);
  });

  it('loads employee details, updates supported fields, then refreshes the list', () => {
    httpTesting.expectOne(EMPLOYEES_API_URL).flush([employee]);
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.user-action--view')?.click();
    httpTesting.expectOne(`${EMPLOYEES_API_URL}/21`).flush(employee);
    fixture.detectChanges();
    expect(element.textContent).toContain('ACCOUNT DETAILS');
    expect(element.textContent).toContain('Created Date');

    element.querySelectorAll<HTMLButtonElement>('.user-table__actions .user-action')[1]?.click();
    fixture.detectChanges();
    setField('fullName', 'Updated Taylor');
    setField('username', 'taylor.updated');
    element.querySelector<HTMLButtonElement>('.user-editor__actions button[type="submit"]')?.click();

    const updateRequest = httpTesting.expectOne(`${EMPLOYEES_API_URL}/21`);
    expect(updateRequest.request.method).toBe('PUT');
    expect(updateRequest.request.body).toEqual({
      name: 'Updated Taylor',
      username: 'taylor.updated',
      email: 'taylor@aroora.com',
      mobileNumber: '9876543210',
    });
    updateRequest.flush({ message: 'Employee details updated successfully.' });

    httpTesting.expectOne(EMPLOYEES_API_URL).flush([
      { ...employee, name: 'Updated Taylor', username: 'taylor.updated' },
    ]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Updated Taylor');
    expect(notifications.notifications().at(-1)?.message).toBe(
      'Employee details updated successfully.',
    );
  });

  it('requires confirmation before activating or deactivating an employee', async () => {
    httpTesting.expectOne(EMPLOYEES_API_URL).flush([employee]);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.user-table__actions button:nth-child(3)')?.click();
    fixture.detectChanges();
    expect(notifications.confirmation()?.message).toBe(
      'Are you sure you want to deactivate this employee?',
    );
    expect(httpTesting.match((request) => request.url.includes('/status'))).toHaveLength(0);

    notifications.resolveConfirmation(true);
    await Promise.resolve();
    const statusRequest = httpTesting.expectOne(
      `${EMPLOYEES_API_URL}/21/status?active=false`,
    );
    expect(statusRequest.request.method).toBe('PATCH');
    expect(statusRequest.request.headers.get('Authorization')).toBe('Bearer test-admin-token');
    statusRequest.flush({ message: 'Employee deactivated successfully.' });
    httpTesting.expectOne(EMPLOYEES_API_URL).flush([{ ...employee, active: false }]);
    fixture.detectChanges();
    expect(notifications.notifications().at(-1)?.message).toBe(
      'Employee deactivated successfully.',
    );

    element.querySelector<HTMLButtonElement>('.user-table__actions button:nth-child(3)')?.click();
    expect(notifications.confirmation()?.message).toBe(
      'Are you sure you want to activate this employee?',
    );
    notifications.resolveConfirmation(true);
    await Promise.resolve();
    const activateRequest = httpTesting.expectOne(
      `${EMPLOYEES_API_URL}/21/status?active=true`,
    );
    activateRequest.flush({ message: 'Employee activated successfully.' });
    httpTesting.expectOne(EMPLOYEES_API_URL).flush([employee]);
    fixture.detectChanges();
    expect(notifications.notifications().at(-1)?.message).toBe(
      'Employee activated successfully.',
    );
  });

  it('clears expired authentication and redirects to login on HTTP 401', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    httpTesting.expectOne(EMPLOYEES_API_URL).flush(
      { message: 'Unauthorized' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(auth.isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(notifications.notifications().at(-1)).toMatchObject({
      title: 'Session Expired',
      message: 'Session expired. Please log in again.',
    });
  });

  it('shows access denied for HTTP 403 without clearing the admin session', () => {
    httpTesting.expectOne(EMPLOYEES_API_URL).flush(
      { message: 'Forbidden' },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(auth.isAuthenticated()).toBe(true);
    expect(notifications.notifications().at(-1)).toMatchObject({
      title: 'Access Denied',
      message: 'You do not have permission to manage employees.',
    });
  });

  function openCreateForm(): void {
    element.querySelector<HTMLButtonElement>('.user-management-create')?.click();
    fixture.detectChanges();
  }

  function fillValidCreateForm(): void {
    setField('fullName', 'Morgan Employee');
    setField('email', 'morgan@aroora.com');
    setField('mobileNumber', '9876543211');
    setField('username', 'morgan.employee');
    setField('password', 'Employee@123');
    setField('confirmPassword', 'Employee@123');
  }

  function setField(name: string, value: string): void {
    const field = element.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[formControlName="${name}"]`,
    );
    if (!field) {
      throw new Error(`Missing employee form field: ${name}`);
    }

    field.value = value;
    field.dispatchEvent(
      new Event(field instanceof HTMLSelectElement ? 'change' : 'input', {
        bubbles: true,
      }),
    );
    fixture.detectChanges();
  }
});
