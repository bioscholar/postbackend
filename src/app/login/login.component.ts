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
    if (!(error instanceof HttpErrorResponse)) {
      this.notifications.error('Sign In Failed', 'Unexpected server error.');
      return;
    }

    const responseMessage = safeApiMessage(error);
    const specificMessage =
      responseMessage &&
      !/^(bad request|unauthorized|forbidden|internal server error)$/i.test(
        responseMessage,
      )
        ? responseMessage
        : null;
    if (/disabled|inactive/i.test(specificMessage ?? '')) {
      this.notifications.error(
        'Account Disabled',
        specificMessage ?? 'Account is disabled.',
      );
    } else if (error.status === 0) {
      this.notifications.error(
        'Connection Failed',
        'Backend server connection failed.',
      );
    } else if (error.status === 401) {
      this.notifications.error(
        'Login Failed',
        specificMessage ?? 'Invalid username or password.',
      );
    } else if (error.status === 403) {
      this.notifications.error(
        'Access Denied',
        specificMessage ?? 'Access denied.',
      );
    } else if (error.status === 400) {
      this.notifications.error(
        'Validation Error',
        specificMessage ?? 'Please check the username/email and password fields.',
      );
    } else {
      this.notifications.error(
        'Server Error',
        specificMessage ?? 'Unexpected server error.',
      );
    }
  }
}
