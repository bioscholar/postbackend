import { Component, inject } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-dashboard',
  imports: [ReactiveFormsModule, RouterLink, ProfileMenuComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly formBuilder = inject(FormBuilder);
  protected readonly auth = inject(AuthService);

  protected sidebarOpen = true;

  protected readonly parcelForm = this.formBuilder.nonNullable.group({
    senderAddress: [
      'AROORA BIOTECH PRIVATE LIMITED\n\n61/2A, Attur Main Road,\nNamagiripettai, Rasipuram,\nTamil Nadu – 637406.',
      Validators.required,
    ],
    clientName: ['', Validators.required],
    clientAddress: ['', Validators.required],
    mobileNumber: ['', Validators.required],
    product: ['', Validators.required],
    sampleInvoice: ['No'],
    quality: ['', Validators.required],
    parcelCompanyName: ['', Validators.required],
  });

  protected toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  protected printParcel(): void {
    if (this.parcelForm.invalid) {
      this.parcelForm.markAllAsTouched();
      return;
    }

    window.print();
  }
}
