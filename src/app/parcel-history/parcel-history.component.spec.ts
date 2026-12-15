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
import {
  PARCELS_API_URL,
  ParcelRecord,
} from '../services/parcel.service';
import { ParcelHistoryComponent } from './parcel-history.component';

describe('ParcelHistoryComponent API integration', () => {
  let fixture: ComponentFixture<ParcelHistoryComponent>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let notifications: NotificationService;
  let auth: AuthService;

  beforeEach(async () => {
    sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(adminUser));
    await TestBed.configureTestingModule({
      imports: [ParcelHistoryComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
    auth = TestBed.inject(AuthService);
    fixture = TestBed.createComponent(ParcelHistoryComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    vi.restoreAllMocks();
  });

  it('loads live records and uses the search and date-range endpoints', () => {
    const initialRequest = http.expectOne(PARCELS_API_URL);
    expect(initialRequest.request.method).toBe('GET');
    expect(initialRequest.request.headers.get('Authorization')).toBe(
      'Bearer test-jwt',
    );
    initialRequest.flush([parcel]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Sample Recipient');
    expect(element.textContent).toContain('PCL-2026-001');
    expect(element.textContent).toContain('AROORA BIOTECH PRIVATE LIMITED');
    expect(element.textContent).toContain('9876543210');
    expect(element.textContent).toContain('Rasipuram');
    expect(element.textContent).toContain('Namakkal');
    expect(element.textContent).toContain('Zebrafish');
    expect(element.textContent).not.toContain('Quality');

    setField('search', 'Sample');
    element.querySelector<HTMLButtonElement>('.history-filter__apply')?.click();
    fixture.detectChanges();
    const searchRequest = http.expectOne(
      (request) =>
        request.url === `${PARCELS_API_URL}/search` &&
        request.params.get('clientName') === 'Sample',
    );
    expect(searchRequest.request.method).toBe('GET');
    searchRequest.flush([parcel]);
    fixture.detectChanges();

    setField('startDate', '2026-12-01');
    setField('endDate', '2026-12-11');
    element.querySelector<HTMLButtonElement>('.history-filter__apply')?.click();
    fixture.detectChanges();
    const dateRequest = http.expectOne(
      (request) =>
        request.url === `${PARCELS_API_URL}/date-range` &&
        request.params.get('fromDate') === '2026-12-01' &&
        request.params.get('toDate') === '2026-12-11',
    );
    dateRequest.flush([]);
    fixture.detectChanges();
    expect(element.textContent).toContain('No parcel records found.');

    element.querySelector<HTMLButtonElement>('.history-filter__clear')?.click();
    fixture.detectChanges();
    http.expectOne(PARCELS_API_URL).flush([]);
  });

  it('loads details, updates all parcel fields, and refreshes the list', () => {
    http.expectOne(PARCELS_API_URL).flush([parcel]);
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.history-record button')?.click();
    fixture.detectChanges();
    http.expectOne(`${PARCELS_API_URL}/42`).flush(parcel);
    fixture.detectChanges();
    expect(element.querySelector('.history-detail')?.textContent).toContain(
      'Attur Main Road',
    );
    expect(element.querySelector('.history-detail')?.textContent).toContain(
      'Sample Invoice: No',
    );
    expect(element.querySelector('.history-detail')?.textContent).toContain(
      'Professional Couriers',
    );

    element
      .querySelector<HTMLButtonElement>('.history-action--edit')
      ?.click();
    fixture.detectChanges();
    http.expectOne(`${PARCELS_API_URL}/42`).flush(parcel);
    fixture.detectChanges();
    expect(
      element.querySelector<HTMLInputElement>(
        '.history-edit [formControlName="productQuantity"]',
      )?.value,
    ).toBe('2 cans');
    expect(
      element.querySelector<HTMLInputElement>(
        '.history-edit [formControlName="numberOfPackages"]',
      )?.value,
    ).toBe('2');
    expect(
      element.querySelector<HTMLInputElement>(
        '.history-edit [formControlName="weight"]',
      )?.value,
    ).toBe('1.5');
    expect(
      element.querySelector<HTMLInputElement>(
        '.history-edit [formControlName="courierZone"]',
      )?.value,
    ).toBe('Rasipuram');
    setField('clientName', 'Updated Recipient');
    setField('mobileNumber', '9123456780');
    setField('companyAddress', 'Updated Sender Company');
    setField('companyMobileNumber', '9150009098');
    setField('parcelDate', '2026-12-12');
    setField('parcelCompanyName', 'Updated Courier');
    setField('courierZone', 'Central Tamil Nadu');
    setField('flatNoDoorNo', 'Suite 7');
    setField('pinCode', '600001');
    setField('addressLine1', 'Updated Address');
    setField('addressLine2', 'Science Park');
    setField('city', 'Chennai');
    setField('district', 'Chennai');
    setField('state', 'Tamil Nadu');
    setField('productName', 'Updated Sample');
    setField('sampleInvoice', 'Yes');
    setField('productQuantity', '3 units');
    setField('numberOfPackages', '4');
    setField('weight', '2.0');
    element
      .querySelector<HTMLButtonElement>('.history-edit .print-button')
      ?.click();
    fixture.detectChanges();

    const updateRequest = http.expectOne(`${PARCELS_API_URL}/42`);
    expect(updateRequest.request.method).toBe('PUT');
    expect(updateRequest.request.headers.get('Authorization')).toBe(
      'Bearer test-jwt',
    );
    expect(
      element.querySelector<HTMLButtonElement>('.history-edit .print-button')
        ?.disabled,
    ).toBe(true);
    element.querySelector<HTMLButtonElement>('.history-edit .print-button')?.click();
    http.expectNone(`${PARCELS_API_URL}/42`);
    expect(updateRequest.request.body).toEqual({
      companyAddress: 'Updated Sender Company',
      companyMobileNumber: '9150009098',
      clientName: 'Updated Recipient',
      mobileNumber: '9123456780',
      flatNoDoorNo: 'Suite 7',
      pinCode: '600001',
      addressLine1: 'Updated Address',
      addressLine2: 'Science Park',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      parcelCompanyName: 'Updated Courier',
      courierZone: 'Central Tamil Nadu',
      showLogo: true,
      selectedLogo: 'full',
      parcelDate: '2026-12-12',
      products: [
        {
          productName: 'Updated Sample',
          sampleInvoice: 'Yes',
          productQuantity: '3 units',
          productType: 'Liquid',
          packagingType: 'Can',
          numberOfPackages: 4,
          weight: '2.0',
        },
      ],
    });
    updateRequest.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    const refresh = http.expectOne(PARCELS_API_URL);
    refresh.flush([{ ...parcel, clientName: 'Updated Recipient' }]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Updated Recipient');
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      title: 'Parcel Updated',
    });
  });

  it('displays backend validation errors for update fields', () => {
    http.expectOne(PARCELS_API_URL).flush([parcel]);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.history-action--edit')?.click();
    fixture.detectChanges();
    http.expectOne(`${PARCELS_API_URL}/42`).flush(parcel);
    fixture.detectChanges();

    element
      .querySelector<HTMLButtonElement>('.history-edit .print-button')
      ?.click();
    fixture.detectChanges();

    const updateRequest = http.expectOne(`${PARCELS_API_URL}/42`);
    updateRequest.flush(
      {
        errors: [
          {
            field: 'products[0].productQuantity',
            defaultMessage: 'Product quantity is required by the server.',
          },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(notifications.notifications().at(-1)?.message).toContain(
      'Product quantity is required by the server.',
    );
    expect(
      element.querySelector('.history-edit .form-field__error')?.textContent,
    ).toContain('Product quantity is required by the server.');
  });

  it('does not submit an update with missing required courier or product data', () => {
    http.expectOne(PARCELS_API_URL).flush([parcel]);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.history-action--edit')?.click();
    fixture.detectChanges();
    http.expectOne(`${PARCELS_API_URL}/42`).flush(parcel);
    fixture.detectChanges();

    setField('courierZone', '');
    element
      .querySelector<HTMLButtonElement>('.history-edit .print-button')
      ?.click();
    fixture.detectChanges();
    http.expectNone(`${PARCELS_API_URL}/42`);

    setField('courierZone', 'Rasipuram');
    setField('productQuantity', '');
    element
      .querySelector<HTMLButtonElement>('.history-edit .print-button')
      ?.click();
    fixture.detectChanges();
    http.expectNone(`${PARCELS_API_URL}/42`);
  });

  it('confirms admin deletion, refreshes the list, and hides delete for employees', async () => {
    http.expectOne(PARCELS_API_URL).flush([parcel]);
    fixture.detectChanges();
    expect(
      element.querySelector<HTMLButtonElement>('.history-action--delete'),
    ).not.toBeNull();

    auth.currentUser.set({ ...adminUser, role: 'EMPLOYEE' });
    fixture.detectChanges();
    expect(
      element.querySelector<HTMLButtonElement>('.history-action--delete'),
    ).toBeNull();
    auth.currentUser.set(adminUser);
    fixture.detectChanges();

    element
      .querySelector<HTMLButtonElement>('.history-action--delete')
      ?.click();
    expect(notifications.confirmation()?.message).toContain(
      'Are you sure you want to delete parcel PCL-2026-001?',
    );
    notifications.resolveConfirmation(true);
    await Promise.resolve();
    fixture.detectChanges();

    const deleteRequest = http.expectOne(`${PARCELS_API_URL}/42`);
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    http.expectOne(PARCELS_API_URL).flush([]);
    fixture.detectChanges();
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      title: 'Parcel Deleted',
    });
  });

  it('prints the dynamic recipient without an attention label', async () => {
    http.expectOne(PARCELS_API_URL).flush([parcel]);
    fixture.detectChanges();

    const originalDecode = Object.getOwnPropertyDescriptor(
      HTMLImageElement.prototype,
      'decode',
    );
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: () => Promise.resolve(),
    });
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    element
      .querySelector<HTMLButtonElement>('.history-action--print')
      ?.click();
    fixture.detectChanges();

    const receiver = element.querySelector('.print-label__receiver');
    expect(receiver?.querySelector('h2')?.textContent?.trim()).toBe('TO');
    expect(receiver?.textContent).toContain('Sample Recipient');
    expect(receiver?.textContent).not.toContain('ATTN:');
    const sender = element.querySelector('.print-label__sender');
    expect(
      sender?.querySelector('.print-label__sender-title')?.textContent?.trim(),
    ).toBe('FROM');
    expect(sender?.querySelector('.print-label__logo')).not.toBeNull();
    expect(
      sender?.querySelector('.shipping-label__company-name')?.textContent?.trim(),
    ).toBe('AROORA BIOTECH PRIVATE LIMITED');
    expect(sender?.querySelector('.shipping-label__sender-address')?.textContent)
      .not.toContain('AROORA BIOTECH PRIVATE LIMITED');
    expect(sender?.textContent).toContain('8925444005');
    expect(sender?.textContent).not.toContain('No 61/2A, Attur Main Road');
    const printLabel = element.querySelector('.print-label--shipping');
    expect(printLabel?.querySelector('.shipping-label__parcel-number')).toBeNull();
    expect(printLabel?.textContent).not.toContain(parcel.parcelNumber);
    expect(printLabel?.textContent).toContain('COURIER DETAILS');
    expect(printLabel?.textContent).toContain('Courier Company');
    expect(printLabel?.textContent).toContain('Professional Couriers');
    expect(printLabel?.textContent).toContain('Courier Zone');
    expect(printLabel?.textContent).toContain('Rasipuram');
    expect(printLabel?.textContent).toContain('PRODUCT DETAILS');
    expect(printLabel?.textContent).toContain('Zebrafish');
    expect(printLabel?.textContent).toContain('Can');
    expect(printLabel?.textContent).toContain('2 cans');
    expect(printLabel?.textContent).toContain('Number of Packages');
    expect(printLabel?.textContent).not.toContain('Quality');
    expect(printLabel?.textContent).toContain('Weight');
    expect(printLabel?.textContent).toContain('1.5');
    expect(printLabel?.textContent).not.toContain('Sample Invoice');
    expect(printLabel?.querySelectorAll('.shipping-label__product')).toHaveLength(1);
    expect(printLabel?.textContent).not.toContain('AKR');
    expect(printLabel?.textContent).not.toContain('Probiotic – 2 can');
    expect(element.querySelector('.label-options')).toBeNull();
    expect(
      Array.from(
        printLabel?.querySelectorAll('.shipping-label__product-table th') ?? [],
      ).map((heading) => heading.textContent?.trim()),
    ).toEqual([
      'Product Name',
      'Packaging Type',
      'Quantity',
      'Number of Packages',
      'Weight',
    ]);
    const labelSections = Array.from(
      element.querySelectorAll(
        '.shipping-label__addresses > *, .shipping-label__courier, .shipping-label__products',
      ),
    ).map((section) => section.className);
    expect(labelSections).toEqual([
      'print-label__receiver',
      'print-label__sender',
      'shipping-label__courier',
      'shipping-label__products',
    ]);
    try {
      await vi.waitFor(() => expect(print).toHaveBeenCalledOnce());
    } finally {
      if (originalDecode) {
        Object.defineProperty(
          HTMLImageElement.prototype,
          'decode',
          originalDecode,
        );
      } else {
        Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
      }
    }
  });

  it('uses the saved parcel logo preferences when printing history records', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    http.expectOne(PARCELS_API_URL).flush([
      { ...parcel, showLogo: false, selectedLogo: 'symbol' },
    ]);
    fixture.detectChanges();

    expect(element.querySelector('.label-options')).toBeNull();
    element.querySelector<HTMLButtonElement>('.history-action--print')?.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(print).toHaveBeenCalledOnce());

    const label = element.querySelector('.print-label--shipping');
    expect(label?.classList.contains('print-label--no-logo')).toBe(true);
    expect(label?.querySelector('.print-label__logo-frame')).toBeNull();
  });

  function setField(name: string, value: string): void {
    const field = element.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      `[formControlName="${name}"]`,
    );
    if (!field) {
      throw new Error(`Missing parcel form field: ${name}`);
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

const adminUser = {
  token: 'test-jwt',
  tokenType: 'Bearer' as const,
  userId: 1,
  name: 'Test Admin',
  email: 'admin@test.com',
  role: 'ADMIN' as const,
  message: 'Login successful',
};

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
  courierZone: 'Rasipuram',
  showLogo: true,
  selectedLogo: 'full',
  parcelDate: '2026-12-11',
  products: [
    {
      productName: 'Zebrafish',
      sampleInvoice: 'No',
      productQuantity: '2 cans',
      productType: 'Liquid',
      packagingType: 'Can',
      numberOfPackages: 2,
      weight: '1.5',
    },
  ],
};
