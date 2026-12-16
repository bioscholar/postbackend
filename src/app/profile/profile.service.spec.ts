import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AUTH_SESSION_STORAGE_KEY } from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import {
  ChangePasswordRequest,
  Profile,
  UpdateProfileRequest,
} from '../services/profile.models';
import { PROFILE_API_URL, ProfileService } from '../services/profile.service';

describe('ProfileService', () => {
  let service: ProfileService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({
        token: 'profile-jwt',
        tokenType: 'Bearer',
        userId: 7,
        name: 'Test Admin',
        email: 'admin@example.test',
        role: 'ADMIN',
        message: 'Login successful',
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ProfileService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  });

  it('uses the authenticated GET, PUT, and password PATCH endpoints', () => {
    let loaded: Profile | undefined;
    service.getProfile().subscribe((value) => {
      loaded = value;
    });
    const get = http.expectOne(PROFILE_API_URL);
    expect(get.request.method).toBe('GET');
    expect(get.request.headers.get('Authorization')).toBe('Bearer profile-jwt');
    get.flush({
      data: { ...profileResponse, companyName: 'Aroora Biotech' },
    });
    expect(loaded).toEqual(profile);

    const update: UpdateProfileRequest = {
      name: 'Updated Admin',
      username: 'updated.admin',
      email: 'updated@example.test',
      mobileNumber: '9123456780',
    };
    service.updateProfile(update).subscribe();
    const put = http.expectOne(PROFILE_API_URL);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual(update);
    put.flush(null, { status: 204, statusText: 'No Content' });

    const password: ChangePasswordRequest = {
      currentPassword: 'Current@123',
      newPassword: 'NewPassword@123',
      confirmPassword: 'NewPassword@123',
    };
    service.changePassword(password).subscribe();
    const patch = http.expectOne(`${PROFILE_API_URL}/change-password`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual(password);
    expect(patch.request.headers.get('Authorization')).toBe('Bearer profile-jwt');
    patch.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('rejects incomplete profile responses', () => {
    let caught: unknown;
    service.getProfile().subscribe({
      error: (error: unknown) => {
        caught = error;
      },
    });
    http.expectOne(PROFILE_API_URL).flush({ name: 'Incomplete' });
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toContain('invalid response');
  });
});

const profileResponse = {
  id: 1,
  name: 'Test Administrator',
  username: 'test.admin',
  email: 'admin@example.test',
  mobileNumber: '9876543210',
  role: 'ADMIN',
  active: true,
  createdAt: '2026-12-11T09:30:00',
};

const profile: Profile = {
  id: profileResponse.id,
  name: profileResponse.name,
  username: profileResponse.username,
  email: profileResponse.email,
  mobileNumber: profileResponse.mobileNumber,
  role: profileResponse.role,
  active: profileResponse.active,
  createdAt: profileResponse.createdAt,
};
