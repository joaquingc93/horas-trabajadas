import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Storage } from '@ionic/storage-angular';

import { APP_PREFERENCES_STORAGE_KEY } from '../models/app-preferences';
import { LEGACY_WORK_CENTER_ID } from '../models/work-center';
import { WORK_SESSIONS_STORAGE_KEY, WorkSession } from '../models/work-session';
import { SAVE_ERROR_MESSAGE } from '../utils/storage-write.util';
import { PreferencesService } from './preferences.service';

const APP_STORAGE_SCHEMA_VERSION_KEY = 'app-storage-schema-version';
const LEGACY_APP_STORAGE_RESET_VERSION_KEY = 'app-storage-reset-version';

class StorageStub {
  readonly data = new Map<string, unknown>();
  readonly setCalls: Array<[string, unknown]> = [];
  readonly removeCalls: string[] = [];
  createCalls = 0;
  createFailures = 0;
  getFailures = 0;
  setFailures = 0;
  getCalls = 0;

  async create(): Promise<this> {
    this.createCalls += 1;
    if (this.createFailures > 0) {
      this.createFailures -= 1;
      throw new Error('create failed');
    }
    return this;
  }

  async get(key: string): Promise<unknown> {
    this.getCalls += 1;
    if (this.getFailures > 0) {
      this.getFailures -= 1;
      throw new Error('read failed');
    }
    return this.data.has(key) ? this.data.get(key) : null;
  }

  async set(key: string, value: unknown): Promise<void> {
    await Promise.resolve();
    if (this.setFailures > 0) {
      this.setFailures -= 1;
      throw new Error('QuotaExceededError');
    }
    this.data.set(key, value);
    this.setCalls.push([key, value]);
  }

  async remove(key: string): Promise<void> {
    this.data.delete(key);
    this.removeCalls.push(key);
  }
}

