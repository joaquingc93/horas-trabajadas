import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  businessOutline,
  createOutline,
  locationOutline,
  trashOutline
} from 'ionicons/icons';

import { WorkCenter } from '../../models/work-center';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';

@Component({
  selector: 'app-usuario-page',
  imports: [
    CommonModule,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar
  ],
  templateUrl: './usuario.page.html',
  styleUrl: './usuario.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsuarioPage {
  private readonly preferences = inject(PreferencesService);
  private readonly sessionsStore = inject(SessionsStoreService);

  protected readonly userNameInput = signal('');
  protected readonly workCenterNameInput = signal('');
  protected readonly editWorkCenterNameInput = signal('');
  protected readonly message = signal<string | null>(null);
  protected readonly savingUser = signal(false);
  protected readonly addingCenter = signal(false);
  protected readonly activatingCenterId = signal<string | null>(null);
  protected readonly editingCenterId = signal<string | null>(null);
  protected readonly savingCenterEdition = signal(false);
  protected readonly pendingDeleteCenterId = signal<string | null>(null);
  protected readonly pendingDeleteSessionsCount = signal(0);
  protected readonly deletingCenter = signal(false);
  protected readonly workCenters = computed(() => this.preferences.workCenters());
  protected readonly activeWorkCenterId = computed(() => this.preferences.activeWorkCenterId());
  protected readonly activeWorkCenterName = computed(
    () => this.preferences.activeWorkCenter()?.name ?? 'Sin centro activo'
  );
  protected readonly hasWorkCenters = computed(() => this.workCenters().length > 0);

  constructor() {
    addIcons({
      'business-outline': businessOutline,
      'create-outline': createOutline,
      'location-outline': locationOutline,
      'trash-outline': trashOutline
    });

    void this.initialize();
  }

  protected onUserNameInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }
    this.userNameInput.set(target.value);
  }

  protected onWorkCenterNameInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    this.workCenterNameInput.set(target.value);
  }

  protected onEditWorkCenterNameInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    this.editWorkCenterNameInput.set(target.value);
  }

  protected async saveUserName(): Promise<void> {
    this.savingUser.set(true);
    const normalizedName = this.userNameInput().trim();

    try {
      await this.preferences.update({
        userName: normalizedName
      });

      this.userNameInput.set(normalizedName);
      this.message.set('Nombre de usuario actualizado.');
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo actualizar el nombre.';
      this.message.set(fallback);
    } finally {
      this.savingUser.set(false);
    }
  }

  protected async addWorkCenter(): Promise<void> {
    const rawName = this.workCenterNameInput().trim();
    if (!rawName) {
      this.message.set('Escribe un nombre para el centro de trabajo.');
      return;
    }

    this.addingCenter.set(true);

    try {
      const center = await this.preferences.addWorkCenter(rawName);
      this.workCenterNameInput.set('');
      this.message.set(`Centro "${center.name}" agregado.`);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo agregar el centro.';
      this.message.set(fallback);
    } finally {
      this.addingCenter.set(false);
    }
  }

  protected startEditWorkCenter(center: WorkCenter): void {
    this.pendingDeleteCenterId.set(null);
    this.pendingDeleteSessionsCount.set(0);
    this.editingCenterId.set(center.id);
    this.editWorkCenterNameInput.set(center.name);
  }

  protected cancelEditWorkCenter(): void {
    this.editingCenterId.set(null);
    this.editWorkCenterNameInput.set('');
  }

  protected async saveWorkCenterEdition(): Promise<void> {
    const centerId = this.editingCenterId();
    if (!centerId) {
      return;
    }

    this.savingCenterEdition.set(true);

    try {
      const updatedCenter = await this.preferences.updateWorkCenter(centerId, this.editWorkCenterNameInput());
      this.cancelEditWorkCenter();
      this.message.set(`Centro "${updatedCenter.name}" actualizado.`);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo editar el centro.';
      this.message.set(fallback);
    } finally {
      this.savingCenterEdition.set(false);
    }
  }

  protected async askDeleteWorkCenter(center: WorkCenter): Promise<void> {
    this.cancelEditWorkCenter();

    try {
      await this.sessionsStore.ensureLoaded();
    } catch (error) {
      // Without the stored sessions the warning would show a wrong count, so do not offer deletion.
      const fallback = error instanceof Error ? error.message : 'No se pudo cargar el historial.';
      this.message.set(fallback);
      this.cancelDeleteWorkCenter(true);
      return;
    }

    this.pendingDeleteCenterId.set(center.id);
    this.pendingDeleteSessionsCount.set(this.sessionsStore.countByWorkCenterId(center.id));
  }

  protected cancelDeleteWorkCenter(force = false): void {
    if (!force && this.deletingCenter()) {
      return;
    }

    this.pendingDeleteCenterId.set(null);
    this.pendingDeleteSessionsCount.set(0);
  }

  protected async confirmDeleteWorkCenter(): Promise<void> {
    const centerId = this.pendingDeleteCenterId();
    if (!centerId) {
      return;
    }

    const currentCenters = this.preferences.workCenters();
    const exists = currentCenters.some((center) => center.id === centerId);
    if (!exists) {
      this.message.set('No se encontró el centro a eliminar.');
      this.cancelDeleteWorkCenter(true);
      return;
    }

    this.deletingCenter.set(true);
    let removedSessionsCount = 0;

    try {
      removedSessionsCount = await this.sessionsStore.removeByWorkCenterId(centerId);
      const deletedCenter = await this.preferences.removeWorkCenter(centerId);
      this.cancelDeleteWorkCenter(true);

      if (removedSessionsCount > 0) {
        this.message.set(
          `Centro "${deletedCenter.name}" eliminado junto con ${this.sessionsCountLabel(removedSessionsCount)} del historial.`
        );
        return;
      }

      this.message.set(`Centro "${deletedCenter.name}" eliminado.`);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo eliminar el centro.';
      this.message.set(
        removedSessionsCount > 0
          ? `Historial del centro eliminado (${this.sessionsCountLabel(removedSessionsCount)}), pero no se pudo eliminar el centro. Inténtalo de nuevo.`
          : fallback
      );
      this.pendingDeleteSessionsCount.set(this.sessionsStore.countByWorkCenterId(centerId));
    } finally {
      this.deletingCenter.set(false);
    }
  }

  protected async setActiveWorkCenter(centerId: string): Promise<void> {
    if (this.activeWorkCenterId() === centerId) {
      return;
    }

    this.activatingCenterId.set(centerId);

    try {
      await this.preferences.setActiveWorkCenter(centerId);
      const center = this.preferences.workCenters().find((item) => item.id === centerId);
      this.message.set(center ? `Centro activo: ${center.name}.` : 'Centro activo actualizado.');
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo activar el centro.';
      this.message.set(fallback);
    } finally {
      this.activatingCenterId.set(null);
    }
  }

  protected isCenterActive(centerId: string): boolean {
    return this.activeWorkCenterId() === centerId;
  }

  protected isEditingCenter(centerId: string): boolean {
    return this.editingCenterId() === centerId;
  }

  protected isDeletePendingCenter(centerId: string): boolean {
    return this.pendingDeleteCenterId() === centerId;
  }

  protected sessionsCountLabel(count: number): string {
    return count === 1 ? '1 sesión' : `${count} sesiones`;
  }

  private async initialize(): Promise<void> {
    try {
      await Promise.all([this.preferences.ensureLoaded(), this.sessionsStore.ensureLoaded()]);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudieron cargar los datos.';
      this.message.set(fallback);
      return;
    }

    this.userNameInput.set(this.preferences.userName());
  }
}
