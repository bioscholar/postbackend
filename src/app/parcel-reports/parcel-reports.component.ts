import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';
import { ParcelRecord } from '../services/parcel.service';
import { ReportService } from '../services/report.service';
import { resolveBlobApiError } from '../services/api-response';
import { handleParcelApiError } from '../services/parcel-api-error';
import { Router } from '@angular/router';

interface ParcelReportRow {
  rowId: string;
  parcelId: string;
  sentDate: string;
  senderCompany: string;
  receiverName: string;
  receiverMobileNumber: string;
  city: string;
  district: string;
  productName: string;
  quality: string;
  sampleInvoice: string;
  parcelCompanyName: string;
}

type ReportState = 'initial' | 'loading' | 'empty' | 'table' | 'error';

const dateRangeValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const fromDate: unknown = control.get('fromDate')?.value;
  const toDate: unknown = control.get('toDate')?.value;

  return typeof fromDate === 'string' &&
    typeof toDate === 'string' &&
    fromDate.length > 0 &&
    toDate.length > 0 &&
    toDate < fromDate
    ? { dateRange: true }
    : null;
};

@Component({
  selector: 'app-parcel-reports',
  imports: [ReactiveFormsModule, RouterLink, ProfileMenuComponent],
  templateUrl: './parcel-reports.component.html',
  styleUrls: ['./parcel-reports.component.scss'],
})
export class ParcelReportsComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly reportService = inject(ReportService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  private requestVersion = 0;
  private readonly generatedRange = signal<{ fromDate: string; toDate: string } | null>(null);

  protected sidebarOpen = true;
  protected readonly reportState = signal<ReportState>('initial');
  protected readonly reportRows = signal<ParcelReportRow[]>([]);
  protected readonly reportParcelCount = signal(0);
  protected readonly reportErrorMessage = signal('');
  protected readonly downloading = signal(false);

  protected readonly filterForm = this.formBuilder.nonNullable.group(
    {
      fromDate: ['', Validators.required],
      toDate: ['', Validators.required],
    },
    { validators: dateRangeValidator },
  );

  protected toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  protected canDownload(): boolean {
    const generatedRange = this.generatedRange();
    const { fromDate, toDate } = this.filterForm.getRawValue();
    return (
      generatedRange !== null &&
      this.filterForm.valid &&
      generatedRange.fromDate === fromDate &&
      generatedRange.toDate === toDate
    );
  }

  protected generateReport(): void {
    if (this.reportState() === 'loading') {
      return;
    }

    this.filterForm.markAllAsTouched();
    const { fromDate, toDate } = this.filterForm.getRawValue();
    if (!fromDate) {
      this.notifications.error('Date Required', 'Please select From Date.');
      return;
    }
    if (!toDate) {
      this.notifications.error('Date Required', 'Please select To Date.');
      return;
    }
    if (this.filterForm.invalid) {
      this.filterForm.markAllAsTouched();
      this.notifications.error(
        'Invalid Date Range',
        'From Date cannot be later than To Date.',
      );
      return;
    }

    this.reportState.set('loading');
    this.reportRows.set([]);
    this.reportParcelCount.set(0);
    this.reportErrorMessage.set('');
    this.generatedRange.set(null);
    const requestVersion = ++this.requestVersion;
    this.reportService.getParcelReport(fromDate, toDate).subscribe({
      next: (parcels) => {
        if (requestVersion !== this.requestVersion) {
          return;
        }
        const rows = parcels.flatMap(toReportRows);
        this.reportRows.set(rows);
        this.reportParcelCount.set(parcels.length);
        this.generatedRange.set({ fromDate, toDate });
        this.reportState.set(rows.length > 0 ? 'table' : 'empty');
        if (rows.length > 0) {
          this.notifications.success(
            'Report Generated',
            'Report generated successfully.',
          );
        } else {
          this.notifications.info(
            'No Records Found',
            'No parcel records found for this date range.',
          );
        }
      },
      error: (error: unknown) => {
        if (requestVersion !== this.requestVersion) {
          return;
        }
        const message = handleParcelApiError(
          error,
          'Failed to generate report.',
          this.auth,
          this.router,
          this.notifications,
        );
        this.reportErrorMessage.set(message);
        this.reportState.set('error');
      },
    });
  }

  protected downloadExcel(): void {
    if (this.downloading() || !this.canDownload()) {
      return;
    }

    const { fromDate, toDate } = this.filterForm.getRawValue();
    this.downloading.set(true);
    this.reportService.downloadParcelExcel(fromDate, toDate).subscribe({
      next: (blob) => {
        try {
          this.saveExcelFile(
            blob,
            `Parcel_Report_${fromDate}_to_${toDate}.xlsx`,
          );
          this.notifications.success(
            'Excel Downloaded',
            'Excel downloaded successfully.',
          );
        } catch {
          this.notifications.error(
            'Excel Download Failed',
            'Excel download failed.',
          );
        } finally {
          this.downloading.set(false);
        }
      },
      error: (error: unknown) => {
        void this.handleExcelError(error);
      },
    });
  }

  private async handleExcelError(error: unknown): Promise<void> {
    const resolvedError = await resolveBlobApiError(error);
    this.downloading.set(false);
    handleParcelApiError(
      resolvedError,
      'Excel download failed.',
      this.auth,
      this.router,
      this.notifications,
    );
  }

  protected resetFilters(): void {
    this.requestVersion += 1;
    this.filterForm.reset({ fromDate: '', toDate: '' });
    this.reportRows.set([]);
    this.reportParcelCount.set(0);
    this.reportErrorMessage.set('');
    this.generatedRange.set(null);
    this.reportState.set('initial');
  }

  private saveExcelFile(blob: Blob, filename: string): void {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function toReportRows(parcel: ParcelRecord): ParcelReportRow[] {
  return parcel.products.map((product, index) => ({
    rowId: `${parcel.id}-${index}`,
    parcelId: parcel.parcelNumber,
    sentDate: parcel.parcelDate,
    senderCompany: parcel.companyAddress,
    receiverName: parcel.clientName,
    receiverMobileNumber: parcel.mobileNumber,
    city: parcel.city,
    district: parcel.district,
    productName: product.productName,
    quality: product.quality,
    sampleInvoice: product.sampleInvoice,
    parcelCompanyName: parcel.parcelCompanyName,
  }));
}
