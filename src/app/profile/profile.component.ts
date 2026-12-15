import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { NotificationService } from '../notifications/notification.service';
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component';
import {
  applyServerFieldErrors,
  classifyApiError,
  clearServerFieldErrors,
  extractFieldErrors,
} from '../services/api-response';
import { Profile } from '../services/profile.models';
import { ProfileService } from '../services/profile.service';
import { handleProfileApiError } from './profile-api-error';

@Component({
  selector: 'app-profile',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, ProfileMenuComponent],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss'],
})
export class ProfileComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly profileService = inject(ProfileService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthService);

  protected readonly profile = signal<Profile | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly changingPassword = signal(false);
  protected readonly loadError = signal('');
  protected readonly statusMessage = signal('');
  protected readonly showPasswords = signal(false);
  protected sidebarOpen = true;
  protected isEditing = false;
  private hasShownLoadedNotification = false;

  protected readonly profileForm = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    username: [
      '',
      [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]+$/)],
    ],
    email: ['', [Validators.required, Validators.email]],
    mobileNumber: [
      '',
      [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)],
    ],
    companyName: ['', Validators.maxLength(120)],
  });

  protected readonly passwordForm = this.formBuilder.nonNullable.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  ngOnInit(): void {
    this.loadProfile();
  }

  protected get initials(): string {
    return (this.profile()?.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  protected toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  protected togglePasswordVisibility(): void {
    this.showPasswords.update((visible) => !visible);
  }

  protected displayRole(role: string): string {
    if (role.toUpperCase() === 'ADMIN') {
      return 'Administrator';
    }
    if (role.toUpperCase() === 'EMPLOYEE') {
      return 'Employee';
    }
    return role;
  }

  protected beginEditing(): void {
    const profile = this.profile();
    if (!profile || this.saving()) {
      return;
    }
    this.profileForm.reset({
      name: profile.name,
      username: profile.username,
      email: profile.email,
      mobileNumber: profile.mobileNumber,
      companyName: profile.companyName ?? '',
    });
    this.statusMessage.set('');
    this.isEditing = true;
  }

  protected cancelEditing(): void {
    if (this.saving()) {
      return;
    }
    this.isEditing = false;
    this.profileForm.reset();
    this.statusMessage.set('');
  }

  protected onEditOverlayClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.cancelEditing();
    }
  }

  protected saveChanges(): void {
    if (this.saving() || !this.profile()) {
      return;
    }

    clearServerFieldErrors(this.profileForm);
    this.profileForm.markAllAsTouched();
    if (this.profileForm.invalid) {
      return;
    }

    const values = this.profileForm.getRawValue();
    this.saving.set(true);
    this.profileService
      .updateProfile({
        name: values.name.trim(),
        username: values.username.trim(),
        email: values.email.trim(),
        mobileNumber: values.mobileNumber.trim(),
        companyName: values.companyName.trim(),
      })
      .subscribe({
        next: (result) => {
          const message = result.message ?? 'Profile updated successfully.';
          this.saving.set(false);
          this.isEditing = false;
          this.statusMessage.set(message);
          this.notifications.success('Profile Updated', message);
          this.loadProfile();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.handleApiError(error, 'Failed to update profile.', 'profile');
        },
      });
  }

  protected changePassword(): void {
    if (this.changingPassword()) {
      return;
    }

    clearServerFieldErrors(this.passwordForm);
    this.passwordForm.markAllAsTouched();
    if (this.passwordForm.hasError('passwordMismatch')) {
      this.notifications.error(
        'Password Error',
        'New passwords do not match.',
      );
      return;
    }
    if (this.passwordForm.invalid) {
      return;
    }

    this.changingPassword.set(true);
    this.profileService
      .changePassword(this.passwordForm.getRawValue())
      .subscribe({
        next: (result) => {
          const message = result.message ?? 'Password changed successfully.';
          this.changingPassword.set(false);
          this.passwordForm.reset();
          this.statusMessage.set(message);
          this.notifications.success('Password Changed', message);
        },
        error: (error: unknown) => {
          this.changingPassword.set(false);
          this.handleApiError(
            error,
            'Failed to change password.',
            'password',
          );
        },
      });
  }

  protected retryLoad(): void {
    this.loadProfile();
  }

  private loadProfile(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.profileService.getProfile().subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.auth.updateProfileIdentity(profile.name, profile.email);
        this.loading.set(false);
        if (this.route.snapshot.queryParamMap.get('editProfile') === 'true') {
          this.beginEditing();
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { editProfile: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        }
        if (!this.hasShownLoadedNotification) {
          this.hasShownLoadedNotification = true;
          this.notifications.success(
            'Profile Loaded',
            'Profile loaded successfully.',
          );
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const errorMessage = this.handleApiError(
          error,
          'Failed to load profile.',
          'profile',
        );
        this.loadError.set(errorMessage);
      },
    });
  }

  private handleApiError(
    error: unknown,
    fallback: string,
    operation: 'profile' | 'password',
  ): string {
    if (
      handleProfileApiError(error, this.auth, this.router, this.notifications)
    ) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        return 'Session expired. Please log in again.';
      }
      return 'Access denied.';
    }

    const fieldErrors = extractFieldErrors(error);
    applyServerFieldErrors(
      operation === 'profile' ? this.profileForm : this.passwordForm,
      fieldErrors,
    );

    const classified = classifyApiError(error, fallback, {
      notFoundMessage: 'Profile could not be found.',
      requestFailedTitle:
        operation === 'profile' ? 'Profile Request Failed' : 'Password Change Failed',
    });

    const responseMessage = readBackendMessage(error) ?? classified.message;
    const normalizedMessage = responseMessage.toLowerCase();
    if (
      /username.{0,30}(already exists|exists|taken|duplicate)|duplicate.{0,30}username/.test(
        normalizedMessage,
      )
    ) {
      const msg = 'Username already exists.';
      this.notifications.error('Username Already Exists', msg);
      return msg;
    }
    if (
      /email.{0,30}(already exists|exists|taken|duplicate)|duplicate.{0,30}email/.test(
        normalizedMessage,
      )
    ) {
      const msg = 'Email already exists.';
      this.notifications.error('Email Already Exists', msg);
      return msg;
    }
    if (
      operation === 'password' &&
      /current.{0,30}password|password.{0,30}current/.test(normalizedMessage)
    ) {
      const msg = 'Current password is incorrect.';
      this.notifications.error('Invalid Current Password', msg);
      return msg;
    }

    this.notifications.error(classified.title, classified.message);
    return classified.message;
  }
}

function passwordsMatch(control: AbstractControl): ValidationErrors | null {
  const newPassword: unknown = control.get('newPassword')?.value;
  const confirmPassword: unknown = control.get('confirmPassword')?.value;
  return typeof newPassword === 'string' &&
    typeof confirmPassword === 'string' &&
    confirmPassword.length > 0 &&
    newPassword !== confirmPassword
    ? { passwordMismatch: true }
    : null;
}

function readBackendMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }

  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null) {
    return null;
  }

  const record = body as Record<string, unknown>;
  const message = record['message'] ?? record['detail'];
  return typeof message === 'string' ? message : null;
}
