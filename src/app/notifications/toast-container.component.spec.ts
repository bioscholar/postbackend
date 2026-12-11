import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NotificationService } from './notification.service';
import { ToastContainerComponent } from './toast-container.component';

describe('ToastContainerComponent', () => {
  let fixture: ComponentFixture<ToastContainerComponent>;
  let notifications: NotificationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastContainerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ToastContainerComponent);
    notifications = TestBed.inject(NotificationService);
    fixture.detectChanges();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it('renders notification type and provides a dismiss button', () => {
    notifications.success('Parcel Created', 'Parcel created successfully.');
    fixture.detectChanges();

    const toast = fixture.nativeElement.querySelector('.toast--success') as HTMLElement | null;
    expect(toast?.textContent).toContain('Parcel Created');
    expect(toast?.textContent).toContain('Parcel created successfully.');
    expect(toast?.getAttribute('role')).toBe('status');

    toast?.querySelector<HTMLButtonElement>('.toast__close')?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.toast--leaving')).not.toBeNull();
  });

  it('keeps confirmations open until the user chooses an action', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const result = notifications.confirm(
      'Deactivate Employee',
      'Are you sure you want to deactivate this employee?',
      'Deactivate',
    );
    fixture.detectChanges();

    const dialog = element.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain(
      'Are you sure you want to deactivate this employee?',
    );
    vi.advanceTimersByTime(10_000);
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).not.toBeNull();

    element
      .querySelector<HTMLButtonElement>('.confirmation-dialog__button--confirm')
      ?.click();
    fixture.detectChanges();
    await expect(result).resolves.toBe(true);
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });
});
