export interface Profile {
  id: number | string;
  name: string;
  username: string;
  email: string;
  mobileNumber: string;
  companyName: string | null;
  role: string;
  active: boolean;
  createdAt: string;
}

export interface UpdateProfileRequest {
  name: string;
  username: string;
  email: string;
  mobileNumber: string;
  companyName: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export function parseProfile(value: unknown): Profile {
  const record = unwrapProfile(value);
  const id = record['id'];
  const companyName = record['companyName'] ?? record['company'] ?? null;

  if (
    (typeof id !== 'number' &&
      !(typeof id === 'string' && id.trim().length > 0)) ||
    typeof record['name'] !== 'string' ||
    typeof record['username'] !== 'string' ||
    typeof record['email'] !== 'string' ||
    typeof record['mobileNumber'] !== 'string' ||
    typeof record['role'] !== 'string' ||
    typeof record['active'] !== 'boolean' ||
    typeof record['createdAt'] !== 'string' ||
    (companyName !== null && typeof companyName !== 'string')
  ) {
    throw new Error('The profile API returned an invalid response.');
  }

  return {
    id,
    name: record['name'],
    username: record['username'],
    email: record['email'],
    mobileNumber: record['mobileNumber'],
    companyName,
    role: record['role'],
    active: record['active'],
    createdAt: record['createdAt'],
  };
}

function unwrapProfile(value: unknown): Record<string, unknown> {
  let current = value;
  while (
    typeof current === 'object' &&
    current !== null &&
    !Array.isArray(current) &&
    'data' in current
  ) {
    current = (current as Record<string, unknown>)['data'];
  }

  if (
    typeof current !== 'object' ||
    current === null ||
    Array.isArray(current)
  ) {
    throw new Error('The profile API returned an invalid response.');
  }

  return current as Record<string, unknown>;
}
