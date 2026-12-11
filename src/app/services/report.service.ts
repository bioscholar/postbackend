import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../auth/auth.service';
import { ParcelRecord, ParcelService } from './parcel.service';

export const PARCEL_EXCEL_REPORT_URL = `${API_BASE_URL}/reports/parcels/excel`;

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly http = inject(HttpClient);
  private readonly parcelService = inject(ParcelService);

  getParcelReport(fromDate: string, toDate: string): Observable<ParcelRecord[]> {
    return this.parcelService.getParcelsByDateRange(fromDate, toDate);
  }

  downloadParcelExcel(fromDate: string, toDate: string): Observable<Blob> {
    const params = new HttpParams()
      .set('fromDate', fromDate)
      .set('toDate', toDate);
    return this.http.get(PARCEL_EXCEL_REPORT_URL, {
      params,
      responseType: 'blob',
    });
  }
}
