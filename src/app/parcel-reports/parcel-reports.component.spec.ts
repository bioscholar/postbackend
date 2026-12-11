import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  API_BASE_URL,
  AUTH_SESSION_STORAGE_KEY,
} from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import { NotificationService } from '../notifications/notification.service';
import { PARCELS_API_URL, ParcelRecord } from '../services/parcel.service';
import { ParcelReportsComponent } from './parcel-reports.component';

describe('ParcelReportsComponent API integration', () => {
  let fixture: ComponentFixture<ParcelReportsComponent>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let notifications: NotificationService;
  let createObjectUrlDescriptor: PropertyDescriptor | undefined;
  let revokeObjectUrlDescriptor: PropertyDescriptor | undefined;

  beforeEach(async () => {
    createObjectUrlDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      'createObjectURL',
    );
    revokeObjectUrlDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      'revokeObjectURL',
    );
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
    await TestBed.configureTestingModule({
      imports: [ParcelReportsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
    fixture = TestBed.createComponent(ParcelReportsComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    restoreUrlMethod('createObjectURL', createObjectUrlDescriptor);
    restoreUrlMethod('revokeObjectURL', revokeObjectUrlDescriptor);
    vi.restoreAllMocks();
  });

  it('keeps the initial prompt and validates invalid date ranges without making a request', () => {
    expect(element.querySelector('h1')?.textContent).toContain('Parcel Reports');
    expect(element.textContent).toContain('Select a date range');

    element.querySelector<HTMLButtonElement>('.report-button--primary')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Please select From Date.');
    expect(element.textContent).toContain('Please select To Date.');
    http.expectNone(`${PARCELS_API_URL}/date-range`);

    setField('fromDate', '2026-12-10');
    setField('toDate', '2026-12-09');
    element.querySelector<HTMLButtonElement>('.report-button--primary')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain(
      'From Date cannot be later than To Date.',
    );
    http.expectNone(`${PARCELS_API_URL}/date-range`);
  });

  it('loads records from the selected date range and renders product-specific rows', () => {
    setField('fromDate', '2026-12-01');
    setField('toDate', '2026-12-11');
    element.querySelector<HTMLButtonElement>('.report-button--primary')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Generating report');

    const request = http.expectOne(
      (candidate) =>
        candidate.url === `${PARCELS_API_URL}/date-range` &&
        candidate.params.get('fromDate') === '2026-12-01' &&
        candidate.params.get('toDate') === '2026-12-11',
    );
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    request.flush([parcel]);
    fixture.detectChanges();

    const rows = element.querySelectorAll('.report-table tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('PCL-2026-001');
    expect(rows[0].textContent).toContain('Zebrafish');
    expect(rows[0].textContent).toContain('Yes');
    expect(rows[1].textContent).toContain('Algal Sample');
    expect(element.querySelector('.report-result-count')?.textContent).toContain(
      '1 parcels',
    );
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      title: 'Report Generated',
    });
  });

  it('shows the empty state after an empty API response and resets filters', () => {
    setField('fromDate', '2026-12-01');
    setField('toDate', '2026-12-11');
    element.querySelector<HTMLButtonElement>('.report-button--primary')?.click();
    fixture.detectChanges();
    http
      .expectOne(`${PARCELS_API_URL}/date-range?fromDate=2026-12-01&toDate=2026-12-11`)
      .flush([]);
    fixture.detectChanges();
    expect(element.textContent).toContain(
      'No parcel records found for the selected date range.',
    );
    expect(element.querySelector<HTMLButtonElement>('.report-button--secondary')?.disabled)
      .toBe(false);

    element.querySelector<HTMLButtonElement>('.report-button--reset')?.click();
    fixture.detectChanges();
    expect(
      element.querySelector<HTMLInputElement>('[formControlName="fromDate"]')
        ?.value,
    ).toBe('');
    expect(element.textContent).toContain('Select a date range');
    expect(element.querySelector<HTMLButtonElement>('.report-button--secondary')?.disabled)
      .toBe(true);
    expect(element.querySelector('.report-result-count')).toBeNull();
  });

  it('downloads the Excel Blob using the required filename and displays success', () => {
    const createObjectUrl = vi.fn(() => 'blob:parcel-report');
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectUrl,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectUrl,
    });
    let downloadName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadName = this.download;
    });

    setField('fromDate', '2026-12-01');
    setField('toDate', '2026-12-11');
    element.querySelector<HTMLButtonElement>('.report-button--primary')?.click();
    fixture.detectChanges();
    http
      .expectOne(`${PARCELS_API_URL}/date-range?fromDate=2026-12-01&toDate=2026-12-11`)
      .flush([parcel]);
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.report-button--secondary')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Downloading…');
    const excelRequest = http.expectOne(
      (request) =>
        request.url === `${API_BASE_URL}/reports/parcels/excel` &&
        request.params.get('fromDate') === '2026-12-01' &&
        request.params.get('toDate') === '2026-12-11',
    );
    expect(excelRequest.request.responseType).toBe('blob');
    expect(excelRequest.request.headers.get('Authorization')).toBe(
      'Bearer test-jwt',
    );
    excelRequest.flush(new Blob(['xlsx-content']));
    fixture.detectChanges();

    expect(downloadName).toBe('Parcel_Report_2026-12-01_to_2026-12-11.xlsx');
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:parcel-report');
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      message: 'Excel downloaded successfully.',
    });
    expect(element.querySelector<HTMLButtonElement>('.report-button--secondary')?.disabled)
      .toBe(false);
  });

  function setField(name: string, value: string): void {
    const field = element.querySelector<HTMLInputElement>(
      `[formControlName="${name}"]`,
    );
    if (!field) {
      throw new Error(`Missing report date field: ${name}`);
    }

    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function restoreUrlMethod(
    property: 'createObjectURL' | 'revokeObjectURL',
    descriptor: PropertyDescriptor | undefined,
  ): void {
    if (descriptor) {
      Object.defineProperty(URL, property, descriptor);
    } else {
      Reflect.deleteProperty(URL, property);
    }
  }
});

const parcel: ParcelRecord = {
  id: '42',
  parcelNumber: 'PCL-2026-001',
  companyAddress: 'AROORA BIOTECH PRIVATE LIMITED',
  companyMobileNumber: '8925444005',
  clientName: 'Sample Recipient',
  mobileNumber: '9876543210',
  flatNoDoorNo: '12A',
  pinCode: '637406',
  addressLine1: 'Attur Main Road',
  addressLine2: '',
  city: 'Rasipuram',
  district: 'Namakkal',
  state: 'Tamil Nadu',
  parcelCompanyName: 'Professional Couriers',
  parcelDate: '2026-12-11',
  products: [
    { productName: 'Zebrafish', quality: 'A', sampleInvoice: 'Yes' },
    { productName: 'Algal Sample', quality: 'B', sampleInvoice: 'No' },
  ],
};
