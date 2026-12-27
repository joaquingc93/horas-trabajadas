import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { WorkSession } from '../../models/work-session';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import { EntryPage } from './entry.page';

// The Ionic standalone bundle cannot be resolved by the test runner.
vi.mock('@ionic/angular/standalone', () => ({
  IonContent: class {},
  IonDatetime: class {},
  IonIcon: class {},
  IonModal: class {},
}));

interface EntryPageInternals {
  centerGuardVisible(): boolean;
  errorMessage(): string | null;
  needsReload(): boolean;
  today(): string;
  day(): string;
  start(): string;
  end(): string;
  rate(): string;
  rateNote(): string;
  note(): string;
  duration(): string;
  income(): string;
  saved(): WorkSession | null;
  saveDisabled(): boolean;
  draftPreview(): { heading: string; info: string };
  openTimeSheet(field: 'start' | 'end'): void;
  onTimeChange(value: string): void;
  applyTime(): void;
  pickDay(day: string): void;
  onRateInput(event: Event): void;
  saveSession(): Promise<void>;
  startAnother(): void;
  ionViewWillEnter(): void;
}

// Sunday 27 December 2026, at midday.
const NOW = new Date(2026, 11, 27, 12, 0);
const at = (day: number, hour: number, minute = 0): string =>
  new Date(2026, 11, day, hour, minute).toISOString();

function stored(startIso: string, endIso: string): WorkSession {
  return {
    id: startIso,
    workCenterId: 'center-1',
    startIso,
    endIso,
    durationHours: 4.5,
    hourlyRate: 20,
    totalIncome: 90,
    createdAtIso: startIso,
  };
}

