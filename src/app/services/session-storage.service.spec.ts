import { TestBed } from '@angular/core/testing';
import { Storage } from '@ionic/storage-angular';

import { WORK_SESSIONS_STORAGE_KEY } from '../models/work-session';
import { SessionStorageService } from './session-storage.service';

class StorageStub {
  readonly data = new Map<string, unknown>();
  createCalls = 0;
  createFailures = 0;

  async create(): Promise<this> {
    this.createCalls += 1;
    if (this.createFailures > 0) {
      this.createFailures -= 1;
      throw new Error('create failed');
    }
    return this;
  }

  async get(key: string): Promise<unknown> {
    return this.data.has(key) ? this.data.get(key) : null;
  }

  async set(key: string, value: unknown): Promise<void> {
    this.data.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.data.delete(key);
  }
}

describe('SessionStorageService', () => {
  let storage: StorageStub;
  let service: SessionStorageService;

  const rawSession = {
    id: 'raw-1',
    startIso: '2026-03-14T08:00:00.000Z',
    endIso: '2026-03-14T10:00:00.000Z',
    durationHours: 2,
    hourlyRate: 15,
    totalIncome: 30,
    createdAtIso: '2026-03-14T10:01:00.000Z'
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    storage = new StorageStub();
    TestBed.configureTestingModule({
      providers: [SessionStorageService, { provide: Storage, useValue: storage }]
    });
    service = TestBed.inject(SessionStorageService);
  });

  it('keeps legacy sessions without a work center under the legacy center id', async () => {
    storage.data.set(WORK_SESSIONS_STORAGE_KEY, [
      rawSession,
      { ...rawSession, id: 'raw-2', workCenterId: '' },
      { ...rawSession, id: 'raw-3', workCenterId: 'center-1' }
    ]);

    const sessions = await service.readAll();

    expect(sessions.map((session) => [session.id, session.workCenterId])).toEqual([
      ['raw-1', 'centro-principal'],
      ['raw-2', 'centro-principal'],
      ['raw-3', 'center-1']
    ]);
  });

  it('still drops entries that are not sessions at all', async () => {
    storage.data.set(WORK_SESSIONS_STORAGE_KEY, [{ id: 'x' }, 'junk', null]);

    expect(await service.readAll()).toEqual([]);
  });

  it('creates the storage again after a failed create()', async () => {
    storage.createFailures = 1;

    await expect(service.readAll()).rejects.toThrow('create failed');
    await expect(service.readAll()).resolves.toEqual([]);

    expect(storage.createCalls).toBe(2);
  });
});
