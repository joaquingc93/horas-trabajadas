import { computed, inject, Injectable, signal } from '@angular/core';

import { WorkSession } from '../models/work-session';
import { writeToStorage } from '../utils/storage-write.util';
import { SessionStorageService } from './session-storage.service';

@Injectable({ providedIn: 'root' })
export class SessionsStoreService {
  private readonly storage = inject(SessionStorageService);
  private readonly sessionsSignal = signal<WorkSession[]>([]);
  private readonly loadingSignal = signal<boolean>(false);
  private ready = false;
  private loadPromise: Promise<void> | null = null;
  private lastMutation: Promise<unknown> = Promise.resolve();

  readonly sessions = computed(() => this.sessionsSignal());
  readonly hasSessions = computed(() => this.sessionsSignal().length > 0);
  readonly loading = computed(() => this.loadingSignal());

  /**
   * Loads the stored sessions once. When the read fails the store stays not ready and rejects,
   * so no mutation can overwrite the stored data with an empty list; a later call retries.
   */
  ensureLoaded(): Promise<void> {
    if (this.ready) {
      return Promise.resolve();
    }

    if (this.loadPromise === null) {
      this.loadPromise = this.load().finally(() => {
        this.loadPromise = null;
      });
    }

    return this.loadPromise;
  }

  async add(
    startIso: string,
    endIso: string,
    hourlyRate: number,
    workCenterId: string
  ): Promise<WorkSession> {
    await this.ensureLoaded();
    this.validateDateRange(startIso, endIso);
    const normalizedRate = this.normalizeAmount(hourlyRate);
    if (normalizedRate < 0) {
      throw new Error('La tarifa por hora no puede ser negativa.');
    }

    const durationHours = this.calculateDuration(startIso, endIso);
    const totalIncome = this.calculateTotalIncome(durationHours, normalizedRate);
    const normalizedWorkCenterId = this.sanitizeWorkCenterId(workCenterId);
    const newSession: WorkSession = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}`,
      workCenterId: normalizedWorkCenterId,
      startIso,
      endIso,
      durationHours,
      hourlyRate: normalizedRate,
      totalIncome,
      createdAtIso: new Date().toISOString()
    };
    return this.runExclusive(async () => {
      await this.persist([newSession, ...this.sessionsSignal()]);
      return newSession;
    });
  }

  async update(id: string, startIso: string, endIso: string, hourlyRate: number): Promise<WorkSession> {
    await this.ensureLoaded();
    this.validateDateRange(startIso, endIso);

    const normalizedRate = this.normalizeAmount(hourlyRate);
    if (normalizedRate < 0) {
      throw new Error('La tarifa por hora no puede ser negativa.');
    }

    const durationHours = this.calculateDuration(startIso, endIso);
    const totalIncome = this.calculateTotalIncome(durationHours, normalizedRate);

    return this.runExclusive(async () => {
      const existing = this.sessionsSignal();
      const index = existing.findIndex((session) => session.id === id);
      if (index < 0) {
        throw new Error('No se encontró la sesión a editar.');
      }

      const nextSession: WorkSession = {
        ...existing[index],
        startIso,
        endIso,
        durationHours,
        hourlyRate: normalizedRate,
        totalIncome
      };

      const updated = [...existing];
      updated[index] = nextSession;
      await this.persist(updated);

      return nextSession;
    });
  }

  async remove(id: string): Promise<void> {
    await this.ensureLoaded();
    await this.runExclusive(() =>
      this.persist(this.sessionsSignal().filter((session) => session.id !== id))
    );
  }

  countByWorkCenterId(workCenterId: string): number {
    const normalizedId = workCenterId.trim();
    if (!normalizedId) {
      return 0;
    }

    return this.sessionsSignal().filter((session) => session.workCenterId === normalizedId).length;
  }

  async removeByWorkCenterId(workCenterId: string): Promise<number> {
    await this.ensureLoaded();

    const normalizedId = this.sanitizeWorkCenterId(workCenterId);
    return this.runExclusive(async () => {
      const existing = this.sessionsSignal();
      const updated = existing.filter((session) => session.workCenterId !== normalizedId);
      const removedCount = existing.length - updated.length;

      if (removedCount > 0) {
        await this.persist(updated);
      }

      return removedCount;
    });
  }

  async clear(): Promise<void> {
    await this.ensureLoaded();
    await this.runExclusive(async () => {
      await writeToStorage(() => this.storage.clear());
      this.sessionsSignal.set([]);
    });
  }

  /** Saves first, so the list never shows a change that is not stored. */
  private async persist(sessions: WorkSession[]): Promise<void> {
    await writeToStorage(() => this.storage.saveAll(sessions));
    this.sessionsSignal.set(sessions);
  }

  /** Runs mutations one at a time, so each one starts from the result of the previous one. */
  private runExclusive<T>(mutation: () => Promise<T>): Promise<T> {
    const result = this.lastMutation.then(mutation);
    this.lastMutation = result.catch(() => undefined);
    return result;
  }

  private async load(): Promise<void> {
    this.loadingSignal.set(true);
    try {
      const stored = await this.storage.readAll();
      this.sessionsSignal.set(stored);
      this.ready = true;
    } catch (error) {
      console.error('No se pudo cargar el historial', error);
      throw new Error('No se pudo cargar el historial. Cierra y vuelve a abrir la app e inténtalo de nuevo.');
    } finally {
      this.loadingSignal.set(false);
    }
  }

  private validateDateRange(startIso: string, endIso: string): void {
    const startTime = new Date(startIso).getTime();
    const endTime = new Date(endIso).getTime();
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
      throw new Error('La fecha y hora de salida debe ser posterior a la de entrada.');
    }
  }

  private sanitizeWorkCenterId(value: string): string {
    const normalized = value.trim();
    if (!normalized) {
      throw new Error('Debes seleccionar un centro de trabajo activo.');
    }
    return normalized;
  }

  private calculateDuration(startIso: string, endIso: string): number {
    const startTime = new Date(startIso).getTime();
    const endTime = new Date(endIso).getTime();
    const diffMs = endTime - startTime;
    const hours = diffMs / (1000 * 60 * 60);
    return this.normalizeAmount(hours);
  }

  private calculateTotalIncome(durationHours: number, hourlyRate: number): number {
    return this.normalizeAmount(durationHours * hourlyRate);
  }

  private normalizeAmount(value: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }
    return Math.round(value * 100) / 100;
  }
}
