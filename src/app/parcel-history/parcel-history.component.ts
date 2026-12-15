import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';
import {
  getParcelLabelLogo,
  type ParcelLabelLogoId,
} from '../services/parcel-label-logo';
import {
  ParcelPackagingType,
  ParcelProduct,
  ParcelProductRequest,
  ParcelProductType,
  ParcelRecord,
  ParcelService,
  SampleInvoice,
  UpdateParcelRequest,
} from '../services/parcel.service';
import { handleParcelApiError } from '../services/parcel-api-error';
import {
  applyServerFieldErrors,
  clearServerFieldErrors,
  extractFieldErrors,
} from '../services/api-response';
import {
  formatReceiverAddress,
  ReceiverAddress,
  SENDER_COMPANY_NAME,
  senderAddressWithoutCompanyName,
} from '../create-parcel/parcel-storage.service';

interface HistoryParcel extends Omit<ParcelRecord, 'showLogo' | 'selectedLogo'> {
  senderAddress: string;
  senderMobileNumber: string;
  receiverAddress: ReceiverAddress;
  clientAddress: string;
  showLogo: boolean;
  selectedLogo: ParcelLabelLogoId;
}

type ProductForm = FormGroup<{
  productName: FormControl<string>;
  sampleInvoice: FormControl<SampleInvoice>;
  productQuantity: FormControl<string>;
  productType: FormControl<ParcelProductType | null>;
  packagingType: FormControl<ParcelPackagingType | null>;
  numberOfPackages: FormControl<number | null>;
  weight: FormControl<string>;
}>;
type ProductFormValue = ReturnType<ProductForm['getRawValue']>;
type CompleteProductFormValue = ProductFormValue & {
  productQuantity: string;
  productType: ParcelProductType;
  packagingType: ParcelPackagingType;
  numberOfPackages: number;
};

const REQUIRED_TEXT_VALIDATORS = [Validators.required, Validators.pattern(/\S/)];

