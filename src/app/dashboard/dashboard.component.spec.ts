import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  });

  it('shows the default sender address and the requested menu options', () => {
    const element = fixture.nativeElement as HTMLElement;
    const senderAddress = element.querySelector<HTMLTextAreaElement>(
      '[formControlName="senderAddress"]',
    );
    const menuItems = element.querySelectorAll('.sidebar__item');

    expect(senderAddress?.value).toContain('AROORA BIOTECH PRIVATE LIMITED');
    expect(senderAddress?.value).toContain('Tamil Nadu – 637406.');
    expect(menuItems).toHaveLength(2);
    expect(menuItems[0].textContent).toContain('Create Parcel');
    expect(menuItems[1].textContent).toContain('Profile');
  });

  it('shows validation errors and does not print an incomplete parcel', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('.print-button')?.click();
    fixture.detectChanges();

    expect(print).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Enter the client name.');
    expect(element.textContent).toContain('Enter the parcel company name.');
  });

  it('prints a completed parcel label with the entered details', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const element = fixture.nativeElement as HTMLElement;
    const values: Record<string, string> = {
      clientName: 'Sample Recipient',
      mobileNumber: '9876543210',
      clientAddress: '12 Science Road\nChennai',
      product: 'Research Sample',
      sampleInvoice: 'Yes',
      quality: 'Cold Chain',
      parcelCompanyName: 'Express Courier',
    };

    for (const [name, value] of Object.entries(values)) {
      const field = element.querySelector(
        `[formControlName="${name}"]`,
      ) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (!field) {
        throw new Error(`Missing parcel form field: ${name}`);
      }

      field.value = value;
      field.dispatchEvent(
        new Event(field instanceof HTMLSelectElement ? 'change' : 'input'),
      );
    }

    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.print-button')?.click();
    fixture.detectChanges();

    const label = element.querySelector('.print-label');
    expect(print).toHaveBeenCalledOnce();
    expect(label?.textContent).toContain('Sample Recipient');
    expect(label?.querySelector('img')?.getAttribute('src')).toBe(
      '/aroora-logo.png',
    );
    expect(label?.textContent).toContain('FROM – SENDER DETAILS');
    expect(label?.textContent).toContain('AROORA BIOTECH PVT LTD');
    expect(label?.textContent).toContain('Phone no: 89254 44005.');
    expect(label?.textContent).toContain('TO');
    expect(label?.textContent).toContain('ATTN: Sample Recipient');
    expect(label?.textContent).not.toContain('Research Sample');
    expect(label?.textContent).not.toContain('Cold Chain');
    expect(label?.textContent).not.toContain('Express Courier');
    expect(
      label?.children[0].classList.contains('print-label__receiver'),
    ).toBe(true);
    expect(
      label?.children[1].classList.contains('print-label__sender'),
    ).toBe(true);
  });
});
