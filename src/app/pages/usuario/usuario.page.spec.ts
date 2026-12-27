import { CommonModule } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { WorkCenter } from '../../models/work-center';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import { UsuarioPage } from './usuario.page';

// The Ionic standalone bundle cannot be resolved by the test runner.
vi.mock('@ionic/angular/standalone', () => ({
  IonContent: class {},
  IonHeader: class {},
  IonIcon: class {},
  IonTitle: class {},
  IonToolbar: class {}
}));

interface UsuarioPageInternals {
  message(): string | null;
  pendingDeleteCenterId(): string | null;
  pendingDeleteSessionsCount(): number;
  askDeleteWorkCenter(center: WorkCenter): Promise<void>;
  confirmDeleteWorkCenter(): Promise<void>;
}

describe('UsuarioPage center deletion', () => {
  const center: WorkCenter = {
    id: 'center-1',
    name: 'Centro Sur',
    createdAtIso: '2026-03-11T08:00:00.000Z'
  };
  let sessionsCount: number;
  let removeByWorkCenterId: ReturnType<typeof vi.fn<() => Promise<number>>>;
  let removeWorkCenter: ReturnType<typeof vi.fn<() => Promise<WorkCenter>>>;
  let page: UsuarioPageInternals;

  beforeEach(async () => {
    sessionsCount = 2;
    removeByWorkCenterId = vi.fn<() => Promise<number>>().mockImplementation(async () => {
      const removed = sessionsCount;
      sessionsCount = 0;
      return removed;
    });
    removeWorkCenter = vi.fn<() => Promise<WorkCenter>>().mockResolvedValue(center);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PreferencesService,
          useValue: {
            userName: signal(''),
            workCenters: signal([center]),
            activeWorkCenterId: signal('center-1'),
            activeWorkCenter: signal(center),
            ensureLoaded: async () => undefined,
            removeWorkCenter
          }
        },
        {
          provide: SessionsStoreService,
          useValue: {
            ensureLoaded: async () => undefined,
            countByWorkCenterId: () => sessionsCount,
            removeByWorkCenterId
          }
        }
      ]
    });
    TestBed.overrideComponent(UsuarioPage, {
      set: { imports: [CommonModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] }
    });

    page = TestBed.createComponent(UsuarioPage).componentInstance as unknown as UsuarioPageInternals;
    await page.askDeleteWorkCenter(center);
  });

  it('says that the sessions are gone when only the center could not be deleted', async () => {
    removeWorkCenter.mockRejectedValueOnce(new Error('save failed'));

    await page.confirmDeleteWorkCenter();

    expect(page.message()).toBe(
      'Historial del centro eliminado (2 sesiones), pero no se pudo eliminar el centro. Inténtalo de nuevo.'
    );
    expect(page.pendingDeleteCenterId()).toBe('center-1');
    expect(page.pendingDeleteSessionsCount()).toBe(0);

    await page.confirmDeleteWorkCenter();

    expect(page.message()).toBe('Centro "Centro Sur" eliminado.');
  });

  it('shows the reason when nothing was deleted', async () => {
    removeByWorkCenterId.mockRejectedValueOnce(new Error('save failed'));

    await page.confirmDeleteWorkCenter();

    expect(page.message()).toBe('save failed');
    expect(page.pendingDeleteSessionsCount()).toBe(2);
    expect(removeWorkCenter).not.toHaveBeenCalled();
  });
});
