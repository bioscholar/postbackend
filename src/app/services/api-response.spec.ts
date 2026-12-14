import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import { TimeoutError } from 'rxjs';
import { safeApiMessage } from '../notifications/notification.service';
import {
  applyServerFieldErrors,
  classifyApiError,
  extractFieldErrors,
  extractSuccessMessage,
  resolveBlobApiError,
} from './api-response';

describe('api-response helpers', () => {
  it('extracts backend success messages and falls back safely for empty responses', () => {
    expect(extractSuccessMessage({ message: 'Parcel updated successfully.' })).toBe(
      'Parcel updated successfully.',
    );
    expect(extractSuccessMessage({ data: { message: 'Employee activated.' } })).toBe(
      'Employee activated.',
    );
    expect(extractSuccessMessage(null)).toBeNull();
    expect(extractSuccessMessage(undefined)).toBeNull();
    expect(extractSuccessMessage({})).toBeNull();
  });

  it('safely extracts plain-text, JSON-string, and password-related API messages while blocking leaks', () => {
    expect(
      safeApiMessage(
        new HttpErrorResponse({
          status: 400,
          error: { message: 'Current password is incorrect.' },
        }),
      ),
    ).toBe('Current password is incorrect.');

    expect(
      safeApiMessage(
        new HttpErrorResponse({
          status: 404,
          error: JSON.stringify({ message: 'Parcel record was not found.' }),
        }),
      ),
    ).toBe('Parcel record was not found.');

    expect(
      safeApiMessage(
        new HttpErrorResponse({
          status: 500,
          error: { message: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def' },
        }),
      ),
    ).toBeNull();
  });

  it('classifies HTTP 400, 401, 403, 404, 500, network, and timeout errors accurately', () => {
    expect(
      classifyApiError(
        new HttpErrorResponse({ status: 400, error: { message: 'PIN code is invalid.' } }),
        'Fallback',
      ),
    ).toEqual({
      title: 'Validation Error',
      message: 'PIN code is invalid.',
      isUnauthorized: false,
    });

    expect(
      classifyApiError(
        new HttpErrorResponse({ status: 401, error: { message: 'Unauthorized' } }),
        'Fallback',
      ),
    ).toEqual({
      title: 'Session Expired',
      message: 'Session expired. Please log in again.',
      isUnauthorized: true,
    });

    expect(
      classifyApiError(
        new HttpErrorResponse({ status: 403, error: { message: 'Admin role required.' } }),
        'Fallback',
      ),
    ).toEqual({
      title: 'Access Denied',
      message: 'Admin role required.',
      isUnauthorized: false,
    });

    expect(
      classifyApiError(
        new HttpErrorResponse({ status: 404, error: { message: 'Not Found' } }),
        'Fallback',
        { notFoundMessage: 'Parcel not found.' },
      ),
    ).toEqual({
      title: 'Not Found',
      message: 'Parcel not found.',
      isUnauthorized: false,
    });

    expect(
      classifyApiError(
        new HttpErrorResponse({
          status: 500,
          error: { message: 'NullPointerException at Service.java:42' },
        }),
        'Fallback',
      ),
    ).toEqual({
      title: 'Server Error',
      message: 'Unexpected server error.',
      isUnauthorized: false,
    });

    expect(
      classifyApiError(new HttpErrorResponse({ status: 0 }), 'Fallback'),
    ).toEqual({
      title: 'Connection Failed',
      message: 'Backend server connection failed.',
      isUnauthorized: false,
    });

    expect(classifyApiError(new TimeoutError(), 'Fallback')).toEqual({
      title: 'Request Timed Out',
      message: 'The server took too long to respond. Please try again.',
      isUnauthorized: false,
    });
  });

  it('extracts and applies server field validation errors onto Angular form controls', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        errors: [
          { field: 'email', defaultMessage: 'Email is already registered.' },
          { field: 'pinCode', defaultMessage: 'PIN code must be 6 digits.' },
        ],
      },
    });
    const fieldErrors = extractFieldErrors(error);
    expect(fieldErrors).toEqual({
      email: 'Email is already registered.',
      pinCode: 'PIN code must be 6 digits.',
    });

    const form = new FormGroup({
      userEmail: new FormControl(''),
      receiverAddress: new FormGroup({
        pinCode: new FormControl(''),
      }),
    });

    const applied = applyServerFieldErrors(form, fieldErrors, {
      email: 'userEmail',
      pinCode: 'receiverAddress.pinCode',
    });
    expect(applied).toBe(true);
    expect(form.controls.userEmail.getError('server')).toBe(
      'Email is already registered.',
    );
    expect(form.controls.receiverAddress.controls.pinCode.getError('server')).toBe(
      'PIN code must be 6 digits.',
    );
  });

  it('unwraps JSON error messages returned inside Blob error responses', async () => {
    const blobError = new HttpErrorResponse({
      status: 400,
      statusText: 'Bad Request',
      error: new Blob([JSON.stringify({ message: 'No parcels found for export.' })], {
        type: 'application/json',
      }),
    });

    const resolved = await resolveBlobApiError(blobError);
    expect(safeApiMessage(resolved)).toBe('No parcels found for export.');
  });
});
