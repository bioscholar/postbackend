import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';

export type SampleInvoice = 'Yes' | 'No';

export const DEFAULT_SENDER_MOBILE_NUMBER = '8925444005';
export const SENDER_COMPANY_NAME = 'AROORA BIOTECH PRIVATE LIMITED';

export function senderAddressWithoutCompanyName(address: string): string {
  const trimmedAddress = address.trimStart();
  const remainder = trimmedAddress.slice(SENDER_COMPANY_NAME.length);
  if (
    !trimmedAddress.toUpperCase().startsWith(SENDER_COMPANY_NAME) ||
    (remainder.length > 0 && !/^[\s,:-]/.test(remainder))
  ) {
    return address;
  }

  return remainder.replace(/^[\s,:-]+/, '').trimStart();
}

export interface ParcelProduct {
  productName: string;
  sampleInvoice: SampleInvoice;
}

export interface ReceiverAddress {
  flatNoDoorNo: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
}

export function formatReceiverAddress(address: ReceiverAddress): string {
  return [
    address.flatNoDoorNo,
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.district,
    address.state,
    address.pinCode,
  ]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(', ');
}

export interface ParcelDraft {
  senderAddress: string;
  senderMobileNumber: string;
  clientName: string;
  mobileNumber: string;
  receiverAddress: ReceiverAddress;
  clientAddress: string;
  products: ParcelProduct[];
  parcelCompanyName: string;
}

export interface ParcelRecord extends ParcelDraft {
  id: string;
}

const STORAGE_KEY = 'aroora.parcel-management.parcels.v1';

@Injectable({ providedIn: 'root' })
export class ParcelStorageService {
  private readonly platformId = inject(PLATFORM_ID);

  save(parcel: ParcelDraft): ParcelRecord {
    if (!isPlatformBrowser(this.platformId)) {
      throw new Error('Parcel records can only be saved in a browser.');
    }

    const records = this.readSavedParcels();
    const savedParcel: ParcelRecord = {
      ...parcel,
      id: createParcelId(records),
    };
    this.writeSavedParcels([...records, savedParcel]);
    return savedParcel;
  }

  list(): ParcelRecord[] {
    if (!isPlatformBrowser(this.platformId)) {
      return [];
    }

    return this.readSavedParcels();
  }

  update(id: string, parcel: ParcelDraft): ParcelRecord {
    if (!isPlatformBrowser(this.platformId)) {
      throw new Error('Parcel records can only be updated in a browser.');
    }

    const records = this.readSavedParcels();
    const index = records.findIndex((record) => record.id === id);
    if (index === -1) {
      throw new Error('The selected parcel could not be found.');
    }

    const updatedParcel: ParcelRecord = { ...parcel, id };
    records[index] = updatedParcel;
    this.writeSavedParcels(records);
    return updatedParcel;
  }

  private readSavedParcels(): ParcelRecord[] {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(saved);
    } catch {
      throw new Error('Previously saved parcel records could not be read.');
    }

    if (!Array.isArray(parsed)) {
      throw new Error('Previously saved parcel records have an invalid format.');
    }

    const records: ParcelRecord[] = [];
    let hasMigratedRecords = false;
    for (const record of parsed) {
      if (isParcelRecord(record)) {
        const normalized = normalizeParcelRecord(record);
        records.push(normalized);
        hasMigratedRecords ||=
          !isReceiverAddress(record['receiverAddress']) ||
          typeof record['senderMobileNumber'] !== 'string' ||
          hasLegacyProductQuality(record);
        continue;
      }

      if (isParcelDraft(record) && isObject(record) && !('id' in record)) {
        records.push({ ...normalizeParcelRecord(record), id: createParcelId(records) });
        hasMigratedRecords = true;
        continue;
      }

      throw new Error('Previously saved parcel records have an invalid format.');
    }

    if (hasMigratedRecords) {
      this.writeSavedParcels(records);
    }

    return records;
  }

  private writeSavedParcels(records: ParcelRecord[]): void {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }
}

function isParcelDraft(value: unknown): value is ParcelDraft {
  if (!isObject(value)) {
    return false;
  }

  return (
    typeof value['senderAddress'] === 'string' &&
    (value['senderMobileNumber'] === undefined ||
      typeof value['senderMobileNumber'] === 'string') &&
    typeof value['clientName'] === 'string' &&
    typeof value['mobileNumber'] === 'string' &&
    typeof value['clientAddress'] === 'string' &&
    (value['receiverAddress'] === undefined ||
      isReceiverAddress(value['receiverAddress'])) &&
    typeof value['parcelCompanyName'] === 'string' &&
    Array.isArray(value['products']) &&
    value['products'].every(isParcelProduct)
  );
}

function normalizeParcelRecord(parcel: ParcelRecord): ParcelRecord;
function normalizeParcelRecord(parcel: ParcelDraft): ParcelDraft;
function normalizeParcelRecord(parcel: ParcelDraft): ParcelDraft {
  return {
    ...parcel,
    products: parcel.products.map(({ productName, sampleInvoice }) => ({
      productName,
      sampleInvoice,
    })),
    senderMobileNumber:
      typeof parcel.senderMobileNumber === 'string'
        ? parcel.senderMobileNumber
        : DEFAULT_SENDER_MOBILE_NUMBER,
    receiverAddress: isReceiverAddress(parcel.receiverAddress)
      ? parcel.receiverAddress
      : {
          flatNoDoorNo: '',
          addressLine1: parcel.clientAddress,
          addressLine2: '',
          city: '',
          district: '',
          state: '',
          pinCode: '',
        },
  };
}

function isReceiverAddress(value: unknown): value is ReceiverAddress {
  if (!isObject(value)) {
    return false;
  }

  return [
    'flatNoDoorNo',
    'addressLine1',
    'addressLine2',
    'city',
    'district',
    'state',
    'pinCode',
  ].every((key) => typeof value[key] === 'string');
}

function isParcelRecord(value: unknown): value is ParcelRecord {
  return isObject(value) && typeof value['id'] === 'string' && isParcelDraft(value);
}

function isParcelProduct(value: unknown): value is ParcelProduct {
  if (!isObject(value)) {
    return false;
  }

  return (
    typeof value['productName'] === 'string' &&
    (value['sampleInvoice'] === 'Yes' || value['sampleInvoice'] === 'No')
  );
}

function hasLegacyProductQuality(value: unknown): boolean {
  return (
    isObject(value) &&
    Array.isArray(value['products']) &&
    value['products'].some(
      (product) => isObject(product) && 'quality' in product,
    )
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createParcelId(records: ParcelRecord[]): string {
  const randomId =
    typeof window.crypto.randomUUID === 'function'
      ? window.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  let id = randomId;
  let suffix = 1;
  while (records.some((record) => record.id === id)) {
    id = `${randomId}-${suffix++}`;
  }

  return id;
}
