import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';

import { IonContent, IonIcon, IonModal } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, chevronForwardOutline, closeOutline } from 'ionicons/icons';

import { WorkCenter } from '../../models/work-center';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import { parseRate } from '../../utils/shift.util';

type SheetKind = 'add' | 'edit' | 'name' | 'rate';

interface SheetForm {
  title: string;
  label: string;
  save: string;
}

const SHEET_FORMS: Record<SheetKind, SheetForm> = {
  add: { title: 'Añadir centro', label: 'Nombre del centro', save: 'Añadir centro' },
  edit: { title: 'Editar centro', label: 'Nombre del centro', save: 'Guardar nombre' },
  name: { title: 'Tu nombre', label: 'Nombre', save: 'Guardar nombre' },
  rate: { title: 'Tarifa habitual', label: 'Importe por hora, en $', save: 'Guardar tarifa' },
};

const TOAST_MS = 3200;

@Component({
  selector: 'app-usuario-page',
  imports: [IonContent, IonIcon, IonModal],
  templateUrl: './usuario.page.html',
  styleUrl: './usuario.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsuarioPage {
  private readonly preferences = inject(PreferencesService);
  private readonly sessionsStore = inject(SessionsStoreService);
  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;
  /** Without the stored sessions the counts would be wrong, so they are not shown. */
  private readonly sessionsReady = signal(false);

  protected readonly message = signal<string | null>(null);
  protected readonly pageError = signal<string | null>(null);
  protected readonly sheetOpen = signal(false);
  protected readonly sheet = signal<SheetKind>('add');
  protected readonly draft = signal('');
  protected readonly sheetError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly editingCenterId = signal('');
  protected readonly pendingDeleteCenterId = signal<string | null>(null);
  protected readonly pendingDeleteSessionsCount = signal(0);
  protected readonly activatingCenterId = signal<string | null>(null);
  protected readonly changingTheme = signal(false);

  protected readonly darkMode = computed(() => this.preferences.darkMode());
  protected readonly userName = computed(() => this.preferences.userName());
  protected readonly usualRate = computed(
    () => `$${this.preferences.defaultHourlyRate().toFixed(2)} por hora`,
  );
  protected readonly centers = computed(() => {
    const activeId = this.preferences.activeWorkCenterId();
    const ready = this.sessionsReady();

    return this.preferences.workCenters().map((center) => {
      const active = center.id === activeId;
      const count = ready ? this.countLabel(this.sessionsStore.countByWorkCenterId(center.id)) : '';
      return { center, active, info: [active ? 'Activo' : '', count].filter(Boolean).join(' · ') };
    });
  });

  protected readonly form = computed(() => SHEET_FORMS[this.sheet()]);
  private readonly duplicatedName = computed(() => {
    const kind = this.sheet();
    if (kind !== 'add' && kind !== 'edit') {
      return false;
    }

    const name = this.normalizeName(this.draft());
    return this.preferences
      .workCenters()
      .some(
        (center) =>
          !(kind === 'edit' && center.id === this.editingCenterId()) &&
          this.normalizeName(center.name) === name,
      );
  });
  private readonly invalidRate = computed(
    () => this.sheet() === 'rate' && parseRate(this.draft()) === null,
  );
  protected readonly draftInvalid = computed(() => {
    // The user name is optional.
    if (this.sheet() === 'name') {
      return false;
    }

    return !this.draft().trim() || this.duplicatedName() || this.invalidRate();
  });
  protected readonly hint = computed(() => {
    if (this.duplicatedName()) {
      return { text: 'Ya tienes un centro con ese nombre.', error: true };
    }

    if (this.sheet() !== 'rate') {
      return { text: '', error: false };
    }

    return this.draft().trim() && this.invalidRate()
      ? { text: 'Escribe un número, por ejemplo 20.00', error: true }
      : { text: 'Se propone en cada jornada nueva. Las ya guardadas no cambian.', error: false };
  });
  protected readonly confirmingDelete = computed(() => this.pendingDeleteCenterId() !== null);
  protected readonly deleteQuestion = computed(() => {
    const center = this.preferences
      .workCenters()
      .find((item) => item.id === this.pendingDeleteCenterId());
    if (!center) {
      return '';
    }

    const count = this.pendingDeleteSessionsCount();
    const sessions = count === 0 ? '' : count === 1 ? ' y su jornada' : ` y sus ${count} jornadas`;
    return `¿Eliminar ${center.name}${sessions}? No se puede deshacer.`;
  });

  constructor() {
    addIcons({
      'add-outline': addOutline,
      'chevron-forward-outline': chevronForwardOutline,
      'close-outline': closeOutline,
    });

    inject(DestroyRef).onDestroy(() => this.clearToastTimeout());
    void this.initialize();
  }

  ionViewWillEnter(): void {
    void this.initialize();
  }

  /** Blocks backdrop, gesture and back button dismissal while a write is in progress. */
  protected readonly canDismissSheet = async (): Promise<boolean> => !this.busy();

  protected async openSheet(kind: SheetKind, center?: WorkCenter): Promise<void> {
    try {
      // Editing values that were never read could overwrite the stored ones.
      await this.preferences.ensureLoaded();
    } catch (error) {
      this.pageError.set(this.errorText(error, 'No se pudieron cargar los datos.'));
      return;
    }

    const drafts: Record<SheetKind, () => string> = {
      add: () => '',
      edit: () => center?.name ?? '',
      name: () => this.preferences.userName(),
      rate: () => this.preferences.defaultHourlyRate().toFixed(2),
    };

    this.sheet.set(kind);
    this.editingCenterId.set(center?.id ?? '');
    this.draft.set(drafts[kind]());
    this.sheetError.set(null);
    this.cancelDelete();
    this.sheetOpen.set(true);
  }

  protected closeSheet(): void {
    if (this.busy()) {
      return;
    }

    this.sheetOpen.set(false);
    this.sheetError.set(null);
    this.cancelDelete();
  }

  protected onDraftInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.draft.set(event.target.value);
      this.sheetError.set(null);
    }
  }

  protected async saveSheet(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.busy() || this.draftInvalid()) {
      return;
    }

    const kind = this.sheet();
    const value = this.draft().trim();
    this.busy.set(true);
    this.sheetError.set(null);

    try {
      let done: string;
      if (kind === 'add') {
        await this.preferences.addWorkCenter(value);
        done = 'Centro añadido';
      } else if (kind === 'edit') {
        await this.preferences.updateWorkCenter(this.editingCenterId(), value);
        done = 'Nombre guardado';
      } else if (kind === 'name') {
        await this.preferences.update({ userName: value });
        done = 'Nombre guardado';
      } else {
        await this.preferences.update({ defaultHourlyRate: parseRate(value) ?? undefined });
        done = 'Tarifa guardada';
      }

      this.busy.set(false);
      this.closeSheet();
      this.showMessage(done);
    } catch (error) {
      this.sheetError.set(this.errorText(error, 'No se pudieron guardar los cambios.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async askDelete(): Promise<void> {
    const centerId = this.editingCenterId();
    if (!centerId || this.busy()) {
      return;
    }

    this.sheetError.set(null);

    try {
      await this.sessionsStore.ensureLoaded();
    } catch (error) {
      // Without the stored sessions the warning would show a wrong count, so do not offer deletion.
      this.sheetError.set(this.errorText(error, 'No se pudo cargar el historial.'));
      return;
    }

    this.sessionsReady.set(true);
    this.pendingDeleteSessionsCount.set(this.sessionsStore.countByWorkCenterId(centerId));
    this.pendingDeleteCenterId.set(centerId);
  }

  protected cancelDelete(): void {
    if (this.busy()) {
      return;
    }

    this.pendingDeleteCenterId.set(null);
    this.pendingDeleteSessionsCount.set(0);
  }

  protected async confirmDelete(): Promise<void> {
    const centerId = this.pendingDeleteCenterId();
    if (!centerId || this.busy()) {
      return;
    }

    if (!this.preferences.workCenters().some((center) => center.id === centerId)) {
      this.sheetError.set('No se encontró el centro a eliminar.');
      return;
    }

    this.busy.set(true);
    this.sheetError.set(null);
    let removedSessionsCount = 0;

    try {
      removedSessionsCount = await this.sessionsStore.removeByWorkCenterId(centerId);
      await this.preferences.removeWorkCenter(centerId);
      this.busy.set(false);
      this.closeSheet();
      this.showMessage('Centro eliminado');
    } catch (error) {
      this.sheetError.set(
        removedSessionsCount > 0
          ? `Historial del centro eliminado (${removedSessionsCount === 1 ? '1 sesión' : `${removedSessionsCount} sesiones`}), pero no se pudo eliminar el centro. Inténtalo de nuevo.`
          : this.errorText(error, 'No se pudo eliminar el centro.'),
      );
      this.pendingDeleteSessionsCount.set(this.sessionsStore.countByWorkCenterId(centerId));
    } finally {
      this.busy.set(false);
    }
  }

  protected async activateCenter(center: WorkCenter): Promise<void> {
    if (this.preferences.activeWorkCenterId() === center.id || this.activatingCenterId()) {
      return;
    }

    this.activatingCenterId.set(center.id);
    this.pageError.set(null);

    try {
      await this.preferences.setActiveWorkCenter(center.id);
      this.showMessage(`Centro activo: ${center.name}`);
    } catch (error) {
      this.pageError.set(this.errorText(error, 'No se pudo activar el centro.'));
    } finally {
      this.activatingCenterId.set(null);
    }
  }

  protected async toggleTheme(): Promise<void> {
    if (this.changingTheme()) {
      return;
    }

    this.changingTheme.set(true);
    this.pageError.set(null);

    try {
      await this.preferences.setDarkMode(!this.darkMode());
    } catch (error) {
      console.error('No se pudo cambiar el tema', error);
      this.pageError.set(this.errorText(error, 'No se pudo cambiar el tema.'));
    } finally {
      this.changingTheme.set(false);
    }
  }

  private countLabel(count: number): string {
    return count === 1 ? '1 jornada' : `${count} jornadas`;
  }

  private normalizeName(name: string): string {
    return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-ES');
  }

  private errorText(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }

  private showMessage(message: string): void {
    this.clearToastTimeout();
    this.message.set(message);
    this.toastTimeoutId = setTimeout(() => this.message.set(null), TOAST_MS);
  }

  private clearToastTimeout(): void {
    if (this.toastTimeoutId !== null) {
      clearTimeout(this.toastTimeoutId);
      this.toastTimeoutId = null;
    }
  }

  private async initialize(): Promise<void> {
    try {
      await this.preferences.ensureLoaded();
      await this.sessionsStore.ensureLoaded();
      this.sessionsReady.set(true);
      this.pageError.set(null);
    } catch (error) {
      this.pageError.set(this.errorText(error, 'No se pudieron cargar los datos.'));
    }
  }
}
