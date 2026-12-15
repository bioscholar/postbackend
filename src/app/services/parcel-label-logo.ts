export const PARCEL_LABEL_LOGOS = [
  {
    id: 'full',
    label: 'Aroora Full Logo',
    src: '/aroora-logo.png',
    variant: 'square',
  },
  {
    id: 'wordmark',
    label: 'Aroora Wordmark',
    src: '/aroora-logo.webp',
    variant: 'wordmark',
  },
  {
    id: 'symbol',
    label: 'Aroora Symbol',
    src: '/aroora-favicon.png',
    variant: 'square',
  },
] as const;

export type ParcelLabelLogoId = (typeof PARCEL_LABEL_LOGOS)[number]['id'];
export type ParcelLabelLogo = (typeof PARCEL_LABEL_LOGOS)[number];

export function isParcelLabelLogoId(value: unknown): value is ParcelLabelLogoId {
  return PARCEL_LABEL_LOGOS.some((logo) => logo.id === value);
}

export function getParcelLabelLogo(id: ParcelLabelLogoId): ParcelLabelLogo {
  return PARCEL_LABEL_LOGOS.find((logo) => logo.id === id) ?? PARCEL_LABEL_LOGOS[0];
}
