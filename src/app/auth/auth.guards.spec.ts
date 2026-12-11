import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AUTH_SESSION_STORAGE_KEY } from './auth.service';
import { authenticatedGuard, roleGuard } from './auth.guards';

@Component({ standalone: true, template: 'Login' })
class LoginTestPage {}

@Component({ standalone: true, template: 'Parcel' })
class ParcelTestPage {}

@Component({ standalone: true, template: 'Admin' })
class AdminTestPage {}

describe('authentication route guards', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginTestPage, ParcelTestPage, AdminTestPage],
      providers: [
        provideRouter([
          {
            path: 'private',
            component: ParcelTestPage,
            canActivate: [authenticatedGuard],
          },
          {
            path: 'create-parcel',
            component: ParcelTestPage,
            canActivate: [authenticatedGuard],
          },
          {
            path: 'admin',
            component: AdminTestPage,
            canActivate: [roleGuard('ADMIN')],
          },
          { path: 'login', component: LoginTestPage },
        ]),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('redirects unauthenticated users to login', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/private', LoginTestPage);
    expect(page).toBeInstanceOf(LoginTestPage);
  });

  it('blocks employees from admin routes', async () => {
    setSession('EMPLOYEE');
    const harness = await RouterTestingHarness.create();
    const employeePage = await harness.navigateByUrl('/admin', ParcelTestPage);
    expect(employeePage).toBeInstanceOf(ParcelTestPage);
  });

  it('permits admins to access admin routes', async () => {
    setSession('ADMIN');
    const harness = await RouterTestingHarness.create();
    const adminPage = await harness.navigateByUrl('/admin', AdminTestPage);
    expect(adminPage).toBeInstanceOf(AdminTestPage);
  });
});

function setSession(role: 'ADMIN' | 'EMPLOYEE'): void {
  sessionStorage.setItem(
    AUTH_SESSION_STORAGE_KEY,
    JSON.stringify({
      token: 'test-token',
      tokenType: 'Bearer',
      userId: 1,
      name: 'Test User',
      email: 'user@test.com',
      role,
      message: 'Login successful',
    }),
  );
}
