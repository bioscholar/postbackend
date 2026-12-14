import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component';
import { NotificationService } from '../notifications/notification.service';
import {
  applyServerFieldErrors,
  classifyApiError,
  clearServerFieldErrors,
  extractFieldErrors,
} from '../services/api-response';
import { CreateEmployeeRequest, Employee } from './employee.models';
import { EmployeeService } from './employee.service';

@Component({
  selector: 'app-user-management',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, ProfileMenuComponent],
  templateUrl: './user-management.component.html',
  styleUrls: ['./user-management.component.scss'],
})
export class UserManagementComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly employeeService = inject(EmployeeService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  protected sidebarOpen = true;
  protected readonly users = signal<Employee[]>([]);
  protected readonly listLoading = signal(true);
  protected readonly listError = signal('');
  protected readonly saving = signal(false);
  protected readonly viewLoadingId = signal<Employee['id'] | null>(null);
  protected readonly statusUpdatingId = signal<Employee['id'] | null>(null);
  protected readonly selectedUser = signal<Employee | null>(null);
  protected editingUserId: Employee['id'] | null = null;
  protected formOpen = false;
  protected formError = '';
  protected statusMessage = '';
  protected passwordMismatch = false;

  protected readonly userForm = this.formBuilder.nonNullable.group({
    fullName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    mobileNumber: ['', [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)]],
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]+$/)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required],
    active: true,
  });

  ngOnInit(): void {
    this.loadEmployees();
  }

  protected toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  protected startCreateEmployee(): void {
    this.editingUserId = null;
    this.selectedUser.set(null);
    this.resetForm();
    this.formOpen = true;
    this.statusMessage = '';
  }

  protected viewUser(user: Employee): void {
    if (this.viewLoadingId() !== null) {
      return;
    }

    this.selectedUser.set(null);
    this.formOpen = false;
    this.viewLoadingId.set(user.id);
    this.employeeService.getEmployee(user.id).subscribe({
      next: (employee) => {
        this.viewLoadingId.set(null);
        this.selectedUser.set(employee);
      },
      error: (error: unknown) => {
        this.viewLoadingId.set(null);
        this.handleApiError(error, 'Failed to load employee details.');
      },
    });
  }

  protected editUser(user: Employee): void {
    if (this.saving()) {
      return;
    }

    this.selectedUser.set(null);
    this.editingUserId = user.id;
    this.userForm.reset({
      fullName: user.name,
      email: user.email,
      mobileNumber: user.mobileNumber,
      username: user.username,
      password: '',
      confirmPassword: '',
      active: user.active,
    });
    this.userForm.controls.password.clearValidators();
    this.userForm.controls.confirmPassword.clearValidators();
    this.userForm.controls.active.disable();
    this.updateFormValidity();
    this.passwordMismatch = false;
    this.formError = '';
    this.formOpen = true;
    this.statusMessage = '';
  }

  protected saveUser(): void {
    if (this.saving()) {
      return;
    }

    clearServerFieldErrors(this.userForm);
    this.userForm.markAllAsTouched();
    this.formError = '';
    this.passwordMismatch = false;

    const form = this.userForm.getRawValue();
    if (!this.editingUserId && form.password !== form.confirmPassword) {
      this.passwordMismatch = true;
      this.formError = 'Passwords do not match.';
      this.notifications.error('Passwords Do Not Match', this.formError);
      return;
    }

    if (this.userForm.invalid) {
      if (this.userForm.controls.mobileNumber.hasError('pattern')) {
        this.notifications.error(
          'Invalid Mobile Number',
          'Invalid mobile number.',
        );
      }
      return;
    }

    this.saving.set(true);
    if (this.editingUserId !== null) {
      const request = {
        name: form.fullName.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        mobileNumber: form.mobileNumber.trim(),
      };
      this.employeeService.updateEmployee(this.editingUserId, request).subscribe({
        next: (result) => {
          const message = result.message ?? 'Employee details updated successfully.';
          this.saving.set(false);
          this.notifications.success('Employee Updated', message);
          this.statusMessage = message;
          this.closeForm();
          this.loadEmployees();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.setFormError(error, 'Failed to update employee.');
        },
      });
      return;
    }

    const request: CreateEmployeeRequest = {
      name: form.fullName.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      mobileNumber: form.mobileNumber.trim(),
      password: form.password,
      confirmPassword: form.confirmPassword,
      active: form.active,
    };
    this.employeeService.createEmployee(request).subscribe({
      next: (result) => {
        const message = result.message ?? 'Employee created successfully.';
        this.saving.set(false);
        this.notifications.success('Employee Created', message);
        this.statusMessage = message;
        this.closeForm();
        this.loadEmployees();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.setFormError(error, 'Failed to create employee.');
      },
    });
  }

  protected cancelForm(): void {
    this.closeForm();
    this.statusMessage = '';
  }

  protected async toggleStatus(user: Employee): Promise<void> {
    if (this.statusUpdatingId() !== null) {
      return;
    }

    const active = !user.active;
    const confirmed = await this.notifications.confirm(
      active ? 'Activate Employee' : 'Deactivate Employee',
      active
        ? 'Are you sure you want to activate this employee?'
        : 'Are you sure you want to deactivate this employee?',
      active ? 'Activate' : 'Deactivate',
    );
    if (!confirmed) {
      return;
    }

    this.statusUpdatingId.set(user.id);
    this.employeeService.setEmployeeActive(user.id, active).subscribe({
      next: (result) => {
        const message =
          result.message ??
          (active
            ? 'Employee activated successfully.'
            : 'Employee deactivated successfully.');
        this.statusUpdatingId.set(null);
        this.notifications.success(
          active ? 'Employee Activated' : 'Employee Deactivated',
          message,
        );
        this.statusMessage = `${user.name} is now ${active ? 'active' : 'inactive'}.`;
        this.loadEmployees();
      },
      error: (error: unknown) => {
        this.statusUpdatingId.set(null);
        this.handleApiError(error, 'Failed to update employee status.');
      },
    });
  }

  protected isEmployeeUpdating(user: Employee): boolean {
    return this.statusUpdatingId() === user.id;
  }

  protected closeDetails(): void {
    this.selectedUser.set(null);
  }

  private loadEmployees(): void {
    this.listLoading.set(true);
    this.listError.set('');
    this.employeeService.getEmployees().subscribe({
      next: (employees) => {
        this.users.set(employees);
        this.listLoading.set(false);
      },
      error: (error: unknown) => {
        this.listLoading.set(false);
        const message = this.handleApiError(error, 'Failed to load employees.');
        this.listError.set(message);
      },
    });
  }

  private setFormError(error: unknown, fallback: string): void {
    const fieldErrors = extractFieldErrors(error);
    applyServerFieldErrors(this.userForm, fieldErrors, {
      name: 'fullName',
    });
    this.formError = this.handleApiError(error, fallback);
  }

  private handleApiError(error: unknown, fallback: string): string {
    const classified = classifyApiError(error, fallback, {
      forbiddenMessage: 'You do not have permission to manage employees.',
      notFoundMessage: 'The requested employee record could not be found.',
      requestFailedTitle: 'Request Failed',
    });

    if (classified.isUnauthorized) {
      this.auth.logout();
      this.notifications.error(classified.title, classified.message);
      void this.router.navigate(['/login']);
      return classified.message;
    }

    const message = classified.message;
    if (/username.{0,30}(already exists|exists|taken)|duplicate.{0,30}username/i.test(message)) {
      this.notifications.error('Username Already Exists', message);
    } else if (/email.{0,30}(already exists|exists|taken)|duplicate.{0,30}email/i.test(message)) {
      this.notifications.error('Email Already Exists', message);
    } else if (/mobile.{0,30}(invalid|number)|invalid.{0,30}mobile/i.test(message)) {
      this.notifications.error('Invalid Mobile Number', message);
    } else if (/passwords?.{0,30}(match|mismatch)|confirm password/i.test(message)) {
      this.notifications.error('Passwords Do Not Match', message);
    } else {
      this.notifications.error(classified.title, message);
    }
    return message;
  }

  private resetForm(): void {
    this.userForm.reset({
      fullName: '',
      email: '',
      mobileNumber: '',
      username: '',
      password: '',
      confirmPassword: '',
      active: true,
    });
    this.userForm.controls.password.setValidators([
      Validators.required,
      Validators.minLength(8),
    ]);
    this.userForm.controls.confirmPassword.setValidators(Validators.required);
    this.userForm.controls.active.enable();
    this.updateFormValidity();
    this.passwordMismatch = false;
    this.formError = '';
  }

  private updateFormValidity(): void {
    this.userForm.controls.password.updateValueAndValidity();
    this.userForm.controls.confirmPassword.updateValueAndValidity();
    this.userForm.controls.active.updateValueAndValidity();
  }

  private closeForm(): void {
    this.formOpen = false;
    this.editingUserId = null;
    this.resetForm();
  }
}
