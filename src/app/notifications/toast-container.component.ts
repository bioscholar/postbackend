import { Component, inject } from '@angular/core';
import { NotificationService } from './notification.service';

@Component({
  selector: 'app-toast-container',
  templateUrl: './toast-container.component.html',
  styleUrl: './toast-container.component.scss',
})
export class ToastContainerComponent {
  protected readonly notificationService = inject(NotificationService);

  protected close(id: number): void {
    this.notificationService.dismiss(id);
  }

  protected resolveConfirmation(confirmed: boolean): void {
    this.notificationService.resolveConfirmation(confirmed);
  }
}
