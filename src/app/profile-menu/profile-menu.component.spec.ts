import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_SESSION_STORAGE_KEY, AuthService } from '../auth/auth.service';
import { ProfileMenuComponent } from './profile-menu.component';

describe('ProfileMenuComponent', () => {
  let fixture: ComponentFixture<ProfileMenuComponent>;
  let element: HTMLElement;
  let auth: AuthService;
  let router: Router;

  beforeEach(async () => {
    sessionStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({
        token: 'test-token',
        tokenType: 'Bearer',
        userId: 1,
        name: 'Test Admin',
        email: 'ui-test@example.invalid',
        role: 'ADMIN',
        message: 'Login successful',
      }),
    );
    await TestBed.configureTestingModule({
      imports: [ProfileMenuComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(ProfileMenuComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('shows the signed-in user details and enables logout', () => {
    element.querySelector<HTMLButtonElement>('.profile-trigger')?.click();
    fixture.detectChanges();

    expect(element.textContent).toContain('Test Admin');
    expect(element.textContent).toContain('ADMIN');
    expect(element.textContent).toContain('ui-test@example.invalid');
    expect(
      element.querySelector<HTMLButtonElement>('.profile-dropdown__actions button:last-child')
        ?.disabled,
    ).toBe(false);
  });

  it('clears the authentication session and redirects to login on logout', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    element.querySelector<HTMLButtonElement>('.profile-trigger')?.click();
    fixture.detectChanges();
    element
      .querySelector<HTMLButtonElement>('.profile-dropdown__actions button:last-child')
      ?.click();
    fixture.detectChanges();

    expect(auth.currentUser()).toBeNull();
    expect(sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('opens the profile editor from the account dropdown', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    element.querySelector<HTMLButtonElement>('.profile-trigger')?.click();
    fixture.detectChanges();
    element
      .querySelector<HTMLButtonElement>('.profile-dropdown__actions button:first-child')
      ?.click();
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(['/profile'], {
      queryParams: { editProfile: 'true' },
    });
    expect(element.querySelector('.profile-dropdown')).toBeNull();
  });

  it('closes on Escape and restores focus to the profile trigger', () => {
    const trigger = element.querySelector<HTMLButtonElement>('.profile-trigger');
    trigger?.click();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(element.querySelector('.profile-dropdown')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
