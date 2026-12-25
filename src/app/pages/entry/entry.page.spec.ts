import { CommonModule } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';

import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import { EntryPage } from './entry.page';

// The Ionic standalone bundle cannot be resolved by the test runner.
vi.mock('@ionic/angular/standalone', () => ({
  IonContent: class {},
  IonDatetime: class {},
  IonHeader: class {},
  IonIcon: class {},
  IonModal: class {},
  IonTitle: class {},
  IonToast: class {},
  IonToolbar: class {}
}));

interface EntryPageInternals {
  centerGuardVisible(): boolean;
  errorMessage(): string | null;
  needsReload(): boolean;
  form: { getRawValue(): { start: string; end: string; hourlyRate: string } };
  saveSession(): Promise<void>;
}

describe('EntryPage loading', () => {
  const activeWorkCenterId = signal('');
  const defaultHourlyRate = signal(20);
  let failLoad: boolean;
  let add: ReturnType<typeof vi.fn>;

  async function createPage(): Promise<EntryPageInternals> {
    const fixture = TestBed.createComponent(EntryPage);
    await fixture.whenStable();
    return fixture.componentInstance as unknown as EntryPageInternals;
  }

  beforeEach(() => {
    activeWorkCenterId.set('');
    defaultHourlyRate.set(20);
    failLoad = false;
    add = vi.fn();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionsStoreService, useValue: { ensureLoaded: async () => undefined, add } },
        {
          provide: PreferencesService,
          useValue: {
            userName: signal(''),
            workCenters: signal([]),
            activeWorkCenter: signal(null),
            activeWorkCenterId,
            defaultHourlyRate,
            ensureLoaded: async () => {
              if (failLoad) {
                throw new Error('load failed');
              }
              activeWorkCenterId.set('center-1');
              defaultHourlyRate.set(35);
            }
          }
        }
      ]
    });
    TestBed.overrideComponent(EntryPage, {
      set: { imports: [CommonModule, ReactiveFormsModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] }
    });
  });

  it('prefills an exact two-hour range in local wall time', async () => {
    const page = await createPage();
    const { start, end } = page.form.getRawValue();

    expect(start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(new Date(end).getTime() - new Date(start).getTime()).toBe(2 * 60 * 60 * 1000);
  });

  it('does not ask for a work center when the data could not be read', async () => {
    failLoad = true;
    const page = await createPage();

    expect(page.errorMessage()).toBe('load failed');
    expect(page.centerGuardVisible()).toBe(false);
    expect(page.needsReload()).toBe(true);
  });

  it('reloads the real preferences instead of saving with default values', async () => {
    failLoad = true;
    const page = await createPage();
    failLoad = false;

    await page.saveSession();

    expect(add).not.toHaveBeenCalled();
    expect(page.needsReload()).toBe(false);
    expect(page.errorMessage()).toBeNull();
    expect(page.form.getRawValue().hourlyRate).toBe('35.00');
  });
});