describe('EntryPage', () => {
  const activeWorkCenterId = signal('');
  const defaultHourlyRate = signal(20);
  const sessions = signal<WorkSession[]>([]);
  let failLoad: boolean;
  let add: ReturnType<
    typeof vi.fn<(start: string, end: string, rate: number, center: string) => Promise<WorkSession>>
  >;
  let update: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<EntryPage>;

  async function createPage(): Promise<EntryPageInternals> {
    fixture = TestBed.createComponent(EntryPage);
    await fixture.whenStable();
    return fixture.componentInstance as unknown as EntryPageInternals;
  }

  function setTime(page: EntryPageInternals, field: 'start' | 'end', time: string): void {
    page.openTimeSheet(field);
    page.onTimeChange(`${page.day()}T${time}:00`);
    page.applyTime();
  }

  function typeRate(page: EntryPageInternals, value: string): void {
    const input = document.createElement('input');
    input.value = value;
    page.onRateInput({ target: input } as unknown as Event);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    activeWorkCenterId.set('');
    defaultHourlyRate.set(20);
    sessions.set([]);
    failLoad = false;
    add = vi
      .fn<(start: string, end: string, rate: number, center: string) => Promise<WorkSession>>()
      .mockImplementation(async (startIso, endIso) => {
        const session = stored(startIso, endIso);
        sessions.update((list) => [session, ...list]);
        return session;
      });
    update = vi.fn();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SessionsStoreService,
          useValue: { sessions, ensureLoaded: async () => undefined, add },
        },
        {
          provide: PreferencesService,
          useValue: {
            workCenters: signal([]),
            activeWorkCenter: signal(null),
            activeWorkCenterId,
            defaultHourlyRate,
            update,
            ensureLoaded: async () => {
              if (failLoad) {
                throw new Error('load failed');
              }
              activeWorkCenterId.set('center-1');
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(EntryPage, {
      set: { imports: [], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('proposes 08:00 to 16:00 today without previous sessions', async () => {
    const page = await createPage();

    expect([page.day(), page.start(), page.end()]).toEqual(['2026-12-27', '08:00', '16:00']);
    expect(page.note()).toBe('');
  });

  it('proposes the last schedule, for yesterday when it passes midnight', async () => {
    sessions.set([stored(at(20, 20), at(21, 0, 30))]);
    const page = await createPage();

    expect([page.day(), page.start(), page.end()]).toEqual(['2026-12-26', '20:00', '00:30']);
    expect(page.note()).toBe('Pasa la medianoche: sales el domingo 27 de diciembre.');
  });

  it('says where an untouched daytime proposal comes from', async () => {
    sessions.set([stored(at(20, 9), at(20, 13))]);
    const page = await createPage();

    expect(page.note()).toBe('Mismo horario que tu última jornada.');
    setTime(page, 'end', '14:00');
    expect(page.note()).toBe('');
  });

  it('saves 20:00 to 00:30 across midnight without changing the usual rate', async () => {
    const page = await createPage();
    page.pickDay('2026-12-26');
    setTime(page, 'start', '20:00');
    setTime(page, 'end', '00:30');
    typeRate(page, '25,5');

    expect(page.duration()).toBe('4 h 30 min');
    expect(page.income()).toBe('$114.75');

    await page.saveSession();

    expect(add).toHaveBeenCalledWith(at(26, 20), at(27, 0, 30), 25.5, 'center-1');
    expect(page.saved()).not.toBeNull();
    expect(update).not.toHaveBeenCalled();

    await fixture.whenStable();
    const heading = fixture.nativeElement.querySelector('#saved-title') as HTMLElement;
    expect(heading.textContent).toContain('Jornada guardada');
  });

  it('moves an unpicked day to yesterday when the typed times pass midnight', async () => {
    const page = await createPage();
    setTime(page, 'start', '20:00');
    page.openTimeSheet('end');
    page.onTimeChange('2026-12-27T00:30:00');
    expect(page.draftPreview().heading).toBe('Día siguiente: domingo 27 de diciembre');
    page.applyTime();
    expect(page.day()).toBe('2026-12-26');

    setTime(page, 'end', '23:00');
    expect(page.day()).toBe('2026-12-27');
  });

  it('keeps the day the user picked when the times pass midnight', async () => {
    const page = await createPage();
    page.pickDay('2026-12-27');
    setTime(page, 'start', '20:00');
    setTime(page, 'end', '00:30');
    expect(page.day()).toBe('2026-12-27');
  });

  it('takes 00:00 after 20:00 as the next day', async () => {
    const page = await createPage();
    setTime(page, 'start', '20:00');
    setTime(page, 'end', '00:00');

    await page.saveSession();

    expect(add).toHaveBeenCalledWith(at(26, 20), at(27, 0), 20, 'center-1');
  });

  it('rejects equal entry and exit times', async () => {
    const page = await createPage();
    setTime(page, 'end', '08:00');

    expect(page.saveDisabled()).toBe(true);
    await page.saveSession();

    expect(add).not.toHaveBeenCalled();
    expect(page.errorMessage()).toBe('La salida no puede ser igual a la entrada.');
  });

  it('previews the resulting day and duration before applying a time', async () => {
    const page = await createPage();
    setTime(page, 'start', '20:00');
    page.openTimeSheet('end');
    page.onTimeChange('00:30');

    expect(page.draftPreview()).toMatchObject({
      heading: 'Día siguiente: domingo 27 de diciembre',
      info: 'Entraste a las 20:00. Son 4 h 30 min.',
    });
    expect(page.end()).toBe('16:00');

    page.applyTime();
    expect(page.end()).toBe('00:30');
  });

  it('does not allow an entry day after today', async () => {
    const page = await createPage();
    page.pickDay('2026-12-28');

    expect(page.day()).toBe('2026-12-27');
  });

  it('refreshes an untouched form on entering the page or returning to the app', async () => {
    const page = await createPage();
    sessions.set([stored(at(20, 9), at(20, 13))]);
    defaultHourlyRate.set(30);
    page.ionViewWillEnter();

    expect([page.start(), page.end(), page.rate()]).toEqual(['09:00', '13:00', '30.00']);

    vi.setSystemTime(new Date(2026, 11, 28, 9, 0));
    document.dispatchEvent(new Event('visibilitychange'));

    expect(page.today()).toBe('2026-12-28');
    expect(page.day()).toBe('2026-12-28');
  });

  it('keeps what the user edited when refreshing', async () => {
    const page = await createPage();
    setTime(page, 'start', '10:00');
    typeRate(page, '42');
    sessions.set([stored(at(20, 9), at(20, 13))]);
    defaultHourlyRate.set(30);
    vi.setSystemTime(new Date(2026, 11, 28, 9, 0));

    page.ionViewWillEnter();
    document.dispatchEvent(new Event('visibilitychange'));

    expect([page.day(), page.start(), page.end(), page.rate()]).toEqual([
      '2026-12-27',
      '10:00',
      '16:00',
      '42',
    ]);
    expect(page.rateNote()).toBe('Solo para esta jornada');
  });

  it('goes back to the form when the page is entered again after saving', async () => {
    const page = await createPage();
    await page.saveSession();

    page.ionViewWillEnter();

    expect(page.saved()).toBeNull();
    expect(page.note()).toBe('Mismo horario que tu última jornada.');
  });

  it('saves only once when tapped twice', async () => {
    const page = await createPage();

    await Promise.all([page.saveSession(), page.saveSession()]);

    expect(add).toHaveBeenCalledTimes(1);
  });

  it('shows why a session could not be saved and keeps the form', async () => {
    const page = await createPage();
    add.mockRejectedValueOnce(new Error('save failed'));

    await page.saveSession();
    await fixture.whenStable();

    expect(page.saved()).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'save failed',
    );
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
    defaultHourlyRate.set(35);

    await page.saveSession();

    expect(add).not.toHaveBeenCalled();
    expect(page.needsReload()).toBe(false);
    expect(page.errorMessage()).toBeNull();
    expect(page.rate()).toBe('35.00');
  });
});
