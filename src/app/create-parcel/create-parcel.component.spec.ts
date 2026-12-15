import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL, AUTH_SESSION_STORAGE_KEY } from '../auth/auth.service';
import { authInterceptor } from '../auth/auth.interceptor';
import { NotificationService } from '../notifications/notification.service';
import { PARCELS_API_URL } from '../services/parcel.service';
import { CreateParcelComponent } from './create-parcel.component';

describe('CreateParcelComponent API integration', () => {
  let fixture: ComponentFixture<CreateParcelComponent>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let notifications: NotificationService;

  beforeEach(async () => {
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
      imports: [CreateParcelComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
    fixture = TestBed.createComponent(CreateParcelComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  });

  it('shows the default logo Yes/No selector under Sender Address before saving', () => {
    const optionsSection = element.querySelector(
      '.form-section--label-options',
    );
    const visibility = optionsSection?.querySelector<HTMLSelectElement>(
      '[formControlName="showLogo"]',
    );
    const logo = optionsSection?.querySelector<HTMLSelectElement>(
      '[formControlName="selectedLogo"]',
    );

    expect(optionsSection?.textContent).toContain('Label Print Options');
    expect(visibility?.value).toBe('yes');
    expect(logo?.value).toBe('full');
    expect(logo?.disabled).toBe(false);

    if (!visibility || !logo) {
      throw new Error('Logo selection fields were not rendered.');
    }
    visibility.value = 'no';
    visibility.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(logo.disabled).toBe(true);

    visibility.value = 'yes';
    visibility.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(logo.disabled).toBe(false);
    expect(logo.options.length).toBe(3);
  });

  it('looks up receiver PIN codes and fills only receiver postal fields', () => {
    expect(element.querySelector('[formControlName="senderPinCode"]')).toBeNull();
    expect(element.querySelector('[formControlName="senderPostOffice"]')).toBeNull();
    expect(element.querySelector('[formControlName="senderDistrict"]')).toBeNull();
    expect(element.querySelector('[formControlName="senderState"]')).toBeNull();
    const senderAddress = element.querySelector<HTMLTextAreaElement>(
      '[formControlName="senderAddress"]',
    )?.value;

    setField('addressLine1', 'Manually entered street');
    setField('flatNoDoorNo', 'Suite 8');
    setField('pinCode', '600020', 0, false);
    const receiverRequest = http.expectOne(
      `${API_BASE_URL}/address/pincode/600020`,
    );
    receiverRequest.flush([
      { postOfficeName: 'Adyar', district: 'Chennai', state: 'Tamil Nadu' },
    ]);
    fixture.detectChanges();
    element
      .querySelector<HTMLButtonElement>(
        '#receiver-pincode-suggestions button',
      )
      ?.click();
    fixture.detectChanges();

    expect(
      element.querySelector<HTMLInputElement>('[formControlName="city"]')
        ?.value,
    ).toBe('Adyar');
    expect(
      element.querySelector<HTMLInputElement>('[formControlName="district"]')
        ?.value,
    ).toBe('Chennai');
    expect(
      element.querySelector<HTMLInputElement>('[formControlName="state"]')
        ?.value,
    ).toBe('Tamil Nadu');
    expect(
      element.querySelector<HTMLInputElement>(
        '[formControlName="addressLine1"]',
      )?.value,
    ).toBe('Manually entered street');
    expect(
      element.querySelector<HTMLTextAreaElement>(
        '[formControlName="senderAddress"]',
      )?.value,
    ).toBe(senderAddress);
    expect(
      element.querySelector<HTMLInputElement>(
        '[formControlName="flatNoDoorNo"]',
      )?.value,
    ).toBe('Suite 8');

    setField('pinCode', '999999', 0, false);
    http
      .expectOne(`${API_BASE_URL}/address/pincode/999999`)
      .flush([]);
    fixture.detectChanges();
    expect(element.textContent).toContain(
      'No post offices found for this PIN code.',
    );
    expect(
      element.querySelector<HTMLInputElement>('[formControlName="city"]')
        ?.value,
    ).toBe('');
    expect(
      element.querySelector<HTMLInputElement>('[formControlName="district"]')
        ?.value,
    ).toBe('');
    expect(
      element.querySelector<HTMLInputElement>('[formControlName="state"]')
        ?.value,
    ).toBe('');
    expect(
      element.querySelector<HTMLInputElement>(
        '[formControlName="addressLine1"]',
      )?.value,
    ).toBe('Manually entered street');
  });

  it('debounces receiver locality search and supports keyboard selection', async () => {
      setField('clientName', 'Unchanged Client');
      setField('mobileNumber', '9876543211');
      setField('flatNoDoorNo', 'Suite 8');
      setField('addressLine1', 'Manually entered street');
      setField('addressLine2', 'Keep this landmark');

      const search = element.querySelector<HTMLInputElement>(
        '[role="combobox"]',
      );
      if (!search) {
        throw new Error('Missing receiver address search input.');
      }

      search.value = 'Rasipuram';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      http.expectNone(
        (request) => request.url === `${API_BASE_URL}/address/search`,
      );

      await new Promise((resolve) => setTimeout(resolve, 650));
      fixture.detectChanges();
      const request = http.expectOne(
        `${API_BASE_URL}/address/search?query=Rasipuram`,
      );
      expect(request.request.method).toBe('GET');
      request.flush([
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
      fixture.detectChanges();

      const suggestions = element.querySelectorAll<HTMLButtonElement>(
        '#receiver-address-suggestions button',
      );
      expect(suggestions).toHaveLength(2);
      expect(suggestions[0].querySelector('mark')?.textContent).toBe('Rasipuram');
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      fixture.detectChanges();

      expect(
        element.querySelector<HTMLInputElement>('[formControlName="pinCode"]')
          ?.value,
      ).toBe('637401');
      expect(
        element.querySelector<HTMLInputElement>('[formControlName="city"]')
          ?.value,
      ).toBe('Rasipuram East');
      expect(
        element.querySelector<HTMLInputElement>('[formControlName="district"]')
          ?.value,
      ).toBe('Namakkal');
      expect(
        element.querySelector<HTMLInputElement>('[formControlName="state"]')
          ?.value,
      ).toBe('Tamil Nadu');
      expect(
        element.querySelector<HTMLInputElement>('[formControlName="clientName"]')
          ?.value,
      ).toBe('Unchanged Client');
      expect(
        element.querySelector<HTMLInputElement>(
          '[formControlName="flatNoDoorNo"]',
        )?.value,
      ).toBe('Suite 8');
      expect(
        element.querySelector<HTMLInputElement>(
          '[formControlName="addressLine1"]',
        )?.value,
      ).toBe('Manually entered street');
      expect(
        element.querySelector<HTMLInputElement>(
          '[formControlName="addressLine2"]',
        )?.value,
      ).toBe('Keep this landmark');
      expect(element.textContent).toContain('Post office selected.');
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      expect(element.querySelector('#receiver-address-suggestions')).toBeNull();
      expect(element.querySelector('.address-search__selected')).toBeNull();
  });

  it('shows a clear message for rate-limited address searches', async () => {
    const search = element.querySelector<HTMLInputElement>(
      '[role="combobox"]',
    );
    if (!search) {
      throw new Error('Missing receiver address search input.');
    }

    search.value = 'Rasipuram';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 650));
    fixture.detectChanges();

    http
      .expectOne(`${API_BASE_URL}/address/search?query=Rasipuram`)
      .flush(
        { message: 'Too many requests' },
        { status: 429, statusText: 'Too Many Requests' },
      );
    fixture.detectChanges();

    expect(element.textContent).toContain(
      'Too many search requests. Please wait a moment and try again.',
    );
  });

  it('shows specific messages for address search HTTP and network failures', async () => {
    const search = element.querySelector<HTMLInputElement>(
      '[role="combobox"]',
    );
    if (!search) {
      throw new Error('Missing receiver address search input.');
    }

    const cases = [
      { query: 'bad', status: 400, message: 'Enter a valid location or PIN code to search.' },
      { query: 'login', status: 401, message: 'Your session is not authorized to search addresses. Please sign in again.' },
      { query: 'denied', status: 403, message: 'Your session is not authorized to search addresses. Please sign in again.' },
      { query: 'server', status: 500, message: 'Address search is temporarily unavailable. Please try again.' },
      { query: 'offline', status: 0, message: 'Address search failed. Please check your connection and try again.' },
    ];

    for (const testCase of cases) {
      search.value = testCase.query;
      search.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 650));
      fixture.detectChanges();
      http
        .expectOne(`${API_BASE_URL}/address/search?query=${testCase.query}`)
        .flush(
          { message: 'Search failed' },
          { status: testCase.status, statusText: 'Search failed' },
        );
      fixture.detectChanges();
      expect(element.textContent).toContain(testCase.message);
    }
  });

  it('shows a no-results message and clears suggestions when the search is empty', async () => {
    const search = element.querySelector<HTMLInputElement>(
      '[role="combobox"]',
    );
    if (!search) {
      throw new Error('Missing receiver address search input.');
    }

    search.value = 'missing';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 650));
    fixture.detectChanges();
    http
      .expectOne(`${API_BASE_URL}/address/search?query=missing`)
      .flush([]);
    fixture.detectChanges();
    expect(element.textContent).toContain('No matching Post Office found.');

    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelector('#receiver-address-suggestions')).toBeNull();
    expect(element.textContent).not.toContain('No matching Post Office found.');
  });

  it('saves selected receiver post office details and prints them in the TO address', () => {
    fillRequiredFields();
    setField('pinCode', '636301', 0, false);
    http
      .expectOne(`${API_BASE_URL}/address/pincode/636301`)
      .flush([
        {
          postOfficeName: 'Dharmapuri',
          district: 'Dharmapuri',
          state: 'Tamil Nadu',
        },
      ]);
    fixture.detectChanges();
    element
      .querySelector<HTMLButtonElement>(
        '#receiver-pincode-suggestions button',
      )
      ?.click();
    fixture.detectChanges();

    element
      .querySelector<HTMLButtonElement>('.form-actions--save button[type="submit"]')
      ?.click();
    fixture.detectChanges();

    const request = http.expectOne(PARCELS_API_URL);
    expect(request.request.body).toMatchObject({
      pinCode: '636301',
      city: 'Dharmapuri',
      district: 'Dharmapuri',
      state: 'Tamil Nadu',
    });
    request.flush({ id: 44, parcelNumber: 'PCL-2026-044' });
    fixture.detectChanges();

    const receiver = element.querySelector('.print-label__receiver');
    expect(receiver?.textContent).toContain('Dharmapuri');
    expect(receiver?.textContent).toContain('636301');
    expect(receiver?.textContent).toContain('Attur Main Road');
  });

  it('posts the flattened parcel DTO with multiple products and reports the generated number', () => {
    setField('clientName', 'Test Client');
    setField('mobileNumber', '9876543211');
    setField('flatNoDoorNo', '12A');
    setField('pinCode', '637406');
    setField('addressLine1', 'Attur Main Road');
    setField('addressLine2', '');
    setField('city', 'Rasipuram');
    setField('district', 'Namakkal');
    setField('state', 'Tamil Nadu');
    setField('selectedLogo', 'wordmark');
    setField('productName', 'Zebrafish');
    setField('sampleInvoice', 'Yes');
    setField('productQuantity', '2 cans');
    setField('productType', 'Liquid');
    setField('packagingType', 'Bottle');
    setField('packageCount', '3');
    setField('weight', '1.5');
    element.querySelector<HTMLButtonElement>('.form-actions--add button')?.click();
    fixture.detectChanges();
    setField('productName', 'Algal Sample', 1);
    setField('sampleInvoice', 'No', 1);
    setField('productQuantity', '5 g', 1);
    setField('productType', 'Powder', 1);
    setField('packagingType', 'Pouch', 1);
    setField('packageCount', '2', 1);
    setField('parcelCompanyName', 'Professional Couriers');
    setField('courierZone', 'South Tamil Nadu');

    expect(element.querySelector('.product-summary')?.textContent).toContain(
      'Bottle',
    );
    expect(element.querySelector('.product-summary')?.textContent).toContain(
      'Pouch',
    );
    expect(element.querySelector('.product-summary')?.textContent).toContain(
      'Powder',
    );
    expect(element.querySelector('.product-summary')?.textContent).toContain(
      '3',
    );
    expect(element.querySelector('.product-summary')?.textContent).toContain(
      '5 g',
    );

    element
      .querySelector<HTMLButtonElement>('.form-actions--save button[type="submit"]')
      ?.click();
    fixture.detectChanges();

    const request = http.expectOne(PARCELS_API_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    expect(request.request.body).toEqual({
      companyAddress: expect.stringContaining('AROORA BIOTECH PRIVATE LIMITED'),
      companyMobileNumber: '8925444005',
      clientName: 'Test Client',
      mobileNumber: '9876543211',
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
      selectedLogo: 'wordmark',
      parcelDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      products: [
        {
          productName: 'Zebrafish',
          sampleInvoice: 'Yes',
          productQuantity: '2 cans',
          productType: 'Liquid',
          packagingType: 'Bottle',
          numberOfPackages: 3,
          weight: '1.5',
        },
        {
          productName: 'Algal Sample',
          sampleInvoice: 'No',
          productQuantity: '5 g',
          productType: 'Powder',
          packagingType: 'Pouch',
          numberOfPackages: 2,
        },
      ],
    });
    expect(Object.keys(request.request.body).sort()).toEqual(
      [
        'companyAddress',
        'companyMobileNumber',
        'clientName',
        'mobileNumber',
        'flatNoDoorNo',
        'pinCode',
        'addressLine1',
        'addressLine2',
        'city',
        'district',
        'state',
        'parcelCompanyName',
        'courierZone',
        'showLogo',
        'selectedLogo',
        'parcelDate',
        'products',
      ].sort(),
    );
    expect(request.request.body.products[0]).not.toHaveProperty('remarks');
    expect(
      element.querySelector<HTMLButtonElement>(
        '.form-actions--save button[type="submit"]',
      )?.disabled,
    ).toBe(true);

    request.flush({ id: 42, parcelNumber: 'PCL-2026-042' });
    fixture.detectChanges();

    expect(element.textContent).toContain('PCL-2026-042');
    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'success',
      title: 'Parcel Created',
      message: expect.stringContaining('PCL-2026-042'),
    });
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'AROORA BIOTECH PRIVATE LIMITED',
    );
    expect(
      element.querySelector('.print-label--shipping .print-label__receiver')
        ?.textContent,
    ).not.toContain('ATTN:');
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'Zebrafish',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'Bottle',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'Pouch',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'Number of Packages',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'Courier Company',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'Courier Zone',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'South Tamil Nadu',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      'Algal Sample',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      '2 cans',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).toContain(
      '5 g',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).not.toContain(
      'AKR',
    );
    expect(element.querySelector('.print-label--shipping')?.textContent).not.toContain(
      'Probiotic',
    );
    expect(element.querySelector('.print-label--shipping .print-label__logo')).not.toBeNull();
    expect(
      element
        .querySelector('.print-label--shipping .print-label__logo')
        ?.getAttribute('src'),
    ).toBe('/aroora-logo.webp');
    const printedLabel = element.querySelector('.print-label--shipping');
    expect(printedLabel?.querySelector('.shipping-label__parcel-number')).toBeNull();
    expect(printedLabel?.textContent).not.toContain('PCL-2026-042');
    const printedProducts = Array.from(
      printedLabel?.querySelectorAll('.shipping-label__product') ?? [],
    );
    expect(
      Array.from(
        printedLabel?.querySelectorAll('.shipping-label__product-table th') ?? [],
      ).map((heading) => heading.textContent?.trim()),
    ).toEqual([
      'Product Name',
      'Packaging Type',
      'Quantity',
      'Number of Packages',
      'Weight',
    ]);
    expect(printedLabel?.textContent).not.toContain('Quality');
    expect(printedProducts).toHaveLength(2);
    expect(printedProducts[0].textContent).toContain('Zebrafish');
    expect(printedProducts[1].textContent).toContain('Algal Sample');
    expect(printedLabel?.textContent).not.toContain('Sample Invoice');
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
    expect(element.textContent).toContain('Chromo · 100 × 150 mm');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    element.querySelector<HTMLButtonElement>('.print-button--label')?.click();
    expect(print).toHaveBeenCalledOnce();
    expect(
      element.querySelector<HTMLButtonElement>(
        '.form-actions--save button[type="submit"]',
      )?.disabled,
    ).toBe(true);
  });

  it('does not send invalid form data and surfaces backend validation messages', () => {
    element
      .querySelector<HTMLButtonElement>('.form-actions--save button[type="submit"]')
      ?.click();
    fixture.detectChanges();
    http.expectNone(PARCELS_API_URL);
    expect(notifications.notifications().at(-1)?.message).toBe(
      'Enter the client name.',
    );

    fillRequiredFields();
    setField('packageCount', '1.5');
    element
      .querySelector<HTMLButtonElement>('.form-actions--save button[type="submit"]')
      ?.click();
    fixture.detectChanges();
    http.expectNone(PARCELS_API_URL);
    expect(element.textContent).toContain(
      'Package count must be a positive whole number.',
    );

    setField('packageCount', '1');
    element
      .querySelector<HTMLButtonElement>('.form-actions--save button[type="submit"]')
      ?.click();
    fixture.detectChanges();
    const request = http.expectOne(PARCELS_API_URL);
    request.flush(
      { message: 'Client name is required' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(notifications.notifications().at(-1)).toMatchObject({
      type: 'error',
      message: 'Client name is required',
    });
    expect(
      element.querySelector<HTMLButtonElement>(
        '.form-actions--save button[type="submit"]',
      )?.disabled,
    ).toBe(false);
  });

  it('adds and removes products while keeping the summary in sync', () => {
    setField('productName', 'First Sample');
    element.querySelector<HTMLButtonElement>('.form-actions--add button')?.click();
    fixture.detectChanges();
    setField('productName', 'Second Sample', 1);
    setField('packagingType', 'Can', 1);

    expect(element.querySelectorAll('.product-entry')).toHaveLength(2);
    expect(element.querySelector('.product-summary')?.textContent).toContain(
      'Second Sample',
    );
    expect(element.querySelector('.product-summary')?.textContent).toContain(
      'Can',
    );

    element
      .querySelectorAll<HTMLButtonElement>('.product-entry__remove')[1]
      ?.click();
    fixture.detectChanges();

    expect(element.querySelectorAll('.product-entry')).toHaveLength(1);
    expect(element.querySelector('.product-summary')?.textContent).not.toContain(
      'Second Sample',
    );
    expect(element.querySelector('.product-summary__heading')?.textContent).toContain(
      '1 product',
    );
  });

  it('creates a parcel with an empty optional flat or door number', () => {
    fillRequiredFields();
    setField('flatNoDoorNo', '');
    fixture.detectChanges();

    const flatNoDoorNo = element.querySelector<HTMLInputElement>(
      '[formControlName="flatNoDoorNo"]',
    );
    expect(flatNoDoorNo?.required).toBe(false);
    expect(element.textContent).not.toContain('Enter the flat or door number.');

    element
      .querySelector<HTMLButtonElement>('.form-actions--save button[type="submit"]')
      ?.click();
    fixture.detectChanges();

    const request = http.expectOne(PARCELS_API_URL);
    expect(request.request.body.flatNoDoorNo).toBe('');
    request.flush({ id: 43, parcelNumber: 'PCL-2026-043' });
    fixture.detectChanges();

    const receiver = element.querySelector('.print-label__receiver');
    expect(receiver?.textContent).toContain('Attur Main Road');
    expect(receiver?.textContent).not.toContain('null');
    expect(receiver?.textContent).not.toContain('undefined');
    expect(receiver?.querySelectorAll('.print-address__line')).toHaveLength(2);
  });

  it('uses a manual courier zone and resets it when the courier changes', () => {
    setField('parcelCompanyName', 'Courier North');
    setField('courierZone', 'Zone Alpha');

    expect(element.querySelector('.parcel-summary')?.textContent).toContain(
      'Courier North',
    );
    expect(element.querySelector('.parcel-summary')?.textContent).toContain(
      'Zone Alpha',
    );
    expect(
      element.querySelectorAll('#courier-zone-options option'),
    ).toHaveLength(0);
    expect(element.textContent).toContain(
      'No zones are configured for this courier. Enter the zone manually.',
    );

    setField('parcelCompanyName', 'Courier South');
    expect(
      element.querySelector<HTMLInputElement>('[formControlName="courierZone"]')
        ?.value,
    ).toBe('');
    expect(element.querySelector('.parcel-summary')?.textContent).not.toContain(
      'Zone Alpha',
    );
  });

  function fillRequiredFields(): void {
    setField('clientName', 'Test Client');
    setField('mobileNumber', '9876543211');
    setField('flatNoDoorNo', '12A');
    setField('pinCode', '637406');
    setField('addressLine1', 'Attur Main Road');
    setField('city', 'Rasipuram');
    setField('district', 'Namakkal');
    setField('state', 'Tamil Nadu');
    setField('productName', 'Zebrafish');
    setField('productQuantity', '2');
    setField('productType', 'Solid');
    setField('packagingType', 'Box');
    setField('parcelCompanyName', 'Professional Couriers');
    setField('courierZone', 'Central Tamil Nadu');
  }

  function setField(
    name: string,
    value: string,
    index = 0,
    completePincodeLookup = true,
  ): void {
    const field = element.querySelectorAll(`[formControlName="${name}"]`)[index];
    if (
      !(field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement ||
        field instanceof HTMLSelectElement)
    ) {
      throw new Error(`Missing parcel form field: ${name}`);
    }

    field.value = value;
    field.dispatchEvent(
      new Event(field instanceof HTMLSelectElement ? 'change' : 'input', {
        bubbles: true,
      }),
    );
    if (
      completePincodeLookup &&
      name === 'pinCode' &&
      /^\d{6}$/.test(field.value)
    ) {
      http
        .expectOne(`${API_BASE_URL}/address/pincode/${field.value}`)
        .flush([]);
    }
    fixture.detectChanges();
  }
});

