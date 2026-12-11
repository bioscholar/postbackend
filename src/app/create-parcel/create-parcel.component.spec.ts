import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_SESSION_STORAGE_KEY } from '../auth/auth.service';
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
    setField('productName', 'Zebrafish');
    setField('quality', 'A');
    setField('sampleInvoice', 'Yes');
    element.querySelector<HTMLButtonElement>('.form-actions--add button')?.click();
    fixture.detectChanges();
    setField('productName', 'Algal Sample', 1);
    setField('quality', 'B', 1);
    setField('sampleInvoice', 'No', 1);
    setField('parcelCompanyName', 'Professional Couriers');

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
      parcelDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      products: [
        { productName: 'Zebrafish', quality: 'A', sampleInvoice: 'Yes' },
        { productName: 'Algal Sample', quality: 'B', sampleInvoice: 'No' },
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
        'parcelDate',
        'products',
      ].sort(),
    );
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
      'Please fill all required fields.',
    );

    fillRequiredFields();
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
    setField('quality', 'A');
    setField('parcelCompanyName', 'Professional Couriers');
  }

  function setField(name: string, value: string, index = 0): void {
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
    fixture.detectChanges();
  }
});

