import { CommonModule } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';

import * as XLSX from 'xlsx';

import { WorkSession } from '../../models/work-session';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import { HistoryPage } from './history.page';

// The Ionic standalone bundle cannot be resolved by the test runner, and the page logic under test
// does not need the real web components.
vi.mock('@ionic/angular/standalone', () => ({
  IonContent: class {},
  IonDatetime: class {},
  IonHeader: class {},
  IonIcon: class {},
  IonModal: class {},
  IonTitle: class {},
  IonToolbar: class {}
}));

const native = vi.hoisted(() => ({
  writeFile: vi.fn(),
  canShare: vi.fn(),
  share: vi.fn()
}));

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Filesystem: { writeFile: native.writeFile }
}));
vi.mock('@capacitor/share', () => ({
  Share: { canShare: native.canShare, share: native.share }
}));

interface HistoryPageInternals {
  exportPdf(): Promise<void>;
  exportExcel(): Promise<void>;
  exportingPdf(): boolean;
  exportingExcel(): boolean;
  editModalError(): string | null;
  actionMessage(): string | null;
  editModalOpen(): boolean;
  editForm: {
    controls: { start: { value: string }; end: { value: string }; hourlyRate: { value: string } };
    patchValue(value: Partial<{ start: string; end: string; hourlyRate: string }>): void;
  };
  openEditModal(session: WorkSession): void;
  closeEditModal(): void;
  saveEdition(): Promise<void>;
  deletingId(): string | null;
  deleteError(): string | null;
  confirmingDelete(): boolean;
  askDelete(): void;
  cancelDelete(): void;
  confirmDelete(): Promise<void>;
  canDismissEdit(): Promise<boolean>;
  formatTimeRange(session: WorkSession): string;
  dayChangeNote(session: WorkSession): string;
  selectPeriod(period: 'all' | 'this-month' | 'last-month'): void;
  applyDates(selection: { mode: 'range' | 'days'; days: string[] }): void;
  clearDates(): void;
  toggleSortDirection(): void;
  currentFilterSummary(): string;
  datesChipLabel(): string;
  totalDuration(): string;
  filteredSessions(): WorkSession[];
  monthGroups(): { name: string; rows: { label: string }[] }[];
  exportSheetOpen: { (): boolean; set(value: boolean): void };
  exportFromSheet(kind: 'pdf' | 'excel'): void;
}

