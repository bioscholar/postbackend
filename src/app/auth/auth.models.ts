export type UserRole = 'ADMIN' | 'EMPLOYEE';

export interface LoginResponse {
  token: string;
  tokenType: 'Bearer';
  userId: number;
  name: string;
  email: string;
  role: UserRole;
  message: string;
}

export type AuthenticatedUser = LoginResponse;

export interface LoginCredentials {
  identifier: string;
  password: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export function isLoginResponse(value: unknown): value is LoginResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const response = value as Record<string, unknown>;
  return (
    typeof response['token'] === 'string' &&
    response['token'].length > 0 &&
    response['tokenType'] === 'Bearer' &&
    typeof response['userId'] === 'number' &&
    typeof response['name'] === 'string' &&
    typeof response['email'] === 'string' &&
    (response['role'] === 'ADMIN' || response['role'] === 'EMPLOYEE') &&
    typeof response['message'] === 'string'
  );
}
