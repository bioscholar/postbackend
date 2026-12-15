import { Component, ElementRef, HostListener, ViewChild, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-profile-menu',
  templateUrl: './profile-menu.component.html',
  styleUrl: './profile-menu.component.scss',
})
export class ProfileMenuComponent {
  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected isOpen = false;

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  protected get user() {
    return this.auth.currentUser();
  }

  protected get displayName(): string {
    return this.user?.name ?? 'Account';
  }

  protected get initials(): string {
    return this.displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  protected toggleMenu(): void {
    this.isOpen = !this.isOpen;
  }

  protected logout(): void {
    this.isOpen = false;
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  protected editProfile(): void {
    this.isOpen = false;
    void this.router.navigate(['/profile'], {
      queryParams: { editProfile: 'true' },
    });
  }

  @HostListener('document:click', ['$event'])
  protected closeOnOutsideClick(event: MouseEvent): void {
    if (
      this.isOpen &&
      event.target instanceof Node &&
      !this.host.nativeElement.contains(event.target)
    ) {
      this.isOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  protected closeOnEscape(): void {
    if (this.isOpen) {
      this.isOpen = false;
      this.trigger?.nativeElement.focus();
    }
  }
}