describe('PreferencesService', () => {
  let storage: StorageStub;
  let service: PreferencesService;

  const existingSession: WorkSession = {
    id: 'session-1',
    workCenterId: 'center-1',
    startIso: '2026-03-14T08:00:00.000Z',
    endIso: '2026-03-14T10:00:00.000Z',
    durationHours: 2,
    hourlyRate: 15,
    totalIncome: 30,
    createdAtIso: '2026-03-14T10:01:00.000Z'
  };

  function setup(initialData: Record<string, unknown>): void {
    TestBed.resetTestingModule();
    storage = new StorageStub();

    for (const [key, value] of Object.entries(initialData)) {
      storage.data.set(key, value);
    }

    document.documentElement.classList.remove('theme-dark');
    document.body.classList.remove('theme-dark');

    TestBed.configureTestingModule({
      providers: [
        PreferencesService,
        { provide: Storage, useValue: storage },
        { provide: DOCUMENT, useValue: document }
      ]
    });

    service = TestBed.inject(PreferencesService);
  }

  it('migrates existing preferences without deleting saved sessions', async () => {
    setup({
      [APP_PREFERENCES_STORAGE_KEY]: {
        userName: 'Ana',
        defaultHourlyRate: 25,
        workCenters: [{ id: 'center-1', name: 'Centro Norte', createdAtIso: '2026-03-10T08:00:00.000Z' }],
        activeWorkCenterId: 'center-1'
      },
      [WORK_SESSIONS_STORAGE_KEY]: [existingSession],
      [LEGACY_APP_STORAGE_RESET_VERSION_KEY]: 1
    });

    await service.ensureLoaded();

    expect(storage.data.get(WORK_SESSIONS_STORAGE_KEY)).toEqual([existingSession]);
    expect(storage.removeCalls).not.toContain(WORK_SESSIONS_STORAGE_KEY);
    expect(storage.data.get(APP_STORAGE_SCHEMA_VERSION_KEY)).toBe(1);
    expect(storage.removeCalls).toContain(LEGACY_APP_STORAGE_RESET_VERSION_KEY);
    expect(service.userName()).toBe('Ana');
    expect(service.darkMode()).toBe(true);
    expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
  });

  it('does not rewrite storage when the schema is already current', async () => {
    setup({
      [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
      [APP_PREFERENCES_STORAGE_KEY]: {
        userName: 'Luis',
        defaultHourlyRate: 18,
        darkMode: false,
        workCenters: [{ id: 'center-1', name: 'Centro Sur', createdAtIso: '2026-03-11T08:00:00.000Z' }],
        activeWorkCenterId: 'center-1'
      },
      [WORK_SESSIONS_STORAGE_KEY]: [existingSession]
    });

    await service.ensureLoaded();

    expect(storage.setCalls).toEqual([]);
    expect(storage.removeCalls).toEqual([]);
    expect(storage.data.get(WORK_SESSIONS_STORAGE_KEY)).toEqual([existingSession]);
    expect(service.userName()).toBe('Luis');
    expect(service.darkMode()).toBe(false);
    expect(document.documentElement.classList.contains('theme-dark')).toBe(false);
  });

  it('allows deleting the last work center and clears the active center', async () => {
    setup({
      [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
      [APP_PREFERENCES_STORAGE_KEY]: {
        userName: 'Luis',
        defaultHourlyRate: 18,
        darkMode: false,
        workCenters: [{ id: 'center-1', name: 'Centro Sur', createdAtIso: '2026-03-11T08:00:00.000Z' }],
        activeWorkCenterId: 'center-1'
      }
    });

    await service.ensureLoaded();

    const removedCenter = await service.removeWorkCenter('center-1');

    expect(removedCenter.name).toBe('Centro Sur');
    expect(service.workCenters()).toEqual([]);
    expect(service.activeWorkCenterId()).toBe('');
    expect(service.activeWorkCenter()).toBeNull();
    expect(storage.data.get(APP_PREFERENCES_STORAGE_KEY)).toEqual({
      userName: 'Luis',
      defaultHourlyRate: 18,
      darkMode: false,
      workCenters: [],
      activeWorkCenterId: ''
    });
  });

  describe('when the stored preferences cannot be read', () => {
    const currentPreferences = {
      userName: 'Luis',
      defaultHourlyRate: 18,
      darkMode: false,
      workCenters: [{ id: 'center-1', name: 'Centro Sur', createdAtIso: '2026-03-11T08:00:00.000Z' }],
      activeWorkCenterId: 'center-1'
    };

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      setup({
        [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
        [APP_PREFERENCES_STORAGE_KEY]: currentPreferences
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('rejects with a clear message, applies the default theme and does not become ready', async () => {
      storage.getFailures = 1;

      await expect(service.ensureLoaded()).rejects.toThrow('No se pudieron cargar las preferencias');

      expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
      expect(storage.setCalls).toEqual([]);
    });

    it('never overwrites the stored preferences with defaults', async () => {
      storage.getFailures = 1;

      await expect(service.update({ userName: 'Otro' })).rejects.toThrow('No se pudieron cargar');
      expect(storage.setCalls).toEqual([]);
      expect(storage.data.get(APP_PREFERENCES_STORAGE_KEY)).toEqual(currentPreferences);
    });

    it('retries on the next call and then works on the stored data', async () => {
      storage.getFailures = 1;
      await expect(service.ensureLoaded()).rejects.toThrow();

      await service.ensureLoaded();

      expect(service.userName()).toBe('Luis');
      expect(service.activeWorkCenterId()).toBe('center-1');
    });

    it('shares one in-flight load between concurrent callers', async () => {
      await Promise.all([service.ensureLoaded(), service.ensureLoaded(), service.ensureLoaded()]);

      expect(storage.getCalls).toBe(3); // schema version, preferences, stored sessions
    });

    it('creates the storage again when create() failed the first time', async () => {
      storage.createFailures = 1;
      await expect(service.ensureLoaded()).rejects.toThrow('No se pudieron cargar las preferencias');

      await service.ensureLoaded();

      expect(storage.createCalls).toBe(2);
      expect(service.userName()).toBe('Luis');
    });
  });

  describe('when the changes cannot be saved', () => {
    const currentPreferences = {
      userName: 'Luis',
      defaultHourlyRate: 18,
      darkMode: false,
      workCenters: [
        { id: 'center-1', name: 'Centro Sur', createdAtIso: '2026-03-11T08:00:00.000Z' },
        { id: 'center-2', name: 'Centro Norte', createdAtIso: '2026-03-12T08:00:00.000Z' }
      ],
      activeWorkCenterId: 'center-1'
    };

    beforeEach(async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      setup({
        [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
        [APP_PREFERENCES_STORAGE_KEY]: currentPreferences
      });
      await service.ensureLoaded();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it.each([
      ['update', () => service.update({ userName: 'Otro' })],
      ['setDarkMode', () => service.setDarkMode(true)],
      ['addWorkCenter', () => service.addWorkCenter('Centro Este')],
      ['updateWorkCenter', () => service.updateWorkCenter('center-1', 'Centro Oeste')],
      ['removeWorkCenter', () => service.removeWorkCenter('center-1')],
      ['setActiveWorkCenter', () => service.setActiveWorkCenter('center-2')]
    ])('%s explains the failure and leaves the state and theme untouched', async (_, mutate) => {
      storage.setFailures = 1;

      await expect(mutate()).rejects.toThrow(SAVE_ERROR_MESSAGE);

      expect(service.preferences()).toEqual(currentPreferences);
      expect(document.documentElement.classList.contains('theme-dark')).toBe(false);
    });

    it('does not apply a failed change together with the next successful save', async () => {
      storage.setFailures = 1;
      await expect(service.removeWorkCenter('center-1')).rejects.toThrow();

      await service.update({ userName: 'Otro' });

      expect(storage.data.get(APP_PREFERENCES_STORAGE_KEY)).toEqual({
        ...currentPreferences,
        userName: 'Otro'
      });
    });

    it('keeps every change when several are requested at once', async () => {
      await Promise.all([
        service.update({ defaultHourlyRate: 30 }),
        service.setDarkMode(true),
        service.setActiveWorkCenter('center-2')
      ]);

      const expected = {
        ...currentPreferences,
        defaultHourlyRate: 30,
        darkMode: true,
        activeWorkCenterId: 'center-2'
      };
      expect(service.preferences()).toEqual(expected);
      expect(storage.data.get(APP_PREFERENCES_STORAGE_KEY)).toEqual(expected);
    });
  });

  describe('legacy sessions without a work center', () => {
    const legacySession = {
      id: 'legacy-1',
      startIso: '2026-03-14T08:00:00.000Z',
      endIso: '2026-03-14T10:00:00.000Z',
      durationHours: 2,
      hourlyRate: 15,
      totalIncome: 30,
      createdAtIso: '2026-03-14T10:01:00.000Z'
    };
    const legacyCenter = {
      id: 'centro-principal',
      name: 'Centro principal',
      createdAtIso: '2026-01-01T00:00:00.000Z'
    };
    const otherCenter = { id: 'center-1', name: 'Centro Sur', createdAtIso: '2026-03-11T08:00:00.000Z' };

    it('exposes the legacy id used to re-home those sessions', () => {
      expect(LEGACY_WORK_CENTER_ID).toBe('centro-principal');
    });

    it('creates the legacy center, makes it active and persists it when it is the only reference', async () => {
      setup({
        [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
        [APP_PREFERENCES_STORAGE_KEY]: { userName: 'Ana', defaultHourlyRate: 10, darkMode: false },
        [WORK_SESSIONS_STORAGE_KEY]: [legacySession, { ...legacySession, id: 'legacy-2', workCenterId: '' }]
      });

      await service.ensureLoaded();

      expect(service.workCenters()).toEqual([legacyCenter]);
      expect(service.activeWorkCenterId()).toBe('centro-principal');
      expect((storage.data.get(APP_PREFERENCES_STORAGE_KEY) as { workCenters: unknown[] }).workCenters).toEqual([
        legacyCenter
      ]);
    });

    it('also creates it for sessions already stored under the legacy id', async () => {
      setup({
        [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
        [APP_PREFERENCES_STORAGE_KEY]: { userName: 'Ana', workCenters: [otherCenter], activeWorkCenterId: 'center-1' },
        [WORK_SESSIONS_STORAGE_KEY]: [{ ...legacySession, workCenterId: 'centro-principal' }]
      });

      await service.ensureLoaded();

      expect(service.workCenters().map((center) => center.id)).toEqual(['center-1', 'centro-principal']);
      expect(service.activeWorkCenterId()).toBe('center-1');
    });

    it('does not duplicate the center when it already exists', async () => {
      setup({
        [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
        [APP_PREFERENCES_STORAGE_KEY]: { userName: 'Ana', workCenters: [legacyCenter], activeWorkCenterId: 'centro-principal' },
        [WORK_SESSIONS_STORAGE_KEY]: [legacySession]
      });

      await service.ensureLoaded();

      expect(service.workCenters()).toEqual([legacyCenter]);
      expect(storage.setCalls).toEqual([]);
    });

    it('starts new users with zero centers', async () => {
      setup({});

      await service.ensureLoaded();

      expect(service.workCenters()).toEqual([]);
      expect(service.activeWorkCenterId()).toBe('');
    });

    it('does not bring the center back once it and its sessions were deleted', async () => {
      setup({
        [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
        [APP_PREFERENCES_STORAGE_KEY]: { userName: 'Ana' },
        [WORK_SESSIONS_STORAGE_KEY]: [legacySession]
      });
      await service.ensureLoaded();
      expect(service.workCenters()).toHaveLength(1);

      // The settings page removes the center's sessions first, then the center.
      storage.data.set(WORK_SESSIONS_STORAGE_KEY, []);
      await service.removeWorkCenter('centro-principal');

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [PreferencesService, { provide: Storage, useValue: storage }, { provide: DOCUMENT, useValue: document }]
      });
      const reloaded = TestBed.inject(PreferencesService);
      await reloaded.ensureLoaded();

      expect(reloaded.workCenters()).toEqual([]);
    });
  });

  it('keeps another center active when deleting the current center', async () => {
    setup({
      [APP_STORAGE_SCHEMA_VERSION_KEY]: 1,
      [APP_PREFERENCES_STORAGE_KEY]: {
        userName: 'Luis',
        defaultHourlyRate: 18,
        darkMode: false,
        workCenters: [
          { id: 'center-1', name: 'Centro Sur', createdAtIso: '2026-03-11T08:00:00.000Z' },
          { id: 'center-2', name: 'Centro Norte', createdAtIso: '2026-03-12T08:00:00.000Z' }
        ],
        activeWorkCenterId: 'center-1'
      }
    });

    await service.ensureLoaded();

    await service.removeWorkCenter('center-1');

    expect(service.activeWorkCenterId()).toBe('center-2');
    expect(service.activeWorkCenter()?.name).toBe('Centro Norte');
  });
});
