import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AUTH_SESSION_STORAGE_KEY } from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import {
  CreateParcelRequest,
  PARCELS_API_URL,
  ParcelRecord,
  ParcelService,
} from './parcel.service';

describe('ParcelService', () => {
  let service: ParcelService;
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
    service = TestBed.inject(ParcelService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  });

  it('uses the seven parcel endpoints with typed request and response mapping', () => {
    let created: { id: string | null; parcelNumber: string } | undefined;
    service.createParcel(createRequest).subscribe((response) => {
      created = response;
    });
    const create = http.expectOne(PARCELS_API_URL);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(createRequest);
    expect(create.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    create.flush({ data: { id: 42, parcelNumber: 'PCL-2026-001' } });
    expect(created).toEqual({ id: '42', parcelNumber: 'PCL-2026-001' });

    let listed: ParcelRecord[] | undefined;
    service.getAllParcels().subscribe((response) => {
      listed = response;
    });
    const list = http.expectOne(PARCELS_API_URL);
    expect(list.request.method).toBe('GET');
    list.flush({ content: [apiParcel] });
    expect(listed).toEqual([parcel]);

    let detail: ParcelRecord | undefined;
    service.getParcelById('42').subscribe((response) => {
      detail = response;
    });
    const getById = http.expectOne(`${PARCELS_API_URL}/42`);
    expect(getById.request.method).toBe('GET');
    getById.flush(apiParcel);
    expect(detail).toEqual(parcel);

    let updated = false;
    service.updateParcel('42', createRequest).subscribe(() => {
      updated = true;
    });
    const update = http.expectOne(`${PARCELS_API_URL}/42`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(createRequest);
    update.flush(null, { status: 204, statusText: 'No Content' });
    expect(updated).toBe(true);

    let deleted = false;
    service.deleteParcel('42').subscribe(() => {
      deleted = true;
    });
    const remove = http.expectOne(`${PARCELS_API_URL}/42`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 204, statusText: 'No Content' });
    expect(deleted).toBe(true);

    let searched: ParcelRecord[] | undefined;
    service.searchParcels('Sample Client').subscribe((response) => {
      searched = response;
    });
    const search = http.expectOne(
      (request) =>
        request.url === `${PARCELS_API_URL}/search` &&
        request.params.get('clientName') === 'Sample Client',
    );
    expect(search.request.method).toBe('GET');
    search.flush([apiParcel]);
    expect(searched).toEqual([parcel]);

    let ranged: ParcelRecord[] | undefined;
    service.getParcelsByDateRange('2026-12-01', '2026-12-11').subscribe((response) => {
      ranged = response;
    });
    const dateRange = http.expectOne(
      (request) =>
        request.url === `${PARCELS_API_URL}/date-range` &&
        request.params.get('fromDate') === '2026-12-01' &&
        request.params.get('toDate') === '2026-12-11',
    );
    expect(dateRange.request.method).toBe('GET');
    dateRange.flush([apiParcel]);
    expect(ranged).toEqual([parcel]);
  });

  it('rejects malformed parcel payloads instead of returning success-shaped data', () => {
    let error: unknown;
    service.getAllParcels().subscribe({
      error: (caught: unknown) => {
        error = caught;
      },
    });
    http.expectOne(PARCELS_API_URL).flush([{ id: 42, parcelNumber: 'PCL-1' }]);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain(
      'does not match the expected parcel structure',
    );
  });
});

const createRequest: CreateParcelRequest = {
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
  courierZone: 'South Tamil Nadu',
  showLogo: true,
  selectedLogo: 'full' as const,
  parcelDate: '2026-12-11',
  products: [
    {
      productName: 'Zebrafish',
      sampleInvoice: 'Yes' as const,
      productQuantity: '2',
      productType: 'Liquid' as const,
      packagingType: 'Bottle' as const,
      numberOfPackages: 3,
      weight: '1.5',
    },
  ],
};

const apiParcel = {
  id: 42,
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
  courierZone: 'South Tamil Nadu',
  showLogo: true,
  selectedLogo: 'full' as const,
  parcelDate: '2026-12-11',
  products: [
    {
      productName: 'Zebrafish',
      sampleInvoice: 'Yes' as const,
      productQuantity: '2',
      productType: 'Liquid' as const,
      packagingType: 'Bottle' as const,
      numberOfPackages: 3,
      weight: '1.5',
    },
  ],
};

const parcel: ParcelRecord = { ...apiParcel, id: '42' };
