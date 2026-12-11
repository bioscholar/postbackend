export interface Employee {
  id: number | string;
  name: string;
  username: string;
  email: string;
  mobileNumber: string;
  role: string;
  active: boolean;
  createdAt: string | null;
}

export interface CreateEmployeeRequest {
  name: string;
  username: string;
  email: string;
  mobileNumber: string;
  password: string;
  confirmPassword: string;
  active: boolean;
}

export interface UpdateEmployeeRequest {
  name: string;
  username: string;
  email: string;
  mobileNumber: string;
}

export function parseEmployee(value: unknown): Employee {
  if (typeof value !== 'object' || value === null) {
    throw new Error('The employee API returned an invalid response.');
  }

  const record = value as Record<string, unknown>;
  const id = record['id'];
  const createdAt = record['createdAt'];
  if (
    (typeof id !== 'number' && typeof id !== 'string') ||
    (typeof id === 'string' && id.trim().length === 0) ||
    typeof record['name'] !== 'string' ||
    typeof record['username'] !== 'string' ||
    typeof record['email'] !== 'string' ||
    typeof record['mobileNumber'] !== 'string' ||
    typeof record['role'] !== 'string' ||
    typeof record['active'] !== 'boolean' ||
    (createdAt !== undefined && createdAt !== null && typeof createdAt !== 'string')
  ) {
    throw new Error('The employee API returned an invalid response.');
  }

  return {
    id,
    name: record['name'],
    username: record['username'],
    email: record['email'],
    mobileNumber: record['mobileNumber'],
    role: record['role'],
    active: record['active'],
    createdAt: typeof createdAt === 'string' ? createdAt : null,
  };
}

export function parseEmployeeList(value: unknown): Employee[] {
  const records = Array.isArray(value)
    ? value
    : typeof value === 'object' && value !== null && 'data' in value
      ? (value as { data?: unknown }).data
      : null;

  if (!Array.isArray(records)) {
    throw new Error('The employee list API returned an invalid response.');
  }

  return records.map(parseEmployee);
}
