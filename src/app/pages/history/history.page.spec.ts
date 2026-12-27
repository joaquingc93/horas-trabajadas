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
  deleteModalOpen(): boolean;
  deleteModalError(): string | null;
  deleteAcknowledged: { set(value: boolean): void };
  openDeleteModal(session: WorkSession): void;
  closeDeleteModal(): void;
  confirmDeleteSession(): Promise<void>;
  pendingDeleteLabel(): string;
  formatYear(iso: string): string;
  formatTimeRange(session: WorkSession): string;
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

  it('shows a failed deletion inside the modal and clears it on a new attempt', async () => {
    remove.mockRejectedValueOnce(new Error('No space left'));
    page.openDeleteModal(session);

    await page.confirmDeleteSession();

    expect(page.deleteModalOpen()).toBe(true);
    expect(page.deleteModalError()).toBe('No space left');
    expect(page.actionMessage()).toBeNull();

    await page.confirmDeleteSession();

    expect(page.deleteModalOpen()).toBe(false);
    expect(page.deleteModalError()).toBeNull();
    expect(page.actionMessage()).toBe('Sesión eliminada.');
  });

  it('shows the year in the list and in the deletion summary', () => {
    page.openDeleteModal(session);

    expect(page.formatYear(session.startIso)).toBe('2026');
    expect(page.pendingDeleteLabel()).toContain('2026');
  });

  it.each([
    ['the same day', new Date(2026, 2, 14, 10, 0), '08:00 - 10:00'],
    ['the next day', new Date(2026, 2, 15, 9, 0), '08:00 - 09:00 (+1 día)'],
    ['midnight', new Date(2026, 2, 15, 0, 0), '08:00 - 00:00 (+1 día)'],
    ['several days later', new Date(2026, 2, 30, 9, 0), '08:00 - 09:00 (+16 días)']
  ])('marks when the session ends on %s', (_, end, expected) => {
    expect(page.formatTimeRange({ ...session, endIso: end.toISOString() })).toBe(expected);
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