describe('HistoryPage', () => {
  const session: WorkSession = {
    id: 'session-1',
    workCenterId: 'center-1',
    startIso: new Date(2026, 2, 14, 8, 0).toISOString(),
    endIso: new Date(2026, 2, 14, 10, 0).toISOString(),
    durationHours: 2,
    hourlyRate: 15,
    totalIncome: 30,
    createdAtIso: '2026-03-14T10:01:00.000Z'
  };

  let update: ReturnType<typeof vi.fn<(...args: unknown[]) => Promise<WorkSession>>>;
  let remove: ReturnType<typeof vi.fn<(id: string) => Promise<void>>>;
  let page: HistoryPageInternals;
  const sessions = signal<WorkSession[]>([]);

  beforeEach(() => {
    sessions.set([session]);
    update = vi.fn<(...args: unknown[]) => Promise<WorkSession>>().mockResolvedValue(session);

    remove = vi.fn<(id: string) => Promise<void>>().mockResolvedValue(undefined);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SessionsStoreService,
          useValue: { sessions, ensureLoaded: async () => undefined, update, remove }
        },
        {
          provide: PreferencesService,
          useValue: {
            workCenters: signal([]),
            activeWorkCenterId: signal('center-1'),
            activeWorkCenter: signal(null),
            userName: signal(''),
            ensureLoaded: async () => undefined
          }
        }
      ]
    });

    TestBed.overrideComponent(HistoryPage, {
      set: { imports: [CommonModule, ReactiveFormsModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] }
    });

    const fixture = TestBed.createComponent(HistoryPage);
    page = fixture.componentInstance as unknown as HistoryPageInternals;
  });

  it('opens the editor with the local wall time of the session', () => {
    page.openEditModal(session);

    expect(page.editForm.controls.start.value).toBe('2026-03-14T08:00');
    expect(page.editForm.controls.end.value).toBe('2026-03-14T10:00');
  });

  it('shows an invalid range inside the modal, not on the page', async () => {
    page.openEditModal(session);
    page.editForm.patchValue({ end: '2026-03-14T07:00' });

    await page.saveEdition();

    expect(page.editModalError()).toBe('La fecha y hora de salida debe ser posterior a la de entrada.');
    expect(page.actionMessage()).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it('shows an invalid form (bad rate) inside the modal', async () => {
    page.openEditModal(session);
    page.editForm.patchValue({ hourlyRate: 'abc' });

    await page.saveEdition();

    expect(page.editModalError()).toContain('Revisa los datos de la sesión');
    expect(page.actionMessage()).toBeNull();
  });

  it('shows store errors inside the modal and keeps it open', async () => {
    update.mockRejectedValueOnce(new Error('No se pudo cargar el historial.'));
    page.openEditModal(session);

    await page.saveEdition();

    expect(page.editModalError()).toBe('No se pudo cargar el historial.');
    expect(page.actionMessage()).toBeNull();
    expect(page.editModalOpen()).toBe(true);
  });

  it('clears the error on a new attempt, on close and on open; success goes to the page', async () => {
    page.openEditModal(session);
    page.editForm.patchValue({ end: '2026-03-14T07:00' });
    await page.saveEdition();
    expect(page.editModalError()).not.toBeNull();

    page.editForm.patchValue({ end: '2026-03-14T11:00' });
    await page.saveEdition();

    expect(page.editModalError()).toBeNull();
    expect(page.actionMessage()).toBe('Sesión actualizada correctamente.');
    expect(page.editModalOpen()).toBe(false);

    page.openEditModal(session);
    page.editForm.patchValue({ end: '2026-03-14T07:00' });
    await page.saveEdition();
    page.closeEditModal();
    expect(page.editModalError()).toBeNull();

    page.openEditModal(session);
    expect(page.editModalError()).toBeNull();
  });

  it('asks for confirmation inside the editor before deleting, and can go back', async () => {
    page.openEditModal(session);
    page.askDelete();

    expect(page.confirmingDelete()).toBe(true);
    page.cancelDelete();
    expect(page.confirmingDelete()).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });

  it('shows a failed deletion inside the modal and clears it on a new attempt', async () => {
    remove.mockRejectedValueOnce(new Error('No space left'));
    page.openEditModal(session);
    page.askDelete();

    await page.confirmDelete();

    expect(page.editModalOpen()).toBe(true);
    expect(page.confirmingDelete()).toBe(true);
    expect(page.deleteError()).toBe('No space left');
    expect(page.actionMessage()).toBeNull();

    await page.confirmDelete();

    expect(page.editModalOpen()).toBe(false);
    expect(page.deleteError()).toBeNull();
    expect(page.actionMessage()).toBe('Sesión eliminada.');
  });

  it('blocks double actions and dismissal while deleting', async () => {
    let finish = () => {};
    remove.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    page.openEditModal(session);
    page.askDelete();

    const pending = page.confirmDelete();
    await page.confirmDelete();
    await page.saveEdition();
    page.cancelDelete();
    page.closeEditModal();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
    expect(page.confirmingDelete()).toBe(true);
    expect(page.editModalOpen()).toBe(true);
    expect(await page.canDismissEdit()).toBe(false);

    finish();
    await pending;
    expect(page.editModalOpen()).toBe(false);
    expect(await page.canDismissEdit()).toBe(true);
  });

  it('blocks deletion and dismissal while saving', async () => {
    let finish = () => {};
    update.mockReturnValueOnce(
      new Promise<WorkSession>((resolve) => (finish = () => resolve(session)))
    );
    page.openEditModal(session);

    const pending = page.saveEdition();
    await page.saveEdition();
    page.askDelete();
    page.closeEditModal();

    expect(update).toHaveBeenCalledTimes(1);
    expect(page.confirmingDelete()).toBe(false);
    expect(page.editModalOpen()).toBe(true);

    finish();
    await pending;
    expect(page.editModalOpen()).toBe(false);
  });

  it('shows the year in the month heading and in each row description', () => {
    const [group] = page.monthGroups();

    expect(group.name).toBe('Marzo 2026');
    expect(group.rows[0].label).toBe(
      'Editar jornada del 14 de marzo de 2026, 08:00 a 10:00, 2 h, $30.00'
    );
  });

  it.each([
    ['the same day', new Date(2026, 2, 14, 10, 0), '08:00 – 10:00', ''],
    ['the next day', new Date(2026, 2, 15, 9, 0), '08:00 – 09:00', 'Termina al día siguiente'],
    ['midnight', new Date(2026, 2, 15, 0, 0), '08:00 – 00:00', 'Termina al día siguiente'],
    ['several days later', new Date(2026, 2, 30, 9, 0), '08:00 – 09:00', 'Termina 16 días después']
  ])('marks when the session ends on %s', (_, end, range, note) => {
    const value = { ...session, endIso: end.toISOString() };

    expect(page.formatTimeRange(value)).toBe(range);
    expect(page.dayChangeNote(value)).toBe(note);
  });

  describe('filters', () => {
    const february: WorkSession = {
      ...session,
      id: 'session-2',
      startIso: new Date(2026, 1, 10, 8, 0).toISOString(),
      durationHours: 8.33,
      totalIncome: 124.95
    };
    const ids = () => page.filteredSessions().map((value) => value.id);

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 2, 20, 12));
      sessions.set([session, february]);
    });

    afterEach(() => vi.useRealTimers());

    it('shows everything by default, newest first, and can flip the order', () => {
      expect(ids()).toEqual(['session-1', 'session-2']);
      expect(page.currentFilterSummary()).toBe('Sin límite - Sin límite');
      expect(page.totalDuration()).toBe('10 h 20 min');

      page.toggleSortDirection();
      expect(ids()).toEqual(['session-2', 'session-1']);
    });

    it('filters by this month and last month and describes it in the export', () => {
      page.selectPeriod('this-month');
      expect(ids()).toEqual(['session-1']);
      expect(page.currentFilterSummary()).toBe('01/03/2026 - 31/03/2026');

      page.selectPeriod('last-month');
      expect(ids()).toEqual(['session-2']);
      expect(page.currentFilterSummary()).toBe('01/02/2026 - 28/02/2026');
    });

    it('applies a range or loose days and returns to everything when cleared', () => {
      page.applyDates({ mode: 'range', days: ['2026-02-10', '2026-02-10'] });
      expect(ids()).toEqual(['session-2']);
      expect(page.datesChipLabel()).toBe('10 feb');
      expect(page.currentFilterSummary()).toBe('10/02/2026 - 10/02/2026');

      page.applyDates({ mode: 'days', days: ['2026-02-10', '2026-03-14'] });
      expect(ids()).toEqual(['session-1', 'session-2']);
      expect(page.datesChipLabel()).toBe('2 días');
      expect(page.currentFilterSummary()).toBe('Fechas específicas: 10/02/2026, 14/03/2026');

      page.clearDates();
      expect(page.datesChipLabel()).toBe('Fechas');
      expect(page.currentFilterSummary()).toBe('Sin límite - Sin límite');
    });
  });

  it.each(['pdf', 'excel'] as const)('closes the export sheet and runs the %s export', async (kind) => {
    native.writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/report' });
    native.canShare.mockReset().mockResolvedValue({ value: false });
    page.exportSheetOpen.set(true);

    page.exportFromSheet(kind);

    expect(page.exportSheetOpen()).toBe(false);
    await vi.waitFor(() => expect(page.actionMessage()).toContain('exportado correctamente'));
  });

  it('keeps a storage load error visible in the live region', async () => {
    const store = TestBed.inject(SessionsStoreService);
    vi.spyOn(store, 'ensureLoaded').mockRejectedValue(new Error('No se pudo cargar el historial.'));
    const fixture = TestBed.createComponent(HistoryPage);
    await fixture.whenStable();
    fixture.detectChanges();

    const region = (fixture.nativeElement as HTMLElement).querySelector('[aria-live="polite"]');
    expect(region?.textContent).toContain('No se pudo cargar el historial.');
  });

  describe('end time in the exported reports', () => {
    const overnight: WorkSession = {
      ...session,
      endIso: new Date(2026, 2, 15, 6, 0).toISOString()
    };

    async function exportedData(run: () => Promise<void>): Promise<string> {
      native.writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/report' });
      native.canShare.mockReset().mockResolvedValue({ value: false });
      await run();
      return native.writeFile.mock.calls[0][0].data;
    }

    it('marks the day change in the PDF', async () => {
      sessions.set([overnight]);

      // Parentheses are escaped inside PDF text.
      expect(atob(await exportedData(() => page.exportPdf()))).toContain('06:00 \\(+1 día\\)');
    });

    it('marks the day change in the Excel, only where it applies', async () => {
      sessions.set([overnight, { ...session, id: 'session-2' }]);

      const data = await exportedData(() => page.exportExcel());
      const sheet = Object.values(XLSX.read(data, { type: 'base64' }).Sheets)[0];

      expect([sheet['C9'].v, sheet['C10'].v].sort()).toEqual(['06:00 (+1 día)', '10:00']);
    });
  });

  describe.each([
    { kind: 'PDF', run: () => page.exportPdf(), busy: () => page.exportingPdf() },
    { kind: 'Excel', run: () => page.exportExcel(), busy: () => page.exportingExcel() }
  ])('$kind export on a device', ({ kind, run, busy }) => {
    let logged: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      native.writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/report' });
      native.canShare.mockReset().mockResolvedValue({ value: true });
      native.share.mockReset().mockResolvedValue({});
      logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => logged.mockRestore());

    it('confirms the export after sharing', async () => {
      await run();

      expect(page.actionMessage()).toBe(`${kind} exportado correctamente.`);
    });

    it('does not report an error when the user closes the share sheet', async () => {
      native.share.mockRejectedValue(new Error('Share canceled'));

      await run();

      expect(page.actionMessage()).toBe('Exportación cancelada.');
      expect(logged).not.toHaveBeenCalled();
      expect(busy()).toBe(false);
    });

    it('still reports real sharing and writing failures', async () => {
      native.share.mockRejectedValueOnce(new Error('Error sharing'));
      await run();
      expect(page.actionMessage()).toBe(`No se pudo exportar el ${kind}.`);

      native.writeFile.mockRejectedValueOnce(new Error('No space left'));
      await run();
      expect(page.actionMessage()).toBe(`No se pudo exportar el ${kind}.`);
    });
  });
});
