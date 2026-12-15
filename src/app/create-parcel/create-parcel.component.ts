import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';
import {
  PincodeService,
  type AddressSearchResult,
  type PincodeOffice,
} from '../services/pincode.service';
import {
  getParcelLabelLogo,
  PARCEL_LABEL_LOGOS,
  type ParcelLabelLogoId,
} from '../services/parcel-label-logo';
import {
  applyServerFieldErrors,
  clearServerFieldErrors,
  extractFieldErrors,
} from '../services/api-response';
import { handleParcelApiError } from '../services/parcel-api-error';
import {
  CreateParcelRequest,
  ParcelPackagingType,
  ParcelProductRequest,
  ParcelProductType,
  ParcelService,
} from '../services/parcel.service';
import {
  ReceiverAddress,
  DEFAULT_SENDER_MOBILE_NUMBER,
  SampleInvoice,
  SENDER_COMPANY_NAME,
  senderAddressWithoutCompanyName,
} from './parcel-storage.service';

type ProductForm = FormGroup<{
  productName: FormControl<string>;
  sampleInvoice: FormControl<SampleInvoice>;
  productQuantity: FormControl<string>;
  productType: FormControl<ParcelProductType | null>;
  packagingType: FormControl<ParcelPackagingType | null>;
  packageCount: FormControl<number | null>;
  weight: FormControl<number | null>;
}>;

type ProductFormValue = ReturnType<ProductForm['getRawValue']>;
type LogoVisibility = 'yes' | 'no';
type CompleteProductFormValue = ProductFormValue & {
  productQuantity: string;
  productType: ParcelProductType;
  packagingType: ParcelPackagingType;
  packageCount: number;
};

interface AddressSearchState {
  status: 'idle' | 'loading' | 'results' | 'empty' | 'error' | 'selected';
  results: AddressSearchResult[];
  message: string;
}

const EMPTY_ADDRESS_SEARCH: AddressSearchState = {
  status: 'idle',
  results: [],
  message: '',
};

const DEFAULT_SENDER_ADDRESS =
  'AROORA BIOTECH PRIVATE LIMITED\n\n61/2A, Attur Main Road,\nNamagiripettai, Rasipuram,\nTamil Nadu – 637406.';

const REQUIRED_TEXT_VALIDATORS = [Validators.required, Validators.pattern(/\S/)];

const COURIER_ZONES_BY_COMPANY: Readonly<Record<string, readonly string[]>> = {};

interface PincodeLookupState {
  status: 'idle' | 'loading' | 'results' | 'empty' | 'error' | 'selected';
  offices: PincodeOffice[];
  message: string;
}

const EMPTY_PINCODE_LOOKUP: PincodeLookupState = {
  status: 'idle',
  offices: [],
  message: '',
};

interface ParcelLabelProduct {
  productName: string;
  sampleInvoice: SampleInvoice;
  productQuantity: string;
  productType: ParcelProductType;
  packagingType: ParcelPackagingType;
  packageCount: number;
  weight: number | null;
}

interface SavedParcelLabel {
  parcelNumber: string;
  parcelCompanyName: string;
  courierZone: string;
  senderAddress: string;
  clientName: string;
  mobileNumber: string;
  senderMobileNumber: string;
  showLogo: boolean;
  selectedLogo: ParcelLabelLogoId;
  receiverAddress: ReceiverAddress;
  products: ParcelLabelProduct[];
}

