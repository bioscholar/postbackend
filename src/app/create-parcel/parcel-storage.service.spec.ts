import { TestBed } from '@angular/core/testing';
import {
  ParcelDraft,
  ParcelStorageService,
  senderAddressWithoutCompanyName,
} from './parcel-storage.service';

const STORAGE_KEY = 'aroora.parcel-management.parcels.v1';

describe('ParcelStorageService', () => {
  let storage: ParcelStorageService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    storage = TestBed.inject(ParcelStorageService);
  });

  it('removes the sender company prefix from the address while preserving the address text', () => {
    expect(
      senderAddressWithoutCompanyName(
        'AROORA BIOTECH PRIVATE LIMITED\n\n61/2A, Attur Main Road',
      ),
    ).toBe('61/2A, Attur Main Road');
    expect(
      senderAddressWithoutCompanyName('AROORA BIOTECH PRIVATE LIMITED, Rasipuram'),
    ).toBe('Rasipuram');
  });

  it('leaves addresses without the Aroora company prefix unchanged', () => {
    const address = 'Another Company, 61/2A Attur Main Road';
    expect(senderAddressWithoutCompanyName(address)).toBe(address);
  });

  it('updates a saved parcel without changing its ID or creating a duplicate', () => {
    const saved = storage.save(createParcel());
    const updated = storage.update(saved.id, {
      ...createParcel(),
      clientName: 'Updated Recipient',
    });

    expect(updated.id).toBe(saved.id);
    expect(storage.list()).toHaveLength(1);
    expect(storage.list()[0].clientName).toBe('Updated Recipient');
  });

  it('assigns and persists an ID when reading legacy parcels', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([createParcel()]));

    const firstRead = storage.list();
    const secondRead = storage.list();

    expect(firstRead[0].id).toBeTruthy();
    expect(secondRead[0].id).toBe(firstRead[0].id);
  });

  it('migrates old combined addresses without losing their text', () => {
    const legacy = createParcel();
    const oldRecord = {
      senderAddress: legacy.senderAddress,
      clientName: legacy.clientName,
      mobileNumber: legacy.mobileNumber,
      clientAddress: legacy.clientAddress,
      products: legacy.products,
      parcelCompanyName: legacy.parcelCompanyName,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify([{ ...oldRecord, id: 'legacy-id' }]));

    const migrated = storage.list()[0];

    expect(migrated.receiverAddress).toEqual({
      flatNoDoorNo: '',
      addressLine1: oldRecord.clientAddress,
      addressLine2: '',
      city: '',
      district: '',
      state: '',
      pinCode: '',
    });
    expect(migrated.senderMobileNumber).toBe('8925444005');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')[0].receiverAddress)
      .toEqual(migrated.receiverAddress);
  });

  it('removes legacy quality data while preserving saved products', () => {
    const legacy = createParcel();
    const oldRecord = {
      ...legacy,
      id: 'legacy-quality-id',
      products: legacy.products.map((product) => ({
        ...product,
        quality: 'Legacy value',
      })),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify([oldRecord]));

    const migrated = storage.list();
    const storedProduct = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? '[]',
    )[0].products[0];

    expect(migrated[0].products).toEqual([
      { productName: 'Research Sample', sampleInvoice: 'No' },
    ]);
    expect(storedProduct).not.toHaveProperty('quality');
  });

  function createParcel(): ParcelDraft {
    return {
      senderAddress: 'AROORA BIOTECH PRIVATE LIMITED, Rasipuram',
      senderMobileNumber: '8925444005',
      clientName: 'Sample Recipient',
      mobileNumber: '9876543210',
      receiverAddress: {
        flatNoDoorNo: '4',
        addressLine1: '12 Science Road',
        addressLine2: '',
        city: 'Chennai',
        district: 'Chennai',
        state: 'Tamil Nadu',
        pinCode: '600020',
      },
      clientAddress: '12 Science Road, Chennai',
      products: [
        {
          productName: 'Research Sample',
          sampleInvoice: 'No',
        },
      ],
      parcelCompanyName: 'Express Courier',
    };
  }
});
