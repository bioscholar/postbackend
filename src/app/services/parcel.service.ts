import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../auth/auth.service';
import { ApiMutationResult, extractSuccessMessage } from './api-response';
import {
  isParcelLabelLogoId,
  type ParcelLabelLogoId,
} from './parcel-label-logo';

export type SampleInvoice = 'Yes' | 'No';
export type ParcelProductType = 'Liquid' | 'Solid' | 'Powder' | 'Other';
export type ParcelPackagingType =
  | 'Box'
  | 'Carton'
  | 'Can'
  | 'Bottle'
  | 'Pouch'
  | 'Other';

export interface ParcelProduct {
  productName: string;
  sampleInvoice: SampleInvoice;
  productQuantity?: string;
  productType?: ParcelProductType;
  packagingType?: ParcelPackagingType;
  numberOfPackages?: number;
  weight?: string;
}

export interface ParcelProductRequest {
  productName: string;
  sampleInvoice: SampleInvoice;
  productQuantity: string;
  productType: ParcelProductType;
  packagingType: ParcelPackagingType;
  numberOfPackages: number;
  weight?: string;
}

export interface ParcelRequest {
  companyAddress: string;
  companyMobileNumber: string;
  clientName: string;
  mobileNumber: string;
  flatNoDoorNo: string;
  pinCode: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  state: string;
  parcelCompanyName: string;
  courierZone?: string;
  showLogo?: boolean;
  selectedLogo?: ParcelLabelLogoId;
  parcelDate: string;
  products: ParcelProduct[];
}

type ParcelMutationRequest = Omit<
  ParcelRequest,
  'courierZone' | 'products' | 'showLogo' | 'selectedLogo'
> & {
  courierZone: string;
  products: ParcelProductRequest[];
  showLogo: boolean;
  selectedLogo: ParcelLabelLogoId;
};
export type CreateParcelRequest = ParcelMutationRequest;
export type UpdateParcelRequest = ParcelMutationRequest;

export interface CreatedParcelResponse {
  id: string | null;
  parcelNumber: string;
  message?: string;
}

export interface ParcelRecord extends ParcelRequest {
  id: string;
  parcelNumber: string;
}

export const PARCELS_API_URL = `${API_BASE_URL}/parcels`;

@Injectable({ providedIn: 'root' })
export class ParcelService {
  private readonly http = inject(HttpClient);

  createParcel(request: CreateParcelRequest): Observable<CreatedParcelResponse> {
    return this.http
      .post<unknown>(PARCELS_API_URL, request)
      .pipe(map(parseCreatedParcel));
  }

  getAllParcels(): Observable<ParcelRecord[]> {
    return this.http
      .get<unknown>(PARCELS_API_URL)
      .pipe(map(parseParcelList));
  }

  getParcelById(id: string): Observable<ParcelRecord> {
    return this.http
      .get<unknown>(`${PARCELS_API_URL}/${encodeURIComponent(id)}`)
      .pipe(map(parseParcel));
  }

  updateParcel(
    id: string,
    request: UpdateParcelRequest,
  ): Observable<ApiMutationResult> {
    return this.http
      .put<unknown>(
        `${PARCELS_API_URL}/${encodeURIComponent(id)}`,
        request,
      )
      .pipe(map((response) => ({ message: extractSuccessMessage(response) })));
  }

  deleteParcel(id: string): Observable<ApiMutationResult> {
    return this.http
      .delete<unknown>(`${PARCELS_API_URL}/${encodeURIComponent(id)}`)
      .pipe(map((response) => ({ message: extractSuccessMessage(response) })));
  }

  searchParcels(clientName: string): Observable<ParcelRecord[]> {
    const params = new HttpParams().set('clientName', clientName);
    return this.http
      .get<unknown>(`${PARCELS_API_URL}/search`, { params })
      .pipe(map(parseParcelList));
  }

  getParcelsByDateRange(
    fromDate: string,
    toDate: string,
  ): Observable<ParcelRecord[]> {
    const params = new HttpParams()
      .set('fromDate', fromDate)
      .set('toDate', toDate);
    return this.http
      .get<unknown>(`${PARCELS_API_URL}/date-range`, { params })
      .pipe(map(parseParcelList));
  }
}

function parseCreatedParcel(value: unknown): CreatedParcelResponse {
  const topLevelMessage = extractSuccessMessage(value);
  const record = unwrapRecord(value);
  const parcelNumber = readString(
    record,
    'parcelNumber',
    'generatedParcelNumber',
    'parcelNo',
  );
  if (!parcelNumber) {
    throw new Error('The create-parcel response did not include a parcel number.');
  }

  const id = readIdentifier(record, 'id', 'parcelId');
  const message = topLevelMessage ?? extractSuccessMessage(record);
  return message ? { id, parcelNumber, message } : { id, parcelNumber };
}

function parseParcelList(value: unknown): ParcelRecord[] {
  let entries: unknown = value;
  if (!Array.isArray(entries) && isObject(entries)) {
    entries = entries['data'] ?? entries['parcels'] ?? entries['content'];
  }
  if (!Array.isArray(entries)) {
    throw new Error('The parcel-list response has an invalid format.');
  }
  return entries.map(parseParcel);
}