@Component({
  selector: 'app-create-parcel',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ProfileMenuComponent,
  ],
  templateUrl: './create-parcel.component.html',
  styleUrls: ['./create-parcel.component.scss'],
})
export class CreateParcelComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly parcelService = inject(ParcelService);
  private readonly pincodeService = inject(PincodeService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private selectedReceiverOffice: { pinCode: string; office: PincodeOffice } | null = null;
  protected readonly receiverAddressSearch = this.formBuilder.nonNullable.control('');
  protected readonly auth = inject(AuthService);
  protected readonly labelLogos = PARCEL_LABEL_LOGOS;

  protected sidebarOpen = true;
  protected savedParcel: SavedParcelLabel | null = null;
  protected saveMessage = '';
  protected saveMessageType: 'success' | 'error' | null = null;
  protected readonly saving = signal(false);
  protected readonly receiverPincodeLookup = signal(EMPTY_PINCODE_LOOKUP);
  protected readonly receiverAddressSearchState = signal(EMPTY_ADDRESS_SEARCH);
  protected readonly activeAddressSuggestion = signal(0);
  protected readonly productTypes: ParcelProductType[] = [
    'Liquid',
    'Solid',
    'Powder',
    'Other',
  ];
  protected readonly packagingTypes: ParcelPackagingType[] = [
    'Box',
    'Carton',
    'Can',
    'Bottle',
    'Pouch',
    'Other',
  ];

  protected readonly parcelForm = this.formBuilder.nonNullable.group({
    senderAddress: [DEFAULT_SENDER_ADDRESS, REQUIRED_TEXT_VALIDATORS],
    senderMobileNumber: [
      DEFAULT_SENDER_MOBILE_NUMBER,
      [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)],
    ],
    showLogo: this.formBuilder.nonNullable.control<LogoVisibility>('yes'),
    selectedLogo: this.formBuilder.nonNullable.control<ParcelLabelLogoId>('full'),
    clientName: ['', REQUIRED_TEXT_VALIDATORS],
    mobileNumber: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
    receiverAddress: this.formBuilder.nonNullable.group({
      flatNoDoorNo: '',
      addressLine1: ['', REQUIRED_TEXT_VALIDATORS],
      addressLine2: '',
      city: ['', REQUIRED_TEXT_VALIDATORS],
      district: ['', REQUIRED_TEXT_VALIDATORS],
      state: ['', REQUIRED_TEXT_VALIDATORS],
      pinCode: [
        '',
        [Validators.required, Validators.pattern(/^\d{6}$/)],
      ],
    }),
    products: this.formBuilder.array<ProductForm>(
      [this.createProductForm()],
      Validators.required,
    ),
    parcelCompanyName: ['', REQUIRED_TEXT_VALIDATORS],
    courierZone: ['', REQUIRED_TEXT_VALIDATORS],
  });

  constructor() {
    this.syncLogoSelectionState();
    this.watchAddressSearch();
    this.watchPincode(
      this.parcelForm.controls.receiverAddress.controls.pinCode,
      (state) => this.receiverPincodeLookup.set(state),
    );
    this.parcelForm.controls.showLogo.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => this.syncLogoSelectionState(value));
    this.parcelForm.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.savedParcel = null;
        this.saveMessage = '';
        this.saveMessageType = null;
      });
    this.parcelForm.controls.parcelCompanyName.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.parcelForm.controls.courierZone.setValue('');
      });
  }

  protected get courierZoneOptions(): readonly string[] {
    const company = normalizeCourierCompany(
      this.parcelForm.controls.parcelCompanyName.value,
    );
    return COURIER_ZONES_BY_COMPANY[company] ?? [];
  }

  protected get products(): FormArray<ProductForm> {
    return this.parcelForm.controls.products;
  }

  protected toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  protected addProduct(): void {
    this.products.push(this.createProductForm());
  }

  protected removeProduct(index: number): void {
    if (this.products.length <= 1) {
      this.products.markAsTouched();
      this.notifications.error(
        'Product Required',
        'Please add at least one product.',
      );
      return;
    }

    this.products.removeAt(index);
  }

  protected saveParcel(): void {
    if (this.saving() || this.savedParcel) {
      return;
    }

    clearServerFieldErrors(this.parcelForm);
    this.parcelForm.markAllAsTouched();
    if (this.parcelForm.invalid) {
      this.showValidationError();
      return;
    }

    const formValue = this.parcelForm.getRawValue();
    const receiverAddress: ReceiverAddress = formValue.receiverAddress;
    const completeProducts = formValue.products.filter(isCompleteProduct);
    if (completeProducts.length !== formValue.products.length) {
      this.showValidationError();
      return;
    }

    const products: ParcelProductRequest[] = completeProducts.map((product) => ({
      productName: product.productName.trim(),
      sampleInvoice: product.sampleInvoice,
      productQuantity: product.productQuantity.trim(),
      productType: product.productType,
      packagingType: product.packagingType,
      numberOfPackages: product.packageCount,
      ...(product.weight === null ? {} : { weight: String(product.weight) }),
    }));
    const request: CreateParcelRequest = {
      companyAddress: formValue.senderAddress.trim(),
      companyMobileNumber: formValue.senderMobileNumber.trim(),
      clientName: formValue.clientName.trim(),
      mobileNumber: formValue.mobileNumber.trim(),
      flatNoDoorNo: receiverAddress.flatNoDoorNo.trim(),
      pinCode: receiverAddress.pinCode.trim(),
      addressLine1: receiverAddress.addressLine1.trim(),
      addressLine2: receiverAddress.addressLine2.trim(),
      city: receiverAddress.city.trim(),
      district: receiverAddress.district.trim(),
      state: receiverAddress.state.trim(),
      parcelCompanyName: formValue.parcelCompanyName.trim(),
      courierZone: formValue.courierZone.trim(),
      showLogo: formValue.showLogo === 'yes',
      selectedLogo: formValue.selectedLogo,
      parcelDate: this.getLocalDate(),
      products,
    };
    this.saving.set(true);
    this.parcelService.createParcel(request).subscribe({
      next: (created) => {
        this.saving.set(false);
        this.savedParcel = {
          parcelNumber: created.parcelNumber,
          parcelCompanyName: formValue.parcelCompanyName.trim(),
          courierZone: formValue.courierZone.trim(),
          senderAddress: formValue.senderAddress.trim(),
          clientName: formValue.clientName,
          mobileNumber: formValue.mobileNumber,
          senderMobileNumber: formValue.senderMobileNumber,
          showLogo: formValue.showLogo === 'yes',
          selectedLogo: formValue.selectedLogo,
          receiverAddress,
          products: completeProducts.map((product) => ({
            productName: product.productName.trim(),
            sampleInvoice: product.sampleInvoice,
            productQuantity: product.productQuantity.trim(),
            productType: product.productType,
            packagingType: product.packagingType,
            packageCount: product.packageCount,
            weight: product.weight,
          })),
        };
        const baseMessage =
          created.message && created.message.includes(created.parcelNumber)
            ? created.message
            : created.message
              ? `${created.message} Parcel Number: ${created.parcelNumber}`
              : `Parcel created successfully. Parcel Number: ${created.parcelNumber}`;
        this.saveMessage = baseMessage;
        this.saveMessageType = 'success';
        this.notifications.success('Parcel Created', baseMessage);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.savedParcel = null;
        const fieldErrors = extractFieldErrors(error);
        applyServerFieldErrors(this.parcelForm, fieldErrors, {
          companyAddress: 'senderAddress',
          companyMobileNumber: 'senderMobileNumber',
          flatNoDoorNo: 'receiverAddress.flatNoDoorNo',
          pinCode: 'receiverAddress.pinCode',
          addressLine1: 'receiverAddress.addressLine1',
          addressLine2: 'receiverAddress.addressLine2',
          city: 'receiverAddress.city',
          district: 'receiverAddress.district',
          state: 'receiverAddress.state',
        });
        this.saveMessage = handleParcelApiError(
          error,
          'Failed to create parcel.',
          this.auth,
          this.router,
          this.notifications,
        );
        this.saveMessageType = 'error';
      },
    });
  }

  protected async resetParcelForm(): Promise<void> {
    const confirmed = await this.notifications.confirm(
      'Reset Parcel Form',
      'Are you sure you want to reset this form?',
      'Reset Form',
    );
    if (!confirmed) {
      return;
    }

    this.products.clear({ emitEvent: false });
    this.products.push(this.createProductForm(), { emitEvent: false });
    this.parcelForm.reset(
      {
        senderAddress: DEFAULT_SENDER_ADDRESS,
        senderMobileNumber: DEFAULT_SENDER_MOBILE_NUMBER,
        showLogo: 'yes',
        selectedLogo: 'full',
        clientName: '',
        mobileNumber: '',
        receiverAddress: {
          flatNoDoorNo: '',
          addressLine1: '',
          addressLine2: '',
          city: '',
          district: '',
          state: '',
          pinCode: '',
        },
        parcelCompanyName: '',
        courierZone: '',
      },
      { emitEvent: false },
    );
    this.receiverAddressSearch.reset('', { emitEvent: false });
    this.selectedReceiverOffice = null;
    this.receiverPincodeLookup.set(EMPTY_PINCODE_LOOKUP);
    this.receiverAddressSearchState.set(EMPTY_ADDRESS_SEARCH);
    this.activeAddressSuggestion.set(0);
    this.syncLogoSelectionState();
    this.savedParcel = null;
    this.saveMessage = '';
    this.saveMessageType = null;
  }

  protected printSavedParcel(): void {
    if (this.savedParcel) {
      window.print();
    }
  }

  protected logoFor(id: ParcelLabelLogoId) {
    return getParcelLabelLogo(id);
  }

  protected readonly senderCompanyName = SENDER_COMPANY_NAME;

  protected senderAddressForLabel(address: string): string {
    return senderAddressWithoutCompanyName(address);
  }

  protected sanitizePinCode(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const pinCode = input.value.replace(/\D/g, '').slice(0, 6);
    if (input.value !== pinCode) {
      input.value = pinCode;
    }

    const control = this.parcelForm.controls.receiverAddress.controls.pinCode;
    const selectedOffice = this.selectedReceiverOffice;
    if (selectedOffice && selectedOffice.pinCode !== pinCode) {
      this.clearSelectedOffice();
    }
    if (control.value !== pinCode) {
      control.setValue(pinCode);
    }
  }

  protected selectPincodeOffice(office: PincodeOffice): void {
    this.selectedReceiverOffice = {
      pinCode: this.parcelForm.controls.receiverAddress.controls.pinCode.value,
      office,
    };
    this.parcelForm.controls.receiverAddress.patchValue({
      city: office.postOfficeName,
      district: office.district,
      state: office.state,
    });
    this.receiverPincodeLookup.set({
      status: 'selected',
      offices: [],
      message: 'Post office selected.',
    });
  }

  protected handleAddressSearchKeydown(event: KeyboardEvent): void {
    const results = this.receiverAddressSearchState().results;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (results.length > 0) {
        this.selectAddressSearchResult(
          results[this.activeAddressSuggestion()],
        );
      }
      return;
    }

    if (event.key === 'Escape') {
      this.receiverAddressSearchState.set(EMPTY_ADDRESS_SEARCH);
      return;
    }
    if (results.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeAddressSuggestion.update(
        (index) => (index + 1) % results.length,
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeAddressSuggestion.update(
        (index) => (index - 1 + results.length) % results.length,
      );
    }
  }

  protected selectAddressSearchResult(result: AddressSearchResult): void {
    this.selectedReceiverOffice = {
      pinCode: result.pinCode,
      office: {
        postOfficeName: result.postOfficeName,
        district: result.district,
        state: result.state,
      },
    };
    const receiver = this.parcelForm.controls.receiverAddress;
    receiver.controls.pinCode.setValue(result.pinCode, { emitEvent: false });
    receiver.patchValue({
      city: result.postOfficeName,
      district: result.district,
      state: result.state,
    });
    this.receiverPincodeLookup.set({
      status: 'selected',
      offices: [],
      message: 'Post office selected.',
    });
    this.receiverAddressSearch.setValue(result.postOfficeName, {
      emitEvent: false,
    });
    this.receiverAddressSearchState.set({
      status: 'selected',
      results: [],
      message: 'Post office selected.',
    });
  }

  protected addressSearchParts(
    text: string,
  ): Array<{ text: string; matches: boolean }> {
    const query = this.receiverAddressSearch.value.trim();
    if (!query) {
      return [{ text, matches: false }];
    }

    const matchIndex = text
      .toLocaleLowerCase()
      .indexOf(query.toLocaleLowerCase());
    if (matchIndex === -1) {
      return [{ text, matches: false }];
    }
    return [
      ...(matchIndex > 0
        ? [{ text: text.slice(0, matchIndex), matches: false }]
        : []),
      { text: text.slice(matchIndex, matchIndex + query.length), matches: true },
      ...(matchIndex + query.length < text.length
        ? [{ text: text.slice(matchIndex + query.length), matches: false }]
        : []),
    ];
  }

  private syncLogoSelectionState(
    visibility: LogoVisibility = this.parcelForm.controls.showLogo.value,
  ): void {
    const logoControl = this.parcelForm.controls.selectedLogo;
    if (visibility === 'no') {
      logoControl.disable({ emitEvent: false });
    } else {
      logoControl.enable({ emitEvent: false });
    }
  }

  private clearSelectedOffice(): void {
    const selected = this.selectedReceiverOffice;
    this.selectedReceiverOffice = null;
    if (!selected) {
      return;
    }

    const controls = this.parcelForm.controls.receiverAddress.controls;
    if (controls.city.value === selected.office.postOfficeName) {
      controls.city.setValue('');
    }
    if (controls.district.value === selected.office.district) {
      controls.district.setValue('');
    }
    if (controls.state.value === selected.office.state) {
      controls.state.setValue('');
    }
  }

  private watchPincode(
    control: FormControl<string>,
    updateState: (state: PincodeLookupState) => void,
  ): void {
    control.valueChanges
      .pipe(
        startWith(control.value),
        map((value) => value.trim()),
        distinctUntilChanged(),
        switchMap((pinCode) => {
          if (!/^\d{6}$/.test(pinCode)) {
            return of(EMPTY_PINCODE_LOOKUP);
          }

          updateState({
            status: 'loading',
            offices: [],
            message: 'Searching post offices…',
          });
          return this.pincodeService.lookup(pinCode).pipe(
            map((offices): PincodeLookupState =>
              offices.length > 0
                ? { status: 'results', offices, message: '' }
                : {
                    status: 'empty',
                    offices: [],
                    message: 'No post offices found for this PIN code.',
                  },
            ),
            catchError(() =>
              of<PincodeLookupState>({
                status: 'error',
                offices: [],
                message: 'Could not look up this PIN code. Please try again.',
              }),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(updateState);
  }

  private watchAddressSearch(): void {
    this.receiverAddressSearch.valueChanges
      .pipe(
        startWith(this.receiverAddressSearch.value),
        map((query) => query.trim()),
        distinctUntilChanged(),
        tap((query) => {
          this.activeAddressSuggestion.set(0);
          if (query.length >= 3) {
            this.receiverAddressSearchState.set({
              status: 'loading',
              results: [],
              message: 'Searching post offices…',
            });
          } else {
            this.receiverAddressSearchState.set(EMPTY_ADDRESS_SEARCH);
          }
        }),
        debounceTime(600),
        switchMap((query) => {
          if (query.length < 3) {
            return of(EMPTY_ADDRESS_SEARCH);
          }
          return this.pincodeService.search(query).pipe(
            map((results): AddressSearchState =>
              results.length > 0
                ? { status: 'results', results, message: '' }
                : {
                    status: 'empty',
                    results: [],
                    message: 'No matching Post Office found.',
                  },
            ),
            catchError((error: unknown) =>
              of<AddressSearchState>({
                status: 'error',
                results: [],
                message: addressSearchErrorMessage(error),
              }),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.receiverAddressSearchState.set(state));
  }

  private createProductForm(): ProductForm {
    return this.formBuilder.nonNullable.group({
      productName: ['', REQUIRED_TEXT_VALIDATORS],
      sampleInvoice: this.formBuilder.nonNullable.control<SampleInvoice>(
        'No',
        Validators.required,
      ),
      productQuantity: ['', REQUIRED_TEXT_VALIDATORS],
      productType: this.formBuilder.control<ParcelProductType | null>(
        null,
        Validators.required,
      ),
      packagingType: this.formBuilder.control<ParcelPackagingType | null>(
        null,
        Validators.required,
      ),
      packageCount: this.formBuilder.control<number | null>(1, [
        Validators.required,
        Validators.min(1),
        Validators.pattern(/^[1-9]\d*$/),
      ]),
      weight: this.formBuilder.control<number | null>(null, Validators.min(0.001)),
    });
  }

  private getLocalDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private showValidationError(): void {
    this.saveMessage = this.firstInvalidFieldMessage();
    this.notifications.error('Invalid Parcel Details', this.saveMessage);
    this.saveMessageType = 'error';
  }

  private firstInvalidFieldMessage(): string {
    if (this.products.length === 0) {
      return 'Please add at least one product.';
    }

    const controls: Array<{ control: AbstractControl; message: string }> = [
      { control: this.parcelForm.controls.senderAddress, message: 'Enter the sender address.' },
      { control: this.parcelForm.controls.senderMobileNumber, message: 'Enter a valid 10-digit company mobile number.' },
      { control: this.parcelForm.controls.clientName, message: 'Enter the client name.' },
      { control: this.parcelForm.controls.mobileNumber, message: 'Enter a valid 10-digit receiver mobile number.' },
      {
        control: this.parcelForm.controls.receiverAddress.controls.addressLine1,
        message: 'Enter address line 1.',
      },
      {
        control: this.parcelForm.controls.receiverAddress.controls.city,
        message: 'Enter the city.',
      },
      {
        control: this.parcelForm.controls.receiverAddress.controls.district,
        message: 'Enter the district.',
      },
      {
        control: this.parcelForm.controls.receiverAddress.controls.state,
        message: 'Enter the state.',
      },
      {
        control: this.parcelForm.controls.receiverAddress.controls.pinCode,
        message: 'Enter a valid 6-digit PIN code.',
      },
    ];

    this.products.controls.forEach((product, index) => {
      controls.push(
        {
          control: product.controls.productName,
          message: `Enter the name for Product ${index + 1}.`,
        },
        {
          control: product.controls.productQuantity,
          message: `Enter a quantity for Product ${index + 1}.`,
        },
        {
          control: product.controls.productType,
          message: `Select a type for Product ${index + 1}.`,
        },
        {
          control: product.controls.packagingType,
          message: `Select packaging for Product ${index + 1}.`,
        },
        {
          control: product.controls.packageCount,
          message: `Enter a positive whole package count for Product ${index + 1}.`,
        },
        {
          control: product.controls.weight,
          message: `Enter a weight greater than zero for Product ${index + 1}, or leave it blank.`,
        },
      );
    });

    controls.push(
      {
        control: this.parcelForm.controls.parcelCompanyName,
        message: 'Enter the parcel company name.',
      },
      {
        control: this.parcelForm.controls.courierZone,
        message: 'Enter the courier zone.',
      },
    );

    return (
      controls.find(({ control }) => control.invalid)?.message ??
      'Please review the highlighted fields.'
    );
  }
}

function isCompleteProduct(
  product: ProductFormValue,
): product is CompleteProductFormValue {
  return (
    product.productQuantity.trim().length > 0 &&
    product.productType !== null &&
    product.packagingType !== null &&
    product.packageCount !== null &&
    Number.isInteger(product.packageCount) &&
    product.packageCount > 0
  );
}

function normalizeCourierCompany(companyName: string): string {
  return companyName.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

function addressSearchErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Address search failed. Please check your connection and try again.';
  }

  switch (error.status) {
    case 0:
      return 'Address search failed. Please check your connection and try again.';
    case 400:
      return 'Enter a valid location or PIN code to search.';
    case 401:
    case 403:
      return 'Your session is not authorized to search addresses. Please sign in again.';
    case 429:
      return 'Too many search requests. Please wait a moment and try again.';
    case 500:
      return 'Address search is temporarily unavailable. Please try again.';
    default:
      return 'Address search failed. Please try again.';
  }
}
