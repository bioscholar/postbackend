import {
  DEFAULT_SENDER_MOBILE_NUMBER,
  ParcelRecord,
} from '../create-parcel/parcel-storage.service';

export interface DemoParcel extends ParcelRecord {
  registrationDate: string;
}

const DEMO_PARCEL_SEEDS: Omit<
  DemoParcel,
  'receiverAddress' | 'senderMobileNumber'
>[] = [
  {
    id: 'DEMO-PCL-2026-001',
    registrationDate: '2026-11-26',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Aruna Research Centre',
    mobileNumber: '9000010001',
    clientAddress: '14, Green Park Road, Adyar, Chennai, Tamil Nadu – 600020.',
    products: [
      { productName: 'Microbial Culture Sample', quality: '2 × 10 mL', sampleInvoice: 'Yes' },
      { productName: 'Sterile Media', quality: '500 mL', sampleInvoice: 'No' },
    ],
    parcelCompanyName: 'Blue Dart',
  },
  {
    id: 'DEMO-PCL-2026-002',
    registrationDate: '2026-11-27',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Southern Life Sciences Lab',
    mobileNumber: '9000010002',
    clientAddress: '8, First Main Road, Anna Nagar, Madurai, Tamil Nadu – 625020.',
    products: [
      { productName: 'Enzyme Reference Sample', quality: '5 g', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'DTDC',
  },
  {
    id: 'DEMO-PCL-2026-003',
    registrationDate: '2026-11-28',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Crescent Bio Labs',
    mobileNumber: '9000010003',
    clientAddress: '22, Lake View Street, Peelamedu, Coimbatore, Tamil Nadu – 641004.',
    products: [
      { productName: 'Water Quality Sample', quality: '3 × 100 mL', sampleInvoice: 'No' },
      { productName: 'Buffer Solution', quality: '250 mL', sampleInvoice: 'No' },
      { productName: 'Control Sample', quality: '2 × 50 mL', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'Professional Couriers',
  },
  {
    id: 'DEMO-PCL-2026-004',
    registrationDate: '2026-11-30',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Veda Clinical Research',
    mobileNumber: '9000010004',
    clientAddress: '5, Hospital Road, Tiruchirappalli, Tamil Nadu – 620018.',
    products: [
      { productName: 'Cell Culture Reagent', quality: '100 mL', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'India Post',
  },
  {
    id: 'DEMO-PCL-2026-005',
    registrationDate: '2026-12-01',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Nila Agricultural Institute',
    mobileNumber: '9000010005',
    clientAddress: '31, University Road, Salem, Tamil Nadu – 636011.',
    products: [
      { productName: 'Soil Microbiology Kit', quality: '1 kit', sampleInvoice: 'Yes' },
      { productName: 'Reference Culture', quality: '1 vial', sampleInvoice: 'No' },
    ],
    parcelCompanyName: 'Delhivery',
  },
  {
    id: 'DEMO-PCL-2026-006',
    registrationDate: '2026-12-02',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Meridian Diagnostics',
    mobileNumber: '9000010006',
    clientAddress: '17, Bazaar Street, Erode, Tamil Nadu – 638001.',
    products: [
      { productName: 'Diagnostic Control Set', quality: '3 vials', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'Blue Dart',
  },
  {
    id: 'DEMO-PCL-2026-007',
    registrationDate: '2026-12-03',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Thamarai University Lab',
    mobileNumber: '9000010007',
    clientAddress: '2, College Road, Thanjavur, Tamil Nadu – 613005.',
    products: [
      { productName: 'Plant Tissue Sample', quality: '4 × 20 g', sampleInvoice: 'No' },
      { productName: 'Nutrient Medium', quality: '1 L', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'DTDC',
  },
  {
    id: 'DEMO-PCL-2026-008',
    registrationDate: '2026-12-04',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'East Coast Biotech Unit',
    mobileNumber: '9000010008',
    clientAddress: '44, Beach Road, Puducherry – 605001.',
    products: [
      { productName: 'Protein Assay Sample', quality: '10 mL', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'Professional Couriers',
  },
  {
    id: 'DEMO-PCL-2026-009',
    registrationDate: '2026-12-05',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Pioneer Food Testing Lab',
    mobileNumber: '9000010009',
    clientAddress: '9, Market Road, Tiruppur, Tamil Nadu – 641601.',
    products: [
      { productName: 'Food Microbiology Panel', quality: '6 samples', sampleInvoice: 'Yes' },
      { productName: 'Sterility Control', quality: '2 vials', sampleInvoice: 'No' },
      { productName: 'Sample Collection Tubes', quality: '12 pieces', sampleInvoice: 'No' },
    ],
    parcelCompanyName: 'India Post',
  },
  {
    id: 'DEMO-PCL-2026-010',
    registrationDate: '2026-12-06',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Aster Environmental Research',
    mobileNumber: '9000010010',
    clientAddress: '6, Ring Road, Vellore, Tamil Nadu – 632004.',
    products: [
      { productName: 'Groundwater Analysis Set', quality: '4 × 250 mL', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'Delhivery',
  },
  {
    id: 'DEMO-PCL-2026-011',
    registrationDate: '2026-12-08',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Kaveri Molecular Sciences',
    mobileNumber: '9000010011',
    clientAddress: '27, New Town Road, Dindigul, Tamil Nadu – 624001.',
    products: [
      { productName: 'DNA Extraction Reagent', quality: '50 mL', sampleInvoice: 'Yes' },
      { productName: 'Molecular Grade Water', quality: '100 mL', sampleInvoice: 'No' },
    ],
    parcelCompanyName: 'Blue Dart',
  },
  {
    id: 'DEMO-PCL-2026-012',
    registrationDate: '2026-12-09',
    senderAddress: 'AROORA BIOTECH PRIVATE LIMITED\n61/2A, Attur Main Road, Namagiripettai, Rasipuram, Tamil Nadu – 637406.',
    clientName: 'Evergreen Pharma Research',
    mobileNumber: '9000010012',
    clientAddress: '11, Industrial Estate Road, Hosur, Tamil Nadu – 635109.',
    products: [
      { productName: 'Stability Test Sample', quality: '3 × 25 g', sampleInvoice: 'Yes' },
    ],
    parcelCompanyName: 'DTDC',
  },
];

export const DEMO_PARCELS: DemoParcel[] = DEMO_PARCEL_SEEDS.map((parcel) => ({
  ...parcel,
  senderMobileNumber: DEFAULT_SENDER_MOBILE_NUMBER,
  receiverAddress: {
    flatNoDoorNo: '',
    addressLine1: parcel.clientAddress,
    addressLine2: '',
    city: '',
    district: '',
    state: '',
    pinCode: '',
  },
}));
