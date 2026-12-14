import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormArray, FormGroup } from '@angular/forms';
import { TimeoutError } from 'rxjs';
import { safeApiMessage, safeMessageText } from '../notifications/notification.service';

export interface ApiMutationResult {
  message: string | null;
}

export interface ClassifiedApiError {
  title: string;
  message: string;
  isUnauthorized: boolean;
}

export interface ClassifyApiErrorContext {
  unauthorizedMessage?: string;
  forbiddenMessage?: string;
  notFoundMessage?: string;
  validationTitle?: string;
  requestFailedTitle?: string;
}

export function extractSuccessMessage(value: unknown): string | null {
  if (typeof value === 'string') {
    return safeMessageText(value);
  }
  if (!isObject(value)) {
    return null;
  }

  const direct = safeMessageText(value['message']);
  if (direct) {
    return direct;
  }

  const nested = value['data'];
  if (isObject(nested)) {
    return safeMessageText(nested['message']);
  }

  return null;
}

export function extractFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof HttpErrorResponse) || !isObject(error.error)) {
    return {};
  }

  const record = error.error;
  const rawErrors =
    record['errors'] ?? record['fieldErrors'] ?? record['validationErrors'];
  const result: Record<string, string> = {};

  if (Array.isArray(rawErrors)) {
    for (const item of rawErrors) {
      if (!isObject(item)) {
        continue;
      }
      const field =
        typeof item['field'] === 'string'
          ? item['field'].trim()
          : typeof item['name'] === 'string'
            ? item['name'].trim()
            : '';
      const message = safeMessageText(item['defaultMessage'] ?? item['message']);
      if (field && message && !result[field]) {
        result[field] = message;
      }
    }
    return result;
  }

  if (isObject(rawErrors)) {
    for (const [field, value] of Object.entries(rawErrors)) {
      const candidate = Array.isArray(value) ? value[0] : value;
      const message = safeMessageText(
        isObject(candidate) ? (candidate['defaultMessage'] ?? candidate['message']) : candidate,
      );
      if (field.trim() && message) {
        result[field.trim()] = message;
      }
    }
  }

  return result;
}

export function clearServerFieldErrors(control: AbstractControl): void {
  if (control.hasError('server')) {
    const errors = { ...(control.errors ?? {}) };
    delete errors['server'];
    control.setErrors(Object.keys(errors).length > 0 ? errors : null, {
      emitEvent: false,
    });
  }

  if (control instanceof FormGroup || control instanceof FormArray) {
    for (const child of Object.values(control.controls)) {
      clearServerFieldErrors(child);
    }
  }
}

export function applyServerFieldErrors(
  form: FormGroup,
  fieldErrors: Record<string, string>,
  fieldMap: Record<string, string> = {},
): boolean {
  let applied = false;
  for (const [rawField, message] of Object.entries(fieldErrors)) {
    const mappedPath = fieldMap[rawField] ?? rawField;
    const control = findControl(form, mappedPath);
    if (!control) {
      continue;
    }

    control.setErrors({ ...(control.errors ?? {}), server: message });
    control.markAsTouched();
    applied = true;
  }
  return applied;
}

export function classifyApiError(
  error: unknown,
  fallbackMessage: string,
  context: ClassifyApiErrorContext = {},
): ClassifiedApiError {
  if (isTimeoutError(error)) {
    return {
      title: 'Request Timed Out',
      message: 'The server took too long to respond. Please try again.',
      isUnauthorized: false,
    };
  }

  if (!(error instanceof HttpErrorResponse)) {
    return {
      title: context.requestFailedTitle ?? 'Unexpected Error',
      message: fallbackMessage,
      isUnauthorized: false,
    };
  }

  if (error.status === 0) {
    return {
      title: 'Connection Failed',
      message: 'Backend server connection failed.',
      isUnauthorized: false,
    };
  }

  const responseMessage = safeApiMessage(error);
  const specificMessage =
    responseMessage && !isGenericStatusText(responseMessage)
      ? responseMessage
      : null;

  if (error.status === 401) {
    return {
      title: 'Session Expired',
      message:
        context.unauthorizedMessage ?? 'Session expired. Please log in again.',
      isUnauthorized: true,
    };
  }

  if (error.status === 403) {
    return {
      title: 'Access Denied',
      message: specificMessage ?? context.forbiddenMessage ?? 'Access denied.',
      isUnauthorized: false,
    };
  }

  if (error.status === 404) {
    return {
      title: 'Not Found',
      message:
        specificMessage ??
        context.notFoundMessage ??
        'The requested resource was not found.',
      isUnauthorized: false,
    };
  }

  if (error.status === 408 || error.status === 504) {
    return {
      title: 'Request Timed Out',
      message:
        specificMessage ?? 'The server took too long to respond. Please try again.',
      isUnauthorized: false,
    };
  }

  if (error.status === 400 || error.status === 422) {
    return {
      title: context.validationTitle ?? 'Validation Error',
      message: specificMessage ?? fallbackMessage,
      isUnauthorized: false,
    };
  }

  if (error.status === 409) {
    return {
      title: 'Conflict',
      message: specificMessage ?? fallbackMessage,
      isUnauthorized: false,
    };
  }

  if (error.status >= 500) {
    return {
      title: 'Server Error',
      message: specificMessage ?? 'Unexpected server error.',
      isUnauthorized: false,
    };
  }

  return {
    title: context.requestFailedTitle ?? 'Request Failed',
    message: specificMessage ?? fallbackMessage,
    isUnauthorized: false,
  };
}

export async function resolveBlobApiError(error: unknown): Promise<unknown> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) {
    return error;
  }

  let parsedBody: unknown = null;
  try {
    const text = (await error.error.text()).trim();
    if (text.length > 0) {
      try {
        parsedBody = JSON.parse(text) as unknown;
      } catch {
        parsedBody = text;
      }
    }
  } catch {
    parsedBody = null;
  }

  return new HttpErrorResponse({
    error: parsedBody,
    headers: error.headers,
    status: error.status,
    statusText: error.statusText,
    url: error.url ?? undefined,
  });
}

function findControl(form: FormGroup, path: string): AbstractControl | null {
  return form.get(path) ?? form.get(path.split('.'));
}

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof TimeoutError ||
    (typeof error === 'object' &&
      error !== null &&
      (error as { name?: unknown }).name === 'TimeoutError')
  );
}

function isGenericStatusText(message: string): boolean {
  return /^(bad request|unauthorized|forbidden|not found|conflict|internal server error|service unavailable|gateway timeout)$/i.test(
    message,
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
