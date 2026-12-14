import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../auth/auth.service';
import { ApiMutationResult, extractSuccessMessage } from './api-response';
import {
  ChangePasswordRequest,
  parseProfile,
  Profile,
  UpdateProfileRequest,
} from './profile.models';

export const PROFILE_API_URL = `${API_BASE_URL}/profile`;

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  getProfile(): Observable<Profile> {
    return this.http
      .get<unknown>(PROFILE_API_URL)
      .pipe(map(parseProfile));
  }

  updateProfile(request: UpdateProfileRequest): Observable<ApiMutationResult> {
    return this.http
      .put<unknown>(PROFILE_API_URL, request)
      .pipe(map((response) => ({ message: extractSuccessMessage(response) })));
  }

  changePassword(request: ChangePasswordRequest): Observable<ApiMutationResult> {
    return this.http
      .patch<unknown>(`${PROFILE_API_URL}/change-password`, request)
      .pipe(map((response) => ({ message: extractSuccessMessage(response) })));
  }
}
