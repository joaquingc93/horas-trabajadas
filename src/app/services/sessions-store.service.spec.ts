import { TestBed } from '@angular/core/testing';

import { WorkSession } from '../models/work-session';
import { SAVE_ERROR_MESSAGE } from '../utils/storage-write.util';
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

  it.each([
    ['add', () => store.add('2026-03-15T08:00:00.000Z', '2026-03-15T10:00:00.000Z', 10, 'center-1')],
    ['update', () => store.update('stored-1', '2026-03-20T08:00:00.000Z', '2026-03-20T10:00:00.000Z', 9)],
    ['remove', () => store.remove('stored-1')],
    ['removeByWorkCenterId', () => store.removeByWorkCenterId('center-1')]
  ])('leaves the list untouched when %s cannot be saved', async (_, mutate) => {
    await store.ensureLoaded();
    saveAll.mockRejectedValueOnce(new Error('No space left'));

    await expect(mutate()).rejects.toThrow(SAVE_ERROR_MESSAGE);

    expect(store.sessions()).toEqual([stored]);
  });

  it('leaves the list untouched when clear fails', async () => {
    await store.ensureLoaded();
    clear.mockRejectedValueOnce(new Error('No space left'));

    await expect(store.clear()).rejects.toThrow(SAVE_ERROR_MESSAGE);

    expect(store.sessions()).toEqual([stored]);
  });

  it('does not apply a failed removal together with the next successful save', async () => {
    await store.ensureLoaded();
    saveAll.mockRejectedValueOnce(new Error('No space left'));
    await expect(store.remove('stored-1')).rejects.toThrow();

    const created = await store.add('2026-03-15T08:00:00.000Z', '2026-03-15T10:00:00.000Z', 10, 'center-1');

    expect(saveAll.mock.lastCall?.[0].map((session) => session.id)).toEqual([created.id, 'stored-1']);
  });

  it('keeps every change when several are requested at once', async () => {
    saveAll.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 5)));

    const [first, second] = await Promise.all([
      store.add('2026-03-15T08:00:00.000Z', '2026-03-15T10:00:00.000Z', 10, 'center-1'),
      store.add('2026-03-16T08:00:00.000Z', '2026-03-16T10:00:00.000Z', 10, 'center-1'),
      store.remove('stored-1')
    ]);

    expect(store.sessions().map((session) => session.id)).toEqual([second.id, first.id]);
    expect(saveAll.mock.lastCall?.[0]).toEqual(store.sessions());
  });
});
