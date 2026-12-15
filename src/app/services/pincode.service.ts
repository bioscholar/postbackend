import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, catchError, map, of, throwError } from 'rxjs';
import { API_BASE_URL } from '../auth/auth.service';

export interface PincodeOffice {
  postOfficeName: string;
  district: string;
  state: string;
}

const PINCODE_ENDPOINT = `${API_BASE_URL}/address/pincode`;

@Injectable({ providedIn: 'root' })
export class PincodeService {
  private readonly http = inject(HttpClient);

  lookup(pinCode: string): Observable<PincodeOffice[]> {
    return this.http
      .get<unknown>(`${PINCODE_ENDPOINT}/${encodeURIComponent(pinCode)}`)
      .pipe(
        map(parsePincodeOffices),
        catchError((error: unknown) =>
          error instanceof HttpErrorResponse && error.status === 404
            ? of([])
            : throwError(() => error),
        ),
      );
  }
}

function parsePincodeOffices(response: unknown): PincodeOffice[] {
  const records = unwrapOfficeRecords(response);
  if (!records) {
    throw new Error('The PIN code lookup returned an invalid response.');
  }

  return records.map((record) => {
    const postOfficeName = readString(
      record,
      'postOfficeName',
      'postOffice',
      'officeName',
      'name',
    );
    const district = readString(record, 'district', 'districtName');
    const state = readString(record, 'state', 'stateName');
    if (!postOfficeName || !district || !state) {
      throw new Error('The PIN code lookup returned incomplete post office details.');
    }

    return { postOfficeName, district, state };
  });
}

function unwrapOfficeRecords(value: unknown): Record<string, unknown>[] | null {
  if (Array.isArray(value)) {
    return value.every(isRecord) ? value : null;
  }
  if (!isRecord(value)) {
    return null;
  }

  for (const key of ['data', 'results', 'postOffices', 'offices', 'content']) {
    const candidate = value[key];
    if (Array.isArray(candidate)) {
      return candidate.every(isRecord) ? candidate : null;
    }
    if (isRecord(candidate)) {
      return unwrapOfficeRecords(candidate);
    }
  }

  if (
    readString(value, 'postOfficeName', 'postOffice', 'officeName', 'name')
  ) {
    return [value];
  }
  return null;
}

function readString(
  record: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