@Component({
  selector: 'app-parcel-history',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    ProfileMenuComponent,
  ],
  templateUrl: './parcel-history.component.html',
  styleUrls: ['./parcel-history.component.scss'],
})
export class ParcelHistoryComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly parcelService = inject(ParcelService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly productTypes: readonly ParcelProductType[] = [
    'Liquid',
    'Solid',
    'Powder',
    'Other',
  ];
  protected readonly packagingTypes: readonly ParcelPackagingType[] = [
    'Box',
    'Carton',
    'Can',
    'Bottle',
    'Pouch',
    'Other',
  ];

  @ViewChild('printLabel') private printLabel?: ElementRef<HTMLElement>;

  protected sidebarOpen = true;
  protected isPreparingPrint = false;
  protected readonly parcels = signal<HistoryParcel[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadingParcelId = signal<string | null>(null);
  protected readonly deletingParcelId = signal<string | null>(null);
  protected readonly savingChanges = signal(false);
  protected readonly editingParcel = signal<HistoryParcel | null>(null);
  protected readonly selectedParcel = signal<HistoryParcel | null>(null);
  protected printingParcel: HistoryParcel | null = null;
  protected readonly statusMessage = signal('');
  protected readonly statusType = signal<'success' | 'error' | null>(null);
  protected filterError = '';
  private appliedStartDate = '';
  private appliedEndDate = '';
  private appliedSearch = '';
  private appliedCourier = '';
  private requestVersion = 0;

  protected readonly filterForm = this.formBuilder.nonNullable.group({
    search: '',
    courier: '',
    startDate: '',
    endDate: '',
  });

  protected readonly editForm = this.formBuilder.nonNullable.group({
    companyAddress: ['', Validators.required],
    companyMobileNumber: [
      '',
      [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)],
    ],
    parcelDate: ['', Validators.required],
    clientName: ['', Validators.required],
    mobileNumber: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
    receiverAddress: this.formBuilder.nonNullable.group({
      flatNoDoorNo: '',
      addressLine1: ['', Validators.required],
      addressLine2: '',
      city: ['', Validators.required],
      district: ['', Validators.required],
      state: ['', Validators.required],
      pinCode: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    }),
    products: this.formBuilder.array<ProductForm>([], Validators.required),
    parcelCompanyName: ['', REQUIRED_TEXT_VALIDATORS],
    courierZone: ['', REQUIRED_TEXT_VALIDATORS],
  });

  ngOnInit(): void {
    this.queryParcels();
  }

  protected get products(): FormArray<ProductForm> {
    return this.editForm.controls.products;
  }

  protected get courierOptions(): string[] {
    return [
      ...new Set(
        this.parcels()
          .map((parcel) => parcel.parcelCompanyName.trim())
          .filter((name) => name.length > 0),
      ),
    ].sort((first, second) => first.localeCompare(second));
  }

  protected logoFor(id: ParcelLabelLogoId) {
    return getParcelLabelLogo(id);
  }

  protected readonly senderCompanyName = SENDER_COMPANY_NAME;

  protected senderAddressForLabel(address: string): string {
    return senderAddressWithoutCompanyName(address);
  }

  protected get filteredParcels(): HistoryParcel[] {
    return this.parcels().filter((parcel) => {
      const matchesSearch =
        this.appliedSearch.length === 0 ||
        [
          parcel.parcelNumber,
          parcel.clientName,
          parcel.mobileNumber,
          parcel.clientAddress,
          parcel.companyAddress,
          parcel.parcelCompanyName,
          ...parcel.products.map((product) => product.productName),
        ].some((value) =>
          value.toLowerCase().includes(this.appliedSearch.toLowerCase()),
        );
      const matchesCourier =
        this.appliedCourier.length === 0 ||
        parcel.parcelCompanyName === this.appliedCourier;
      const matchesStartDate =
        this.appliedStartDate.length === 0 ||
        parcel.parcelDate >= this.appliedStartDate;
      const matchesEndDate =
        this.appliedEndDate.length === 0 ||
        parcel.parcelDate <= this.appliedEndDate;

      return (
        matchesSearch &&
        matchesCourier &&
        matchesStartDate &&
        matchesEndDate
      );
    });
  }

  protected get filtersActive(): boolean {
    const { search, courier, startDate, endDate } = this.filterForm.getRawValue();
    return (
      search.length > 0 ||
      courier.length > 0 ||
      startDate.length > 0 ||
      endDate.length > 0
    );
  }

  protected toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  protected clearFilters(): void {
    this.filterForm.reset({
      search: '',
      courier: '',
      startDate: '',
      endDate: '',
    });
    this.appliedSearch = '';
    this.appliedCourier = '';
    this.appliedStartDate = '';
    this.appliedEndDate = '';
    this.filterError = '';
    this.queryParcels();
  }

  protected applyFilters(): void {
    const { search, courier, startDate, endDate } =
      this.filterForm.getRawValue();
    if ((startDate && !endDate) || (!startDate && endDate)) {
      this.filterError = 'Select both a start date and an end date.';
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      this.filterError = 'Start date must be on or before the end date.';
      return;
    }

    this.appliedSearch = search.trim();
    this.appliedCourier = courier;
    this.appliedStartDate = startDate;
    this.appliedEndDate = endDate;
    this.filterError = '';
    this.queryParcels();
  }

  protected viewParcel(parcel: HistoryParcel): void {
    if (this.loadingParcelId()) {
      return;
    }
    this.loadingParcelId.set(parcel.id);
    this.parcelService.getParcelById(parcel.id).subscribe({
      next: (record) => {
        const detail = toHistoryParcel(record);
        this.loadingParcelId.set(null);
        this.selectedParcel.set(detail);
        this.changeDetectorRef.detectChanges();
      },
      error: (error: unknown) => {
        this.loadingParcelId.set(null);
        this.handleApiError(error, 'Failed to load parcel details.');
      },
    });
  }

  protected closeDetails(): void {
    this.selectedParcel.set(null);
  }

  protected addEditProduct(): void {
    this.products.push(this.createProductForm());
  }

  protected removeEditProduct(index: number): void {
    if (this.products.length <= 1) {
      this.notifications.error(
        'Product Required',
        'At least one product is required.',
      );
      return;
    }
    this.products.removeAt(index);
  }

  protected editParcel(parcel: HistoryParcel): void {
    if (this.loadingParcelId()) {
      return;
    }
    this.loadingParcelId.set(parcel.id);
    this.parcelService.getParcelById(parcel.id).subscribe({
      next: (record) => {
        const detail = toHistoryParcel(record);
        this.loadingParcelId.set(null);
        this.editingParcel.set(detail);
        this.selectedParcel.set(null);
        this.statusMessage.set('');
        this.statusType.set(null);
        this.editForm.reset({
          companyAddress: detail.companyAddress,
          companyMobileNumber: detail.companyMobileNumber,
          parcelDate: detail.parcelDate,
          clientName: detail.clientName,
          mobileNumber: detail.mobileNumber,
          receiverAddress: detail.receiverAddress,
          products: [],
          parcelCompanyName: detail.parcelCompanyName,
          courierZone: detail.courierZone ?? '',
        });
        this.products.clear();
        for (const product of detail.products) {
          this.products.push(this.createProductForm(product));
        }
        this.editForm.markAsPristine();
        this.editForm.markAsUntouched();
        this.changeDetectorRef.detectChanges();
      },
      error: (error: unknown) => {
        this.loadingParcelId.set(null);
        this.handleApiError(error, 'Failed to load parcel details.');
      },
    });
  }

  protected cancelEdit(): void {
    this.editingParcel.set(null);
    this.editForm.reset();
  }

  protected saveChanges(): void {
    const parcelBeingEdited = this.editingParcel();
    if (!parcelBeingEdited || this.savingChanges()) {
      return;
    }

    clearServerFieldErrors(this.editForm);
    this.editForm.markAllAsTouched();
    if (this.editForm.invalid) {
      this.notifications.error(
        'Invalid Parcel Details',
        'Invalid parcel details.',
      );
      return;
    }

    const formValue = this.editForm.getRawValue();
    const completeProducts = formValue.products.filter(isCompleteProductValue);
    if (completeProducts.length !== formValue.products.length) {
      this.notifications.error(
        'Invalid Parcel Products',
        'Complete all required product fields before saving.',
      );
      return;
    }

    const receiverAddress = formValue.receiverAddress;
    const request: UpdateParcelRequest = {
      companyAddress: formValue.companyAddress.trim(),
      companyMobileNumber: formValue.companyMobileNumber.trim(),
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
      showLogo: parcelBeingEdited.showLogo,
      selectedLogo: parcelBeingEdited.selectedLogo,
      parcelDate: formValue.parcelDate,
      products: completeProducts.map((product): ParcelProductRequest => ({
        productName: product.productName.trim(),
        sampleInvoice: product.sampleInvoice,
        productQuantity: product.productQuantity.trim(),
        productType: product.productType,
        packagingType: product.packagingType,
        numberOfPackages: product.numberOfPackages,
        ...(product.weight.trim() ? { weight: product.weight.trim() } : {}),
      })),
    };

    this.savingChanges.set(true);
    this.parcelService
      .updateParcel(parcelBeingEdited.id, request)
      .subscribe({
        next: (result) => {
          const message = result.message ?? 'Parcel updated successfully.';
          this.savingChanges.set(false);
          this.editingParcel.set(null);
          this.statusMessage.set(
            result.message ??
              `Parcel ${parcelBeingEdited.parcelNumber} updated successfully.`,
          );
          this.statusType.set('success');
          this.notifications.success('Parcel Updated', message);
          this.queryParcels();
        },
        error: (error: unknown) => {
          this.savingChanges.set(false);
          const fieldErrors = extractFieldErrors(error);
          const normalizedFieldErrors = Object.fromEntries(
            Object.entries(fieldErrors).map(([field, message]) => [
              field.replace(/\[(\d+)\]/g, '.$1'),
              message,
            ]),
          );
          applyServerFieldErrors(this.editForm, normalizedFieldErrors, {
            flatNoDoorNo: 'receiverAddress.flatNoDoorNo',
            pinCode: 'receiverAddress.pinCode',
            addressLine1: 'receiverAddress.addressLine1',
            addressLine2: 'receiverAddress.addressLine2',
            city: 'receiverAddress.city',
            district: 'receiverAddress.district',
            state: 'receiverAddress.state',
            courierZone: 'courierZone',
          });
          const message = this.handleApiError(error, 'Failed to update parcel.');
          this.statusMessage.set(message);
          this.statusType.set('error');
        },
      });
  }

  protected async deleteParcel(parcel: HistoryParcel): Promise<void> {
    if (!this.auth.isAdmin()) {
      this.notifications.error('Access Denied', 'Access denied.');
      return;
    }
    if (this.deletingParcelId()) {
      return;
    }

    const confirmed = await this.notifications.confirm(
      'Delete Parcel',
      `Are you sure you want to delete parcel ${parcel.parcelNumber}?`,
      'Delete',
    );
    if (!confirmed) {
      return;
    }

    this.deletingParcelId.set(parcel.id);
    this.parcelService.deleteParcel(parcel.id).subscribe({
      next: (result) => {
        const message = result.message ?? 'Parcel deleted successfully.';
        this.deletingParcelId.set(null);
        if (this.selectedParcel()?.id === parcel.id) {
          this.selectedParcel.set(null);
        }
        this.notifications.success('Parcel Deleted', message);
        this.queryParcels();
      },
      error: (error: unknown) => {
        this.deletingParcelId.set(null);
        const message = this.handleApiError(error, 'Failed to delete parcel.');
        this.statusMessage.set(message);
        this.statusType.set('error');
      },
    });
  }

  protected printAddress(parcel: HistoryParcel): void {
    if (this.isPreparingPrint) {
      return;
    }

    this.printingParcel = parcel;
    this.isPreparingPrint = true;
    this.statusMessage.set('');
    this.statusType.set(null);
    this.changeDetectorRef.detectChanges();
    void this.printWhenReady();
  }

  private queryParcels(): void {
    let request = this.parcelService.getAllParcels();
    if (this.appliedStartDate && this.appliedEndDate) {
      request = this.parcelService.getParcelsByDateRange(
        this.appliedStartDate,
        this.appliedEndDate,
      );
    } else if (this.appliedSearch) {
      request = this.parcelService.searchParcels(this.appliedSearch);
    }

    const version = ++this.requestVersion;
    this.loading.set(true);
    this.statusMessage.set('');
    this.statusType.set(null);
    request.subscribe({
      next: (records) => {
        if (version !== this.requestVersion) {
          return;
        }
        this.parcels.set(records.map(toHistoryParcel));
        this.loading.set(false);
        this.changeDetectorRef.detectChanges();
      },
      error: (error: unknown) => {
        if (version !== this.requestVersion) {
          return;
        }
        this.loading.set(false);
        const errorMessage = this.handleApiError(
          error,
          'Failed to load parcel records.',
        );
        this.statusMessage.set(errorMessage);
        this.statusType.set('error');
        this.changeDetectorRef.detectChanges();
      },
    });
  }

  private async printWhenReady(): Promise<void> {
    try {
      const label = this.printLabel?.nativeElement;
      if (!label) {
        throw new Error('The address label was not rendered.');
      }

      const images = Array.from(label.querySelectorAll('img'));
      await Promise.all(images.map((image) => this.waitForImage(image)));
      this.changeDetectorRef.detectChanges();
      window.print();
    } catch (error) {
      this.statusMessage.set(
        error instanceof Error
          ? `Unable to prepare the address label for printing: ${error.message}`
          : 'Unable to prepare the address label for printing.',
      );
      this.statusType.set('error');
      this.notifications.error(
        'Print Failed',
        'Unable to prepare the address label for printing.',
      );
    } finally {
      this.isPreparingPrint = false;
      this.changeDetectorRef.detectChanges();
    }
  }

  private waitForImage(image: HTMLImageElement): Promise<void> {
    if (image.complete && image.naturalWidth > 0) {
      return Promise.resolve();
    }

    if (typeof image.decode === 'function') {
      return image.decode();
    }

    if (image.complete) {
      return Promise.reject(new Error('The company logo could not be loaded.'));
    }

    return new Promise((resolve, reject) => {
      image.addEventListener(
        'load',
        () => {
          if (image.naturalWidth > 0) {
            resolve();
          } else {
            reject(new Error('The company logo could not be loaded.'));
          }
        },
        { once: true },
      );
      image.addEventListener(
        'error',
        () => reject(new Error('The company logo could not be loaded.')),
        { once: true },
      );
    });
  }

  private handleApiError(error: unknown, fallback: string): string {
    return handleParcelApiError(
      error,
      fallback,
      this.auth,
      this.router,
      this.notifications,
    );
  }

  private createProductForm(product?: ParcelProduct): ProductForm {
    return this.formBuilder.nonNullable.group({
      productName: [product?.productName ?? '', REQUIRED_TEXT_VALIDATORS],
      sampleInvoice: this.formBuilder.nonNullable.control<SampleInvoice>(
        product?.sampleInvoice ?? 'No',
        Validators.required,
      ),
      productQuantity: [
        product?.productQuantity ?? '',
        REQUIRED_TEXT_VALIDATORS,
      ],
      productType: this.formBuilder.control<ParcelProductType | null>(
        product?.productType ?? null,
        Validators.required,
      ),
      packagingType: this.formBuilder.control<ParcelPackagingType | null>(
        product?.packagingType ?? null,
        Validators.required,
      ),
      numberOfPackages: this.formBuilder.control<number | null>(
        product?.numberOfPackages ?? null,
        [
          Validators.required,
          Validators.min(1),
          Validators.pattern(/^[1-9]\d*$/),
        ],
      ),
      weight: this.formBuilder.nonNullable.control(product?.weight ?? ''),
    });
  }
}

function isCompleteProductValue(
  product: ProductFormValue,
): product is CompleteProductFormValue {
  return (
    product.productName.trim().length > 0 &&
    product.productQuantity.trim().length > 0 &&
    product.productType !== null &&
    product.packagingType !== null &&
    product.numberOfPackages !== null &&
    Number.isInteger(product.numberOfPackages) &&
    product.numberOfPackages >= 1
  );
}

function toHistoryParcel(parcel: ParcelRecord): HistoryParcel {
  const receiverAddress: ReceiverAddress = {
    flatNoDoorNo: parcel.flatNoDoorNo,
    addressLine1: parcel.addressLine1,
    addressLine2: parcel.addressLine2,
    city: parcel.city,
    district: parcel.district,
    state: parcel.state,
    pinCode: parcel.pinCode,
  };
  return {
    ...parcel,
    senderAddress: parcel.companyAddress,
    senderMobileNumber: parcel.companyMobileNumber,
    receiverAddress,
    clientAddress: formatReceiverAddress(receiverAddress),
    showLogo: parcel.showLogo ?? true,
    selectedLogo: parcel.selectedLogo ?? 'full',
  };
}
