import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Storage } from '@ionic/storage-angular';

import {
  APP_PREFERENCES_STORAGE_KEY,
  AppPreferences,
  DEFAULT_APP_PREFERENCES
} from '../models/app-preferences';
import { LEGACY_WORK_CENTER, LEGACY_WORK_CENTER_ID, WorkCenter } from '../models/work-center';
import { WORK_SESSIONS_STORAGE_KEY } from '../models/work-session';
import { writeToStorage } from '../utils/storage-write.util';

const APP_STORAGE_SCHEMA_VERSION_KEY = 'app-storage-schema-version';
const APP_STORAGE_SCHEMA_VERSION = 1;
const LEGACY_APP_STORAGE_RESET_VERSION_KEY = 'app-storage-reset-version';

type PreferencesInput = Partial<Pick<AppPreferences, 'userName' | 'defaultHourlyRate' | 'darkMode'>>;

@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly documentRef = inject(DOCUMENT);
  private readonly storage = inject(Storage);
  private initPromise: Promise<unknown> | null = null;
  private loadPromise: Promise<void> | null = null;
  private lastMutation: Promise<unknown> = Promise.resolve();
  private readonly preferencesSignal = signal<AppPreferences>(DEFAULT_APP_PREFERENCES);
  private readonly readySignal = signal(false);

  readonly preferences = computed(() => this.preferencesSignal());
  readonly userName = computed(() => this.preferencesSignal().userName);
  readonly defaultHourlyRate = computed(() => this.preferencesSignal().defaultHourlyRate);
  readonly darkMode = computed(() => this.preferencesSignal().darkMode);
  readonly workCenters = computed(() => this.preferencesSignal().workCenters);
  readonly activeWorkCenterId = computed(() => this.preferencesSignal().activeWorkCenterId);
  readonly activeWorkCenter = computed(() => {
    const current = this.preferencesSignal();
    return current.workCenters.find((center) => center.id === current.activeWorkCenterId) ?? null;
  });

  /**
   * Loads the stored preferences once. When the read fails the service stays not ready and
   * rejects, so no mutation can overwrite the stored preferences with defaults; a later call
   * retries.
   */
  ensureLoaded(): Promise<void> {
    if (this.readySignal()) {
      return Promise.resolve();
    }

    if (this.loadPromise === null) {
      this.loadPromise = this.load().finally(() => {
        this.loadPromise = null;
      });
    }

    return this.loadPromise;
  }

  async update(partial: PreferencesInput): Promise<AppPreferences> {
    await this.ensureLoaded();

    return this.runExclusive(async () => {
      const current = this.preferencesSignal();
      const next: AppPreferences = {
        ...current,
        ...partial,
        userName: partial.userName ?? current.userName,
        defaultHourlyRate:
          partial.defaultHourlyRate !== undefined
            ? this.sanitizeHourlyRate(partial.defaultHourlyRate)
            : current.defaultHourlyRate,
        darkMode: partial.darkMode ?? current.darkMode,
        workCenters: current.workCenters,
        activeWorkCenterId: current.activeWorkCenterId
      };

      await this.persist(next);
      return next;
    });
  }

  async addWorkCenter(name: string): Promise<WorkCenter> {
    await this.ensureLoaded();

    return this.runExclusive(async () => {
      const normalizedName = this.sanitizeWorkCenterName(name);

      const current = this.preferencesSignal();
      const duplicated = this.hasDuplicatedWorkCenterName(current.workCenters, normalizedName);
      if (duplicated) {
        throw new Error('Ese centro ya existe.');
      }

      const newCenter: WorkCenter = {
        id: this.buildWorkCenterId(normalizedName),
        name: normalizedName,
        createdAtIso: new Date().toISOString()
      };

      const next: AppPreferences = {
        ...current,
        workCenters: [newCenter, ...current.workCenters],
        activeWorkCenterId: current.activeWorkCenterId || newCenter.id
      };

      await this.persist(next);
      return newCenter;
    });
  }

  async updateWorkCenter(id: string, name: string): Promise<WorkCenter> {
    await this.ensureLoaded();

    return this.runExclusive(async () => {
      const centerId = id.trim();
      if (!centerId) {
        throw new Error('No se encontró el centro a editar.');
      }

      const normalizedName = this.sanitizeWorkCenterName(name);
      const current = this.preferencesSignal();
      const centerIndex = current.workCenters.findIndex((center) => center.id === centerId);
      if (centerIndex < 0) {
        throw new Error('No se encontró el centro a editar.');
      }

      const duplicated = this.hasDuplicatedWorkCenterName(current.workCenters, normalizedName, centerId);
      if (duplicated) {
        throw new Error('Ese centro ya existe.');
      }

      const nextCenter: WorkCenter = {
        ...current.workCenters[centerIndex],
        name: normalizedName
      };

      const nextWorkCenters = [...current.workCenters];
      nextWorkCenters[centerIndex] = nextCenter;

      const next: AppPreferences = {
        ...current,
        workCenters: nextWorkCenters,
        activeWorkCenterId: current.activeWorkCenterId
      };

      await this.persist(next);
      return nextCenter;
    });
  }

  async removeWorkCenter(id: string): Promise<WorkCenter> {
    await this.ensureLoaded();

    return this.runExclusive(async () => {
      const centerId = id.trim();
      if (!centerId) {
        throw new Error('No se encontró el centro a eliminar.');
      }

      const current = this.preferencesSignal();
      const centerToRemove = current.workCenters.find((center) => center.id === centerId);
      if (!centerToRemove) {
        throw new Error('No se encontró el centro a eliminar.');
      }

      const nextWorkCenters = current.workCenters.filter((center) => center.id !== centerId);
      const activeWorkCenterId = this.resolveActiveWorkCenterId(
        current.activeWorkCenterId === centerId ? '' : current.activeWorkCenterId,
        nextWorkCenters
      );

      const next: AppPreferences = {
        ...current,
        workCenters: nextWorkCenters,
        activeWorkCenterId
      };

      await this.persist(next);
      return centerToRemove;
    });
  }

  async setActiveWorkCenter(id: string): Promise<void> {
    await this.ensureLoaded();

    await this.runExclusive(async () => {
      const normalizedId = id.trim();
      const current = this.preferencesSignal();
      const exists = current.workCenters.some((center) => center.id === normalizedId);
      if (!exists) {
        throw new Error('No se encontró el centro de trabajo seleccionado.');
      }

      const next: AppPreferences = {
        ...current,
        activeWorkCenterId: normalizedId
      };

      await this.persist(next);
    });
  }

  async setDarkMode(value: boolean): Promise<void> {
    await this.update({ darkMode: value });
  }

  /** Saves first, so the app never shows a change that is not stored. */
  private async persist(next: AppPreferences): Promise<void> {
    await writeToStorage(() => this.storage.set(APP_PREFERENCES_STORAGE_KEY, next));
    this.preferencesSignal.set(next);
    this.applyTheme(next.darkMode);
  }

  /** Runs mutations one at a time, so each one starts from the result of the previous one. */
  private runExclusive<T>(mutation: () => Promise<T>): Promise<T> {
    const result = this.lastMutation.then(mutation);
    this.lastMutation = result.catch(() => undefined);
    return result;
  }

  private async load(): Promise<void> {
    try {
      await this.ensureStorageCreated();
      const normalized = await this.migrateStorageIfNeeded();
      this.preferencesSignal.set(normalized);
      this.applyTheme(normalized.darkMode);
      this.readySignal.set(true);
    } catch (error) {
      console.error('No se pudieron cargar las preferencias', error);
      this.applyTheme(DEFAULT_APP_PREFERENCES.darkMode);
      throw new Error(
        'No se pudieron cargar las preferencias. Cierra y vuelve a abrir la app e inténtalo de nuevo.'
      );
    }
  }

  // create() is retried on the next load if it fails, instead of caching the rejection forever.
  private ensureStorageCreated(): Promise<unknown> {
    if (this.initPromise === null) {
      this.initPromise = this.storage.create().catch((error: unknown) => {
        this.initPromise = null;
        throw error;
      });
    }

    return this.initPromise;
  }

  private async migrateStorageIfNeeded(): Promise<AppPreferences> {
    const storageSchemaVersion = await this.storage.get(APP_STORAGE_SCHEMA_VERSION_KEY);
    const storedPreferences = await this.storage.get(APP_PREFERENCES_STORAGE_KEY);
    const storedSessions = await this.storage.get(WORK_SESSIONS_STORAGE_KEY);
    const basePreferences = this.normalizePreferences(storedPreferences);
    const normalizedPreferences = this.withLegacyWorkCenter(basePreferences, storedSessions);

    if (storageSchemaVersion === APP_STORAGE_SCHEMA_VERSION) {
      if (normalizedPreferences !== basePreferences) {
        await this.storage.set(APP_PREFERENCES_STORAGE_KEY, normalizedPreferences);
      }
      return normalizedPreferences;
    }

    await this.storage.set(APP_PREFERENCES_STORAGE_KEY, normalizedPreferences);
    await this.storage.set(APP_STORAGE_SCHEMA_VERSION_KEY, APP_STORAGE_SCHEMA_VERSION);
    await this.storage.remove(LEGACY_APP_STORAGE_RESET_VERSION_KEY);

    return normalizedPreferences;
  }

  private applyTheme(isDark: boolean): void {
    const html = this.documentRef.documentElement;
    const body = this.documentRef.body;

    html.classList.toggle('theme-dark', isDark);
    body.classList.toggle('theme-dark', isDark);
  }

  private normalizePreferences(value: unknown): AppPreferences {
    if (!this.isRecord(value)) {
      return DEFAULT_APP_PREFERENCES;
    }

    const userName = typeof value['userName'] === 'string' ? value['userName'].trim() : '';
    const defaultHourlyRate = this.sanitizeHourlyRate(value['defaultHourlyRate']);
    const darkMode =
      typeof value['darkMode'] === 'boolean' ? value['darkMode'] : DEFAULT_APP_PREFERENCES.darkMode;
    const workCenters = this.sanitizeWorkCenters(value['workCenters']);
    const storedActiveCenterId = typeof value['activeWorkCenterId'] === 'string' ? value['activeWorkCenterId'] : '';
    const activeWorkCenterId = this.resolveActiveWorkCenterId(storedActiveCenterId, workCenters);

    return {
      userName,
      defaultHourlyRate,
      darkMode,
      workCenters,
      activeWorkCenterId
    };
  }

  // Older versions stored sessions without a work center (or under the legacy id) while keeping
  // no matching center; recreate it so those sessions stay visible and selectable.
  private withLegacyWorkCenter(preferences: AppPreferences, storedSessions: unknown): AppPreferences {
    const hasLegacyCenter = preferences.workCenters.some((center) => center.id === LEGACY_WORK_CENTER_ID);
    if (hasLegacyCenter || !this.hasLegacySessions(storedSessions)) {
      return preferences;
    }

    return {
      ...preferences,
      workCenters: [...preferences.workCenters, { ...LEGACY_WORK_CENTER }],
      activeWorkCenterId: preferences.activeWorkCenterId || LEGACY_WORK_CENTER_ID
    };
  }

  private hasLegacySessions(storedSessions: unknown): boolean {
    if (!Array.isArray(storedSessions)) {
      return false;
    }

    return storedSessions.some((session) => {
      if (!this.isRecord(session)) {
        return false;
      }

      const workCenterId = session['workCenterId'];
      return typeof workCenterId !== 'string' || workCenterId === '' || workCenterId === LEGACY_WORK_CENTER_ID;
    });
  }

  private sanitizeWorkCenters(value: unknown): WorkCenter[] {
    if (!Array.isArray(value)) {
      return [];
    }

    const byId = new Map<string, WorkCenter>();

    for (const rawCenter of value) {
      const center = this.normalizeWorkCenter(rawCenter);
      if (!center || byId.has(center.id)) {
        continue;
      }

      byId.set(center.id, center);
    }

    return byId.size > 0 ? Array.from(byId.values()) : [];
  }

  private normalizeWorkCenter(value: unknown): WorkCenter | null {
    if (!this.isRecord(value)) {
      return null;
    }

    const id = typeof value['id'] === 'string' ? value['id'].trim() : '';
    const name = typeof value['name'] === 'string' ? value['name'].trim() : '';
    const createdAtIso =
      typeof value['createdAtIso'] === 'string' && Number.isFinite(new Date(value['createdAtIso']).getTime())
        ? value['createdAtIso']
        : new Date().toISOString();

    if (!id || !name) {
      return null;
    }

    return {
      id,
      name,
      createdAtIso
    };
  }

  private resolveActiveWorkCenterId(activeId: string, workCenters: WorkCenter[]): string {
    const exists = workCenters.some((center) => center.id === activeId);
    if (exists) {
      return activeId;
    }

    return workCenters[0]?.id ?? '';
  }

  private buildWorkCenterId(name: string): string {
    const slug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const suffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : `${Date.now()}`;

    return `${slug || 'centro'}-${suffix}`;
  }

  private sanitizeWorkCenterName(name: string): string {
    const normalizedName = name.trim().replace(/\s+/g, ' ');
    if (!normalizedName) {
      throw new Error('El nombre del centro es obligatorio.');
    }

    if (normalizedName.length > 60) {
      throw new Error('El nombre del centro no puede superar los 60 caracteres.');
    }

    return normalizedName;
  }

  private hasDuplicatedWorkCenterName(
    workCenters: WorkCenter[],
    normalizedName: string,
    excludedId: string | null = null
  ): boolean {
    const normalizedLowerName = normalizedName.toLocaleLowerCase('es-ES');
    return workCenters.some((center) => {
      if (excludedId && center.id === excludedId) {
        return false;
      }

      return center.name.toLocaleLowerCase('es-ES') === normalizedLowerName;
    });
  }

  private sanitizeHourlyRate(value: unknown): number {
    const amount = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(amount) || amount < 0) {
      return DEFAULT_APP_PREFERENCES.defaultHourlyRate;
    }
    return Math.round(amount * 100) / 100;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
