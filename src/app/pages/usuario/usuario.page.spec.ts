import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { WorkCenter } from '../../models/work-center';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import { UsuarioPage } from './usuario.page';

// The Ionic standalone bundle cannot be resolved by the test runner.
vi.mock('@ionic/angular/standalone', () => ({
  IonContent: class {},
  IonIcon: class {},
  IonModal: class {},
}));

interface UsuarioPageInternals {
  message(): string | null;
  pageError(): string | null;
  sheetError(): string | null;
  sheetOpen(): boolean;
  busy(): boolean;
  pendingDeleteCenterId(): string | null;
  pendingDeleteSessionsCount(): number;
  deleteQuestion(): string;
  draftInvalid(): boolean;
  draft: { set(value: string): void };
  canDismissSheet(): Promise<boolean>;
  openSheet(kind: 'add' | 'edit' | 'name' | 'rate', center?: WorkCenter): Promise<void>;
  closeSheet(): void;
  saveSheet(): Promise<void>;
  askDelete(): Promise<void>;
  confirmDelete(): Promise<void>;
  toggleTheme(): Promise<void>;
  activateCenter(center: WorkCenter): Promise<void>;
}

const center: WorkCenter = {
  id: 'center-1',
  name: 'Centro Sur',
  createdAtIso: '2026-03-11T08:00:00.000Z',
};
const other: WorkCenter = { ...center, id: 'center-2', name: 'Centro Norte' };

