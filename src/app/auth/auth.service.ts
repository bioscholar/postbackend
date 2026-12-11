import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { AuthenticatedUser, isLoginResponse, LoginCredentials, LoginRequest } from './auth.models';
import { environment } from '../../environments/environment';

export const API_BASE_URL = environment.apiUrl;
export const LOGIN_API_URL = `${API_BASE_URL}/auth/login`;
export const AUTH_SESSION_STORAGE_KEY = 'aroora.auth.session.v1';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);

  readonly currentUser = signal<AuthenticatedUser | null>(this.restoreSession());

  login(credentials: LoginCredentials): Observable<AuthenticatedUser> {
    const request: LoginRequest = {
      username: credentials.identifier,
      password: credentials.password,
    };

    return this.http.post<unknown>(LOGIN_API_URL, request).pipe(
      map((response) => {
        if (!isLoginResponse(response)) {
          throw new Error('The authentication server returned an invalid response.');
        }

        return response;
      }),
      tap((user) => {
        if (isPlatformBrowser(this.platformId)) {
          window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(user));
        }
        this.currentUser.set(user);
      }),
    );
  }

  getToken(): string | null {
    return this.currentUser()?.token ?? null;
  }

  isAuthenticated(): boolean {
    return this.getToken() !== null;
  }

  isAdmin(): boolean {
    return this.currentUser()?.role === 'ADMIN';
  }

  updateProfileIdentity(name: string, email: string): void {
    const user = this.currentUser();
    if (!user) {
      return;
    }

    const updatedUser = { ...user, name, email };
    if (isPlatformBrowser(this.platformId)) {
      window.sessionStorage.setItem(
        AUTH_SESSION_STORAGE_KEY,
        JSON.stringify(updatedUser),
      );
    }
    this.currentUser.set(updatedUser);
  }

  logout(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
    this.currentUser.set(null);
  }

  private restoreSession(): AuthenticatedUser | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }

    const stored = window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!stored) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(stored);
      if (isLoginResponse(parsed)) {
        return parsed;
      }

      window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return null;
    } catch {
      window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return null;
    }
  }
}
