import { CommonModule } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';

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

interface HistoryPageInternals {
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
}

describe('HistoryPage edit modal errors', () => {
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
  let page: HistoryPageInternals;

  beforeEach(() => {
    update = vi.fn<(...args: unknown[]) => Promise<WorkSession>>().mockResolvedValue(session);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SessionsStoreService,
          useValue: { sessions: signal([session]), ensureLoaded: async () => undefined, update }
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
});
