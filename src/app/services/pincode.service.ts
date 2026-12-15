import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  Observable,
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  throwError,
} from 'rxjs';
import { API_BASE_URL } from '../auth/auth.service';

export interface PincodeOffice {
  postOfficeName: string;
  district: string;
  state: string;
}

export interface AddressSearchResult extends PincodeOffice {
  pinCode: string;
}

const PINCODE_ENDPOINT = `${API_BASE_URL}/address/pincode`;
const ADDRESS_SEARCH_ENDPOINT = `${API_BASE_URL}/address/search`;

@Injectable({ providedIn: 'root' })
export class PincodeService {
  private readonly http = inject(HttpClient);
  private readonly addressSearchCache = new Map<
    string,
    readonly AddressSearchResult[]
  >();
  private readonly addressSearchRequests = new Map<
    string,
    Observable<AddressSearchResult[]>
  >();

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

  search(query: string): Observable<AddressSearchResult[]> {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const cached = this.addressSearchCache.get(normalizedQuery);
    if (cached) {
      return of([...cached]);
    }

    const pending = this.addressSearchRequests.get(normalizedQuery);
    if (pending) {
      return pending;
    }

    const params = new HttpParams().set('query', query.trim());
    const request = this.http
      .get<unknown>(ADDRESS_SEARCH_ENDPOINT, { params })
      .pipe(
        map(parseAddressSearchResults),
        map((results) => {
          this.addressSearchCache.set(normalizedQuery, results);
          return results;
        }),
        catchError((error: unknown) =>
          error instanceof HttpErrorResponse && error.status === 404
            ? of([])
            : throwError(() => error),
        ),
        shareReplay({ bufferSize: 1, refCount: true }),
        finalize(() => this.addressSearchRequests.delete(normalizedQuery)),
      );
    this.addressSearchRequests.set(normalizedQuery, request);
    return request;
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

function parseAddressSearchResults(response: unknown): AddressSearchResult[] {
  const records = unwrapOfficeRecords(response);
  if (!records) {
    throw new Error('The address search returned an invalid response.');
  }

  return records.map((record) => {
    const postOfficeName = readString(
      record,
      'postOfficeName',
      'postOffice',
      'officeName',
      'name',
    );
    const pinCode = readString(record, 'pinCode', 'pincode', 'postalCode');
    const district = readString(record, 'district', 'districtName');
    const state = readString(record, 'state', 'stateName');
    if (!postOfficeName || !pinCode || !district || !state) {
      throw new Error('The address search returned incomplete post office details.');
    }

    return { postOfficeName, pinCode, district, state };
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
    if (typeof value === 'number' && Number.isInteger(value)) {
      return String(value);
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
