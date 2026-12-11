import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { AuthService, LOGIN_API_URL, API_BASE_URL, AUTH_SESSION_STORAGE_KEY } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    sessionStorage.clear();
  });

  it('uses the deployed Railway API base URL', () => {
    expect(API_BASE_URL).toBe(
      'https://arooracrobackend-production.up.railway.app/api',
    );
    expect(LOGIN_API_URL).toBe(`${API_BASE_URL}/auth/login`);
  });

  it('posts the supplied identifier as username, persists the session, and excludes login from auth interception', () => {
    auth
      .login({
        identifier: 'ui-test@example.invalid',
        password: 'test-password-value',
      })
      .subscribe();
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

    expect(auth.currentUser()?.email).toBe('ui-test@example.invalid');
    expect(JSON.parse(sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY) ?? '{}').token).toBe(
      'jwt-token',
    );
  });

  it('adds a bearer token to same-origin API requests only', () => {
    auth
      .login({
        identifier: 'ui-test@example.invalid',
        password: 'test-password-value',
      })
      .subscribe();
    httpTesting.expectOne(LOGIN_API_URL).flush({
      token: 'jwt-token',
      tokenType: 'Bearer',
      userId: 1,
      name: 'Test Admin',
      email: 'ui-test@example.invalid',
      role: 'ADMIN',
      message: 'Login successful',
    });

    http.get(`${API_BASE_URL}/parcels`).subscribe();
    const protectedRequest = httpTesting.expectOne(`${API_BASE_URL}/parcels`);
    expect(protectedRequest.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    protectedRequest.flush([]);

    http.get('https://example.test/data').subscribe();
    const externalRequest = httpTesting.expectOne('https://example.test/data');
    expect(externalRequest.request.headers.has('Authorization')).toBe(false);
    externalRequest.flush({});
  });
});
