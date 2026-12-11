import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AUTH_SESSION_STORAGE_KEY } from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import { PARCELS_API_URL } from './parcel.service';
import {
  PARCEL_EXCEL_REPORT_URL,
  ReportService,
} from './report.service';

describe('ReportService', () => {
  let service: ReportService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({
        token: 'report-jwt',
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
    service = TestBed.inject(ReportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  });

  it('loads parcel records for the selected range through the existing date-range API', () => {
    service.getParcelReport('2026-12-01', '2026-12-11').subscribe();
    const request = http.expectOne(
      (candidate) =>
        candidate.url === `${PARCELS_API_URL}/date-range` &&
        candidate.params.get('fromDate') === '2026-12-01' &&
        candidate.params.get('toDate') === '2026-12-11',
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer report-jwt');
    request.flush([]);
  });

  it('downloads the backend Excel response as an authenticated Blob request', () => {
    let response: Blob | undefined;
    service
      .downloadParcelExcel('2026-12-01', '2026-12-11')
      .subscribe((blob) => {
        response = blob;
      });

    const request = http.expectOne(
      (candidate) =>
        candidate.url === PARCEL_EXCEL_REPORT_URL &&
        candidate.params.get('fromDate') === '2026-12-01' &&
        candidate.params.get('toDate') === '2026-12-11',
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.headers.get('Authorization')).toBe('Bearer report-jwt');
    const excel = new Blob(['xlsx-content'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    request.flush(excel);
    expect(response).toBe(excel);
  });
});
