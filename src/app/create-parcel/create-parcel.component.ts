import { Component, inject, signal } from '@angular/core';
import {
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
  ParcelProduct,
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
}>;

const DEFAULT_SENDER_ADDRESS =
  'AROORA BIOTECH PRIVATE LIMITED\n\n61/2A, Attur Main Road,\nNamagiripettai, Rasipuram,\nTamil Nadu – 637406.';

interface SavedParcelLabel {
  parcelNumber: string;
  clientName: string;
  mobileNumber: string;
  senderMobileNumber: string;
  receiverAddress: ReceiverAddress;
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

  protected readonly parcelForm = this.formBuilder.nonNullable.group({
    senderAddress: [DEFAULT_SENDER_ADDRESS, Validators.required],
    senderMobileNumber: [
      DEFAULT_SENDER_MOBILE_NUMBER,
      [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)],
    ],
    clientName: ['', Validators.required],
    mobileNumber: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
    receiverAddress: this.formBuilder.nonNullable.group({
      flatNoDoorNo: ['', Validators.required],
      addressLine1: ['', Validators.required],
      addressLine2: '',
      city: ['', Validators.required],
      district: ['', Validators.required],
      state: ['', Validators.required],
      pinCode: [
        '',
        [Validators.required, Validators.pattern(/^\d{6}$/)],
      ],
    }),
    products: this.formBuilder.array<ProductForm>(
      [this.createProductForm()],
      Validators.required,
    ),
    parcelCompanyName: ['', Validators.required],
  });

  constructor() {
    this.parcelForm.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.savedParcel = null;
        this.saveMessage = '';
        this.saveMessageType = null;
      });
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
    const products: ParcelProduct[] = formValue.products.map((product) => ({
      productName: product.productName.trim(),
      quality: product.quality.trim(),
      sampleInvoice: product.sampleInvoice,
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
      parcelDate: this.getLocalDate(),
      products,
    };
    this.saving.set(true);
    this.parcelService.createParcel(request).subscribe({
      next: (created) => {
        this.saving.set(false);
        this.savedParcel = {
          parcelNumber: created.parcelNumber,
          clientName: formValue.clientName,
          mobileNumber: formValue.mobileNumber,
          senderMobileNumber: formValue.senderMobileNumber,
          receiverAddress,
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
      productName: ['', Validators.required],
      quality: ['', Validators.required],
      sampleInvoice: this.formBuilder.nonNullable.control<SampleInvoice>(
        'No',
        Validators.required,
      ),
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
    const receiverMobile = this.parcelForm.controls.mobileNumber;
    const senderMobile = this.parcelForm.controls.senderMobileNumber;
    const pinCode = this.parcelForm.controls.receiverAddress.controls.pinCode;

    if (
      (receiverMobile.value.length > 0 && receiverMobile.hasError('pattern')) ||
      (senderMobile.value.length > 0 && senderMobile.hasError('pattern'))
    ) {
      this.saveMessage = 'Invalid mobile number.';
      this.notifications.error('Invalid Mobile Number', this.saveMessage);
    } else if (pinCode.value.length > 0 && pinCode.hasError('pattern')) {
      this.saveMessage = 'Invalid PIN code.';
      this.notifications.error('Invalid PIN Code', this.saveMessage);
    } else if (this.products.length === 0) {
      this.saveMessage = 'Please add at least one product.';
      this.notifications.error('Product Required', this.saveMessage);
    } else {
      this.saveMessage = 'Please fill all required fields.';
      this.notifications.error('Parcel Details Required', this.saveMessage);
    }

    this.saveMessageType = 'error';
  }
}
