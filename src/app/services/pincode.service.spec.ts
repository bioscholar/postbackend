import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AUTH_SESSION_STORAGE_KEY, API_BASE_URL } from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import { PincodeService, type PincodeOffice } from './pincode.service';

describe('PincodeService', () => {
  let service: PincodeService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({
        token: 'test-jwt',
        tokenType: 'Bearer',
        userId: 1,
        name: 'Test Admin',
        email: 'admin@test.com',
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
    service = TestBed.inject(PincodeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  });

  it('uses the authenticated Spring endpoint and maps multiple post offices', () => {
    let offices: PincodeOffice[] | undefined;
    service.lookup('637406').subscribe((response) => {
      offices = response;
    });

    const request = http.expectOne(
      `${API_BASE_URL}/address/pincode/637406`,
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    request.flush({
      data: [
        { postOfficeName: 'Namagiripettai', district: 'Namakkal', state: 'Tamil Nadu' },
        { officeName: 'Rasipuram', districtName: 'Namakkal', stateName: 'Tamil Nadu' },
      ],
    });

    expect(offices).toEqual([
      { postOfficeName: 'Namagiripettai', district: 'Namakkal', state: 'Tamil Nadu' },
      { postOfficeName: 'Rasipuram', district: 'Namakkal', state: 'Tamil Nadu' },
    ]);
  });

  it('returns an empty result for a PIN code not found by the API', () => {
    let offices: PincodeOffice[] | undefined;
    service.lookup('000000').subscribe((response) => {
      offices = response;
    });

    http.expectOne(`${API_BASE_URL}/address/pincode/000000`).flush(
      { message: 'PIN code not found' },
      { status: 404, statusText: 'Not Found' },
    );
    expect(offices).toEqual([]);
  });

  it('searches address text through the authenticated endpoint and returns PIN codes', () => {
    let results: unknown;
    service.search('Rasipuram').subscribe((response) => {
      results = response;
    });

    const request = http.expectOne(
      `${API_BASE_URL}/address/search?query=Rasipuram`,
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    request.flush({
      results: [
        {
          postOfficeName: 'Rasipuram',
          pincode: 637408,
          district: 'Namakkal',
          state: 'Tamil Nadu',
        },
        {
          postOffice: 'Rasipuram East',
          pinCode: '637401',
          districtName: 'Namakkal',
          stateName: 'Tamil Nadu',
        },
      ],
    });

    expect(results).toEqual([
      {
        postOfficeName: 'Rasipuram',
        pinCode: '637408',
        district: 'Namakkal',
        state: 'Tamil Nadu',
      },
      {
        postOfficeName: 'Rasipuram East',
        pinCode: '637401',
        district: 'Namakkal',
        state: 'Tamil Nadu',
      },
    ]);
  });

  it('reuses cached address search results without another HTTP request', () => {
    let first: unknown;
    let second: unknown;
    service.search('Rasipuram').subscribe((response) => {
      first = response;
    });
    http
      .expectOne(`${API_BASE_URL}/address/search?query=Rasipuram`)
      .flush([
        {
          postOfficeName: 'Rasipuram',
          pinCode: '637408',
          district: 'Namakkal',
          state: 'Tamil Nadu',
        },
      ]);

    service.search('  rasipuram  ').subscribe((response) => {
      second = response;
    });

    http.expectNone(`${API_BASE_URL}/address/search?query=rasipuram`);
    expect(second).toEqual(first);
  });

  it('shares an in-flight address search between duplicate subscribers', () => {
    let first: unknown;
    let second: unknown;
    service.search('Namakkal').subscribe((response) => {
      first = response;
    });
    service.search('Namakkal').subscribe((response) => {
      second = response;
    });

    const request = http.expectOne(
      `${API_BASE_URL}/address/search?query=Namakkal`,
    );
    request.flush([
      {
        postOfficeName: 'Namakkal H.O',
        pinCode: '637001',
        district: 'Namakkal',
        state: 'Tamil Nadu',
      },
    ]);

    expect(first).toEqual(second);
  });

  it.each([
    ['Namakkal', 'Namakkal'],
    ['Rasipuram', 'Rasipuram'],
    ['Coimbatore', 'Coimbatore'],
    ['637408', '637408'],
  ])('searches %s through the existing address endpoint', (query, expected) => {
    service.search(query).subscribe();
    const request = http.expectOne(
      `${API_BASE_URL}/address/search?query=${expected}`,
    );
    request.flush([]);
  });

  it('surfaces malformed lookup responses as errors', () => {
    let error: unknown;
    service.lookup('637406').subscribe({
      error: (caught: unknown) => {
        error = caught;
      },
    });

    http.expectOne(`${API_BASE_URL}/address/pincode/637406`).flush({
      data: [{ postOfficeName: 'Namagiripettai' }],
    });
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('incomplete post office details');
  });
});
