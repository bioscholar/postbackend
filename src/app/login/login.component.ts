import {
  Component,
  computed,
  EventEmitter,
  inject,
  Input,
  Output,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import {
  NotificationService,
  safeApiMessage,
} from '../notifications/notification.service';
import {
  applyServerFieldErrors,
  classifyApiError,
  clearServerFieldErrors,
  extractFieldErrors,
} from '../services/api-response';

export interface SignInRequest {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  @Input() isSubmitting = false;
  @Output() signInRequested = new EventEmitter<SignInRequest>();
  @Output() forgotPasswordRequested = new EventEmitter<string>();

  protected readonly requestInProgress = signal(false);
  protected readonly submitting = computed(
    () => this.isSubmitting || this.requestInProgress(),
  );
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly loginForm = this.formBuilder.nonNullable.group({
    identifier: ['', Validators.required],
    password: ['', [Validators.required, Validators.minLength(8)]],
    rememberMe: false,
  });
  protected passwordVisible = false;

  protected submit(): void {
    clearServerFieldErrors(this.loginForm);
    if (this.loginForm.invalid || this.submitting()) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const request = this.loginForm.getRawValue();
    this.requestInProgress.set(true);
    this.signInRequested.emit(request);
    this.authService
      .login({
        identifier: request.identifier.trim(),
        password: request.password,
      })
      .subscribe({
        next: (user) => {
          this.requestInProgress.set(false);
          this.notifications.success(
            'Login Successful',
            `Welcome back, ${user.name}!`,
          );
          const requestedPath = this.route.snapshot.queryParamMap.get('returnUrl');
          const destination =
            requestedPath && this.isAllowedReturnPath(requestedPath, user.role)
              ? requestedPath
              : user.role === 'ADMIN'
                ? '/parcel-reports'
                : '/create-parcel';
          void this.router.navigateByUrl(destination);
        },
        error: (error: unknown) => {
          this.requestInProgress.set(false);
          this.notifyLoginError(error);
        },
      });
  }

  protected requestPasswordReset(): void {
    this.forgotPasswordRequested.emit(this.loginForm.controls.identifier.value);
  }

  private isAllowedReturnPath(path: string, role: 'ADMIN' | 'EMPLOYEE'): boolean {
    if (!path.startsWith('/') || path.startsWith('//')) {
      return false;
    }

    const pathOnly = path.split(/[?#]/, 1)[0];
    const employeePaths = ['/create-parcel', '/parcel-history', '/profile'];
    const allowedPaths = [...employeePaths, '/parcel-reports', '/user-management', '/dashboard'];
    return role === 'ADMIN' ? allowedPaths.includes(pathOnly) : employeePaths.includes(pathOnly);
  }

  private notifyLoginError(error: unknown): void {
    const fieldErrors = extractFieldErrors(error);
    applyServerFieldErrors(this.loginForm, fieldErrors, {
      username: 'identifier',
      email: 'identifier',
    });

    if (error instanceof HttpErrorResponse && error.status === 401) {
      const responseMessage = safeApiMessage(error);
      const specificMessage =
        responseMessage && !/^unauthorized$/i.test(responseMessage)
          ? responseMessage
          : null;
      if (/disabled|inactive/i.test(specificMessage ?? '')) {
        this.notifications.error(
          'Account Disabled',
          specificMessage ?? 'Account is disabled.',
        );
      } else {
        this.notifications.error(
          'Login Failed',
          specificMessage ?? 'Invalid username or password.',
        );
      }
      return;
    }

    const classified = classifyApiError(error, 'Unexpected server error.', {
      forbiddenMessage: 'Access denied.',
    });

    if (/disabled|inactive/i.test(classified.message)) {
      this.notifications.error('Account Disabled', classified.message);
      return;
    }

    if (
      error instanceof HttpErrorResponse &&
      error.status === 400 &&
      classified.message === 'Unexpected server error.'
    ) {
      this.notifications.error(
        'Validation Error',
        'Please check the username/email and password fields.',
      );
      return;
    }

    this.notifications.error(classified.title, classified.message);
  }
}
