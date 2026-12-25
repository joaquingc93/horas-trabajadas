import { TestBed } from '@angular/core/testing';

import { WorkSession } from '../models/work-session';
import { SessionStorageService } from './session-storage.service';
import { SessionsStoreService } from './sessions-store.service';

describe('SessionsStoreService', () => {
  const stored: WorkSession = {
    id: 'stored-1',
    workCenterId: 'center-1',
    startIso: '2026-03-14T08:00:00.000Z',
    endIso: '2026-03-14T10:00:00.000Z',
    durationHours: 2,
    hourlyRate: 15,
    totalIncome: 30,
    createdAtIso: '2026-03-14T10:01:00.000Z'
  };

  let readAll: ReturnType<typeof vi.fn<() => Promise<WorkSession[]>>>;
  let saveAll: ReturnType<typeof vi.fn<(sessions: WorkSession[]) => Promise<void>>>;
  let clear: ReturnType<typeof vi.fn<() => Promise<void>>>;
  let store: SessionsStoreService;

  beforeEach(() => {
    readAll = vi.fn<() => Promise<WorkSession[]>>().mockResolvedValue([stored]);
    saveAll = vi.fn<(sessions: WorkSession[]) => Promise<void>>().mockResolvedValue(undefined);
    clear = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: SessionStorageService, useValue: { readAll, saveAll, clear } }]
    });
    store = TestBed.inject(SessionsStoreService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shares one in-flight read between concurrent callers', async () => {
    await Promise.all([store.ensureLoaded(), store.ensureLoaded(), store.ensureLoaded()]);

    expect(readAll).toHaveBeenCalledTimes(1);
    expect(store.sessions()).toEqual([stored]);
  });

  it('rejects with a clear message and does not mark itself ready when the read fails', async () => {
    readAll.mockRejectedValueOnce(new Error('disk failure'));

    await expect(store.ensureLoaded()).rejects.toThrow('No se pudo cargar el historial');

    expect(store.loading()).toBe(false);
    expect(store.sessions()).toEqual([]);
  });

  it('never overwrites stored sessions when the read failed', async () => {
    readAll.mockRejectedValue(new Error('disk failure'));

    await expect(
      store.add('2026-03-15T08:00:00.000Z', '2026-03-15T10:00:00.000Z', 10, 'center-1')
    ).rejects.toThrow('No se pudo cargar el historial');
    await expect(store.remove('stored-1')).rejects.toThrow('No se pudo cargar el historial');
    await expect(store.removeByWorkCenterId('center-1')).rejects.toThrow();
    await expect(store.clear()).rejects.toThrow();

    expect(saveAll).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it('retries the read on the next call and then keeps the stored sessions on write', async () => {
    readAll.mockRejectedValueOnce(new Error('disk failure'));
    await expect(store.ensureLoaded()).rejects.toThrow();

    const created = await store.add(
      '2026-03-15T08:00:00.000Z',
      '2026-03-15T10:00:00.000Z',
      10,
      'center-1'
    );

    expect(readAll).toHaveBeenCalledTimes(2);
    expect(saveAll).toHaveBeenCalledTimes(1);
    expect(saveAll.mock.calls[0][0].map((session) => session.id)).toEqual([created.id, 'stored-1']);
  });
});
