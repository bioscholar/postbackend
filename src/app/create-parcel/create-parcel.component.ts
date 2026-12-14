import { Component, inject, signal } from '@angular/core';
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
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';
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
} from './parcel-storage.service';

type ProductForm = FormGroup<{
  productName: FormControl<string>;
  quality: FormControl<string>;
  sampleInvoice: FormControl<SampleInvoice>;
  productQuantity: FormControl<string>;
  productType: FormControl<ParcelProductType | null>;
  packagingType: FormControl<ParcelPackagingType | null>;
  packageCount: FormControl<number | null>;
  weight: FormControl<number | null>;
}>;

type ProductFormValue = ReturnType<ProductForm['getRawValue']>;
type CompleteProductFormValue = ProductFormValue & {
  productQuantity: string;
  productType: ParcelProductType;
  packagingType: ParcelPackagingType;
  packageCount: number;
};

const DEFAULT_SENDER_ADDRESS =
  'AROORA BIOTECH PRIVATE LIMITED\n\n61/2A, Attur Main Road,\nNamagiripettai, Rasipuram,\nTamil Nadu – 637406.';

const REQUIRED_TEXT_VALIDATORS = [Validators.required, Validators.pattern(/\S/)];

const COURIER_ZONES_BY_COMPANY: Readonly<Record<string, readonly string[]>> = {};

interface ParcelLabelProduct {
  productName: string;
  quality: string;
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
  receiverAddress: ReceiverAddress;
  products: ParcelLabelProduct[];
}

@Component({
  selector: 'app-create-parcel',
  imports: [ReactiveFormsModule, RouterLink, ProfileMenuComponent],
  templateUrl: './create-parcel.component.html',
  styleUrls: ['./create-parcel.component.scss'],
})
export class CreateParcelComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly parcelService = inject(ParcelService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  protected sidebarOpen = true;
  protected savedParcel: SavedParcelLabel | null = null;
  protected saveMessage = '';
  protected saveMessageType: 'success' | 'error' | null = null;
  protected readonly saving = signal(false);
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
    clientName: ['', REQUIRED_TEXT_VALIDATORS],
    mobileNumber: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
    receiverAddress: this.formBuilder.nonNullable.group({
      flatNoDoorNo: ['', REQUIRED_TEXT_VALIDATORS],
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
      quality: product.quality.trim(),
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
          receiverAddress,
          products: completeProducts.map((product) => ({
            productName: product.productName.trim(),
            quality: product.quality.trim(),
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
    this.savedParcel = null;
    this.saveMessage = '';
    this.saveMessageType = null;
  }

  protected printSavedParcel(): void {
    if (this.savedParcel) {
      window.print();
    }
  }

  private createProductForm(): ProductForm {
    return this.formBuilder.nonNullable.group({
      productName: ['', REQUIRED_TEXT_VALIDATORS],
      quality: ['', REQUIRED_TEXT_VALIDATORS],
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
        control: this.parcelForm.controls.receiverAddress.controls.flatNoDoorNo,
        message: 'Enter the flat or door number.',
      },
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
          control: product.controls.quality,
          message: `Enter the quality for Product ${index + 1}.`,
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