function parseParcel(value: unknown): ParcelRecord {
  const record = unwrapRecord(value);
  const id = readIdentifier(record, 'id', 'parcelId');
  const parcelNumber = readString(record, 'parcelNumber', 'generatedParcelNumber');
  const companyAddress = readString(record, 'companyAddress', 'senderAddress');
  const companyMobileNumber = readString(
    record,
    'companyMobileNumber',
    'senderMobileNumber',
  );
  const clientName = readString(record, 'clientName');
  const mobileNumber = readString(record, 'mobileNumber');
  const parcelCompanyName = readString(record, 'parcelCompanyName');
  const courierZone = readOptionalString(record, 'courierZone');
  const showLogo = readOptionalBoolean(record, 'showLogo');
  const selectedLogo = readOptionalChoice(
    record,
    'selectedLogo',
    isParcelLabelLogoId,
  );
  const parcelDate = readString(record, 'parcelDate', 'sentDate', 'registrationDate');
  const products = parseProducts(record['products']);
  const address = readAddress(record);

  if (
    !id ||
    !parcelNumber ||
    companyAddress === null ||
    companyMobileNumber === null ||
    clientName === null ||
    mobileNumber === null ||
    parcelCompanyName === null ||
    courierZone === null ||
    showLogo === null ||
    selectedLogo === null ||
    parcelDate === null ||
    !address ||
    !products
  ) {
    throw new Error('The parcel response does not match the expected parcel structure.');
  }

  return {
    id,
    parcelNumber,
    companyAddress,
    companyMobileNumber,
    clientName,
    mobileNumber,
    ...address,
    parcelCompanyName,
    ...(courierZone === undefined ? {} : { courierZone }),
    ...(showLogo === undefined ? {} : { showLogo }),
    ...(selectedLogo === undefined ? {} : { selectedLogo }),
    parcelDate,
    products,
  };
}

function unwrapRecord(value: unknown): Record<string, unknown> {
  let current = value;
  while (isObject(current) && 'data' in current) {
    current = current['data'];
  }
  if (!isObject(current)) {
    throw new Error('The parcel API returned an invalid response.');
  }
  return current;
}

function readAddress(
  record: Record<string, unknown>,
): Pick<
  ParcelRequest,
  | 'flatNoDoorNo'
  | 'pinCode'
  | 'addressLine1'
  | 'addressLine2'
  | 'city'
  | 'district'
  | 'state'
> | null {
  const nested = isObject(record['receiverAddress'])
    ? record['receiverAddress']
    : record;
  const flatNoDoorNo = readString(nested, 'flatNoDoorNo');
  const pinCode = readString(nested, 'pinCode');
  const addressLine1 = readString(nested, 'addressLine1');
  const addressLine2 = readString(nested, 'addressLine2');
  const city = readString(nested, 'city');
  const district = readString(nested, 'district');
  const state = readString(nested, 'state');

  if (
    flatNoDoorNo === null ||
    pinCode === null ||
    addressLine1 === null ||
    addressLine2 === null ||
    city === null ||
    district === null ||
    state === null
  ) {
    return null;
  }

  return {
    flatNoDoorNo,
    pinCode,
    addressLine1,
    addressLine2,
    city,
    district,
    state,
  };
}

function parseProducts(value: unknown): ParcelProduct[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const products: ParcelProduct[] = [];
  for (const item of value) {
    if (!isObject(item)) {
      return null;
    }
    const productName = readString(item, 'productName');
    const sampleInvoice = item['sampleInvoice'];
    const productQuantity = readOptionalString(item, 'productQuantity');
    const productType = readOptionalChoice(
      item,
      'productType',
      isParcelProductType,
    );
    const packagingType = readOptionalChoice(
      item,
      'packagingType',
      isParcelPackagingType,
    );
    const numberOfPackages = item['numberOfPackages'];
    const weight = readOptionalString(item, 'weight');
    if (
      productName === null ||
      (sampleInvoice !== 'Yes' && sampleInvoice !== 'No') ||
      productQuantity === null ||
      productType === null ||
      packagingType === null ||
      (numberOfPackages !== undefined &&
        numberOfPackages !== null &&
        (typeof numberOfPackages !== 'number' ||
          !Number.isInteger(numberOfPackages) ||
          numberOfPackages < 1)) ||
      weight === null
    ) {
      return null;
    }
    products.push({
      productName,
      sampleInvoice,
      ...(productQuantity === undefined ? {} : { productQuantity }),
      ...(productType === undefined ? {} : { productType }),
      ...(packagingType === undefined ? {} : { packagingType }),
      ...(typeof numberOfPackages === 'number' ? { numberOfPackages } : {}),
      ...(weight === undefined ? {} : { weight }),
    });
  }
  return products;
}

function readOptionalString(
  record: Record<string, unknown>,
  key: string,
): string | undefined | null {
  const value = record[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  return typeof value === 'string' ? value : null;
}

function readOptionalBoolean(
  record: Record<string, unknown>,
  key: string,
): boolean | undefined | null {
  const value = record[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  return typeof value === 'boolean' ? value : null;
}

function readOptionalChoice<T extends string>(
  record: Record<string, unknown>,
  key: string,
  isChoice: (value: unknown) => value is T,
): T | undefined | null {
  const value = record[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  return isChoice(value) ? value : null;
}

function isParcelProductType(value: unknown): value is ParcelProductType {
  return (
    value === 'Liquid' ||
    value === 'Solid' ||
    value === 'Powder' ||
    value === 'Other'
  );
}

function isParcelPackagingType(value: unknown): value is ParcelPackagingType {
  return (
    value === 'Box' ||
    value === 'Carton' ||
    value === 'Can' ||
    value === 'Bottle' ||
    value === 'Pouch' ||
    value === 'Other'
  );
}

function readIdentifier(
  record: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const key of keys) {
    const value = record[key];
    if (
      (typeof value === 'string' && value.trim().length > 0) ||
      (typeof value === 'number' && Number.isFinite(value))
    ) {
      return String(value);
    }
  }
  return null;
}

function readString(
  record: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const key of keys) {
    if (typeof record[key] === 'string') {
      return record[key] as string;
    }
  }
  return null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
