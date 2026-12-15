import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import {
  DEFAULT_SENDER_MOBILE_NUMBER,
  ParcelDraft,
  ReceiverAddress,
} from '../create-parcel/parcel-storage.service';
import { DemoParcel, DEMO_PARCELS } from './parcel-history-demo-data';

const DEMO_STORAGE_KEY = 'aroora.parcel-management.demo-parcels.v1';

@Injectable({ providedIn: 'root' })
export class ParcelHistoryDemoStorageService {
  private readonly platformId = inject(PLATFORM_ID);

  list(): DemoParcel[] {
    if (!isPlatformBrowser(this.platformId)) {
      return [];
    }

    const saved = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (saved === null) {
      this.write(DEMO_PARCELS);
      return cloneParcels(DEMO_PARCELS);
    }

    const records = parseParcels(saved);
    if (JSON.stringify(records) !== saved) {
      this.write(records);
    }
    return records;
  }

  update(id: string, parcel: ParcelDraft): DemoParcel {
    const records = this.readBrowserRecords();
    const index = records.findIndex((record) => record.id === id);
    if (index === -1) {
      throw new Error('The selected demo parcel could not be found.');
    }

    const updated: DemoParcel = {
      ...parcel,
      id,
      registrationDate: records[index].registrationDate,
    };
    records[index] = updated;
    this.write(records);
    return updated;
  }

  removeAll(): void {
    this.write([]);
  }

  restore(): DemoParcel[] {
    this.write(DEMO_PARCELS);
    return cloneParcels(DEMO_PARCELS);
  }

  private readBrowserRecords(): DemoParcel[] {
    if (!isPlatformBrowser(this.platformId)) {
      throw new Error('Demo parcel records can only be updated in a browser.');
    }

    const saved = window.localStorage.getItem(DEMO_STORAGE_KEY);
    return saved === null ? this.list() : parseParcels(saved);
  }

  private write(records: DemoParcel[]): void {
    if (!isPlatformBrowser(this.platformId)) {
      throw new Error('Demo parcel records can only be changed in a browser.');
    }

    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(records));
  }
}

function parseParcels(saved: string): DemoParcel[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(saved);
  } catch {
    throw new Error('Demo parcel records could not be read.');
  }

  if (!Array.isArray(parsed) || !parsed.every(isDemoParcel)) {
    throw new Error('Demo parcel records have an invalid format.');
  }

  return parsed.map((record) =>
    ({
      ...record,
      products: record.products.map(({ productName, sampleInvoice }) => ({
        productName,
        sampleInvoice,
      })),
      senderMobileNumber:
        typeof record.senderMobileNumber === 'string'
          ? record.senderMobileNumber
          : DEFAULT_SENDER_MOBILE_NUMBER,
      receiverAddress: isReceiverAddress(record.receiverAddress)
        ? record.receiverAddress
        : legacyReceiverAddress(record.clientAddress),
    }),
  );
}

function isDemoParcel(value: unknown): value is DemoParcel {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    typeof record['id'] === 'string' &&
    record['id'].startsWith('DEMO-PCL-') &&
    typeof record['registrationDate'] === 'string' &&
    typeof record['senderAddress'] === 'string' &&
    (record['senderMobileNumber'] === undefined ||
      typeof record['senderMobileNumber'] === 'string') &&
    typeof record['clientName'] === 'string' &&
    typeof record['mobileNumber'] === 'string' &&
    (record['receiverAddress'] === undefined ||
      isReceiverAddress(record['receiverAddress'])) &&
    typeof record['clientAddress'] === 'string' &&
    typeof record['parcelCompanyName'] === 'string' &&
    Array.isArray(record['products']) &&
    record['products'].every(isDemoProduct)
  );
}

function isReceiverAddress(value: unknown): value is ReceiverAddress {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const address = value as Record<string, unknown>;
  return [
    'flatNoDoorNo',
    'addressLine1',
    'addressLine2',
    'city',
    'district',
    'state',
    'pinCode',
  ].every((key) => typeof address[key] === 'string');
}

function legacyReceiverAddress(clientAddress: string): ReceiverAddress {
  return {
    flatNoDoorNo: '',
    addressLine1: clientAddress,
    addressLine2: '',
    city: '',
    district: '',
    state: '',
    pinCode: '',
  };
}

function isDemoProduct(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const product = value as Record<string, unknown>;
  return (
    typeof product['productName'] === 'string' &&
    (product['sampleInvoice'] === 'Yes' || product['sampleInvoice'] === 'No')
  );
}

function cloneParcels(records: DemoParcel[]): DemoParcel[] {
  return records.map((record) => ({
    ...record,
    products: record.products.map((product) => ({ ...product })),
  }));
}