describe('UsuarioPage', () => {
  let sessionsCount: number;
  let removeByWorkCenterId: ReturnType<typeof vi.fn<() => Promise<number>>>;
  let removeWorkCenter: ReturnType<typeof vi.fn<() => Promise<WorkCenter>>>;
  let addWorkCenter: ReturnType<typeof vi.fn<(name: string) => Promise<WorkCenter>>>;
  let update: ReturnType<typeof vi.fn<(partial: object) => Promise<void>>>;
  let setDarkMode: ReturnType<typeof vi.fn<(value: boolean) => Promise<void>>>;
  let setActiveWorkCenter: ReturnType<typeof vi.fn<(id: string) => Promise<void>>>;
  let ensureSessions: ReturnType<typeof vi.fn<() => Promise<void>>>;
  const workCenters = signal<WorkCenter[]>([]);
  const darkMode = signal(true);
  let fixture: ComponentFixture<UsuarioPage>;
  let page: UsuarioPageInternals;

  function element(selector: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  beforeEach(async () => {
    sessionsCount = 2;
    workCenters.set([center, other]);
    darkMode.set(true);
    removeByWorkCenterId = vi.fn<() => Promise<number>>().mockImplementation(async () => {
      const removed = sessionsCount;
      sessionsCount = 0;
      return removed;
    });
    removeWorkCenter = vi.fn<() => Promise<WorkCenter>>().mockResolvedValue(center);
    addWorkCenter = vi.fn<(name: string) => Promise<WorkCenter>>().mockResolvedValue(center);
    update = vi.fn<(partial: object) => Promise<void>>().mockResolvedValue(undefined);
    setDarkMode = vi.fn<(value: boolean) => Promise<void>>().mockImplementation(async (value) => {
      darkMode.set(value);
    });
    setActiveWorkCenter = vi.fn<(id: string) => Promise<void>>().mockResolvedValue(undefined);
    ensureSessions = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PreferencesService,
          useValue: {
            userName: signal('Ana'),
            defaultHourlyRate: signal(20),
            darkMode,
            workCenters,
            activeWorkCenterId: signal('center-1'),
            ensureLoaded: async () => undefined,
            addWorkCenter,
            removeWorkCenter,
            update,
            setDarkMode,
            setActiveWorkCenter,
          },
        },
        {
          provide: SessionsStoreService,
          useValue: {
            ensureLoaded: ensureSessions,
            countByWorkCenterId: () => sessionsCount,
            removeByWorkCenterId,
          },
        },
      ],
    });
    TestBed.overrideComponent(UsuarioPage, {
      set: { imports: [], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });

    fixture = TestBed.createComponent(UsuarioPage);
    page = fixture.componentInstance as unknown as UsuarioPageInternals;
    await fixture.whenStable();
  });

  it('lists each center with its number of sessions and marks the active one', () => {
    const info = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.center-info'),
      (node) => node.textContent?.trim(),
    );

    expect(info).toEqual(['Activo · 2 jornadas', '2 jornadas']);
  });

  it('invites to create a center on first run', async () => {
    workCenters.set([]);
    await fixture.whenStable();

    expect(element('.empty-centers')?.textContent).toContain('Aún no tienes centros');
    expect(element('.add-center')).not.toBeNull();
  });

  describe('center deletion', () => {
    beforeEach(async () => {
      await page.openSheet('edit', center);
      await page.askDelete();
    });

    it('names the center and its sessions, in singular too', async () => {
      expect(page.deleteQuestion()).toBe(
        '¿Eliminar Centro Sur y sus 2 jornadas? No se puede deshacer.',
      );

      sessionsCount = 1;
      await page.askDelete();
      expect(page.deleteQuestion()).toBe(
        '¿Eliminar Centro Sur y su jornada? No se puede deshacer.',
      );
    });

    it('says that the sessions are gone when only the center could not be deleted', async () => {
      removeWorkCenter.mockRejectedValueOnce(new Error('save failed'));

      await page.confirmDelete();

      expect(page.sheetError()).toBe(
        'Historial del centro eliminado (2 sesiones), pero no se pudo eliminar el centro. Inténtalo de nuevo.',
      );
      expect(page.sheetOpen()).toBe(true);
      expect(page.pendingDeleteCenterId()).toBe('center-1');
      expect(page.pendingDeleteSessionsCount()).toBe(0);

      await page.confirmDelete();

      expect(page.message()).toBe('Centro eliminado');
      expect(page.sheetOpen()).toBe(false);
    });

    it('shows the reason when nothing was deleted', async () => {
      removeByWorkCenterId.mockRejectedValueOnce(new Error('save failed'));

      await page.confirmDelete();

      expect(page.sheetError()).toBe('save failed');
      expect(page.pendingDeleteSessionsCount()).toBe(2);
      expect(removeWorkCenter).not.toHaveBeenCalled();
    });

    it('blocks dismissal and a second deletion while writing', async () => {
      const first = page.confirmDelete();

      expect(await page.canDismissSheet()).toBe(false);
      page.closeSheet();
      expect(page.sheetOpen()).toBe(true);
      await Promise.all([first, page.confirmDelete()]);

      expect(removeByWorkCenterId).toHaveBeenCalledTimes(1);
      expect(await page.canDismissSheet()).toBe(true);
    });
  });

  it('does not offer deletion when the history cannot be read', async () => {
    await page.openSheet('edit', center);
    ensureSessions.mockRejectedValueOnce(new Error('history failed'));

    await page.askDelete();

    expect(page.sheetError()).toBe('history failed');
    expect(page.pendingDeleteCenterId()).toBeNull();
  });

  it('keeps the sheet open with the error so saving can be retried', async () => {
    addWorkCenter.mockRejectedValueOnce(new Error('save failed'));
    await page.openSheet('add');
    page.draft.set('Centro Este');

    await page.saveSheet();

    expect(page.sheetError()).toBe('save failed');
    expect(page.sheetOpen()).toBe(true);

    await page.saveSheet();

    expect(page.sheetOpen()).toBe(false);
    expect(page.message()).toBe('Centro añadido');
  });

  it('does not accept a repeated center name', async () => {
    await page.openSheet('add');
    page.draft.set('  centro   norte ');

    expect(page.draftInvalid()).toBe(true);
    await page.saveSheet();

    expect(addWorkCenter).not.toHaveBeenCalled();
  });

  it('saves an empty user name', async () => {
    await page.openSheet('name');
    page.draft.set('  ');

    await page.saveSheet();

    expect(update).toHaveBeenCalledWith({ userName: '' });
  });

  it('saves the usual rate typed with a comma', async () => {
    await page.openSheet('rate');
    page.draft.set('22,5');

    await page.saveSheet();

    expect(update).toHaveBeenCalledWith({ defaultHourlyRate: 22.5 });
  });

  it('switches the theme with a labelled switch', async () => {
    const control = element('[role="switch"]') as HTMLButtonElement;
    expect(control.textContent).toContain('Tema oscuro');
    expect(control.getAttribute('aria-checked')).toBe('true');

    await page.toggleTheme();
    await fixture.whenStable();

    expect(setDarkMode).toHaveBeenCalledWith(false);
    expect(control.getAttribute('aria-checked')).toBe('false');
  });

  it('shows a message when the theme or the active center cannot be changed', async () => {
    setDarkMode.mockRejectedValueOnce(new Error('theme failed'));
    await page.toggleTheme();
    expect(page.pageError()).toBe('theme failed');

    setActiveWorkCenter.mockRejectedValueOnce(new Error('activate failed'));
    await page.activateCenter(other);
    expect(page.pageError()).toBe('activate failed');
  });
});
