import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { Router } from '@angular/router';
import { startWith } from 'rxjs';

import {
  IonContent,
  IonDatetime,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToast,
  IonToolbar
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { businessOutline, calendarOutline } from 'ionicons/icons';

import { WorkCenterSelectorComponent } from '../../components/work-center-selector/work-center-selector.component';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import {
  buildDefaultLocalRange,
  localDateTimeToIso,
  toLocalDateTimeString
} from '../../utils/local-datetime.util';

const DEFAULT_SESSION_HOURS = 2;

type SessionFormGroup = FormGroup<{
  start: FormControl<string>;
  end: FormControl<string>;
  hourlyRate: FormControl<string>;
}>;

@Component({
  selector: 'app-entry-page',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    WorkCenterSelectorComponent,
    IonContent,
    IonDatetime,
    IonHeader,
    IonIcon,
    IonModal,
    IonTitle,
    IonToast,
    IonToolbar
  ],
  templateUrl: './entry.page.html',
  styleUrl: './entry.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EntryPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly sessionsStore = inject(SessionsStoreService);
  private readonly preferences = inject(PreferencesService);

  protected readonly saving = signal(false);
  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly lastSessionHours = signal<number | null>(null);
  protected readonly lastSessionIncome = signal<number | null>(null);
  protected readonly startModalOpen = signal(false);
  protected readonly endModalOpen = signal(false);
  private readonly initialRange = buildDefaultLocalRange(new Date(), DEFAULT_SESSION_HOURS);
  protected readonly draftStart = signal(this.initialRange.start);
  protected readonly draftEnd = signal(this.initialRange.end);
  protected readonly centerGuardDismissed = signal(false);
  /** The stored data could not be read, so a missing active center is unknown, not real. */
  protected readonly loadFailed = signal(false);

  protected readonly form: SessionFormGroup = this.fb.group({
    start: this.fb.control('', { validators: [Validators.required] }),
    end: this.fb.control('', { validators: [Validators.required] }),
    hourlyRate: this.fb.control('20.00', {
      validators: [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]
    })
  });

  private readonly formValueSignal = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    { initialValue: this.form.getRawValue() }
  );

  protected readonly durationPreview = computed<number | null>(() => {
    const { start, end } = this.formValueSignal();
    if (!start || !end) {
      return null;
    }

    const startTime = new Date(start).getTime();
    const endTime = new Date(end).getTime();
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime) {
      return null;
    }

    return this.roundTo2((endTime - startTime) / (1000 * 60 * 60));
  });

  protected readonly estimatedIncome = computed<number | null>(() => {
    const hours = this.durationPreview();
    const rate = this.parseHourlyRate(this.formValueSignal().hourlyRate ?? '');
    if (hours === null || rate === null) {
      return null;
    }
    return this.roundTo2(hours * rate);
  });
  protected readonly hasUserName = computed(() => this.preferences.userName().trim().length > 0);
  protected readonly greetingTitle = computed(() => {
    const userName = this.preferences.userName().trim();
    return userName ? `Hola "${userName}"` : 'Hola';
  });
  protected readonly activeWorkCenterName = computed(
    () => this.preferences.activeWorkCenter()?.name ?? 'Sin centro activo'
  );
  protected readonly workCenters = computed(() => this.preferences.workCenters());
  protected readonly hasMultipleWorkCenters = computed(() => this.workCenters().length > 1);
  protected readonly activeWorkCenterId = computed(() => this.preferences.activeWorkCenterId());
  protected readonly hasActiveWorkCenter = computed(
    () => this.preferences.activeWorkCenterId().trim().length > 0
  );
  protected readonly centerGuardVisible = computed(
    () => !this.hasActiveWorkCenter() && !this.centerGuardDismissed() && !this.loadFailed()
  );

  /** Preferences are unknown: reload them before saving, so the real center and rate are used. */
  protected readonly needsReload = computed(() => this.loadFailed() && !this.hasActiveWorkCenter());

  constructor() {
    addIcons({
      'business-outline': businessOutline,
      'calendar-outline': calendarOutline
    });

    this.form.addValidators(this.validateDateRange.bind(this));
    this.form.updateValueAndValidity({ emitEvent: false });
    void this.initializePage();
  }

  protected async saveSession(): Promise<void> {
    this.errorMessage.set(null);

    if (this.needsReload()) {
      await this.initializePage();
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Revisa los campos antes de guardar la sesión.');
      return;
    }

    const formValue = this.form.getRawValue();
    const hourlyRate = this.parseHourlyRate(formValue.hourlyRate);
    if (hourlyRate === null) {
      this.errorMessage.set('La tarifa por hora debe ser un numero valido.');
      return;
    }

    try {
      await Promise.all([this.sessionsStore.ensureLoaded(), this.preferences.ensureLoaded()]);
      this.loadFailed.set(false);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudieron cargar los datos.';
      this.errorMessage.set(fallback);
      return;
    }

    const activeWorkCenterId = this.preferences.activeWorkCenterId().trim();
    if (!activeWorkCenterId) {
      this.centerGuardDismissed.set(false);
      this.errorMessage.set('Selecciona o crea un centro de trabajo antes de guardar la jornada.');
      return;
    }

    const startIso = localDateTimeToIso(formValue.start);
    const endIso = localDateTimeToIso(formValue.end);
    if (!startIso || !endIso) {
      this.errorMessage.set('Ingresa fechas y horas válidas para registrar la sesión.');
      return;
    }

    this.saving.set(true);

    try {
      const created = await this.sessionsStore.add(startIso, endIso, hourlyRate, activeWorkCenterId);
      this.lastSessionHours.set(created.durationHours);
      this.lastSessionIncome.set(created.totalIncome);

      try {
        await this.preferences.update({ defaultHourlyRate: hourlyRate });
      } catch (error) {
        console.warn('No se pudo persistir la tarifa por hora', error);
      }

      this.resetSessionForm(hourlyRate);
      this.toastMessage.set('Sesión guardada correctamente.');
      this.toastOpen.set(true);
    } catch (error) {
      const fallbackMessage = error instanceof Error ? error.message : 'No se pudo guardar la sesión.';
      this.errorMessage.set(fallbackMessage);
    } finally {
      this.saving.set(false);
    }
  }

  protected dismissCenterGuard(): void {
    this.centerGuardDismissed.set(true);
  }

  protected async goToSettings(): Promise<void> {
    this.centerGuardDismissed.set(true);
    await this.router.navigate(['/settings']);
  }

  protected async onWorkCenterSelectionChange(selectedCenterId: string): Promise<void> {
    const trimmedCenterId = selectedCenterId.trim();
    if (!trimmedCenterId || trimmedCenterId === this.preferences.activeWorkCenterId()) {
      return;
    }

    try {
      await this.preferences.setActiveWorkCenter(trimmedCenterId);
      this.errorMessage.set(null);
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo cambiar el centro activo.';
      this.errorMessage.set(fallback);
    }
  }

  protected openDateModal(field: 'start' | 'end'): void {
    const defaults = buildDefaultLocalRange(new Date(), DEFAULT_SESSION_HOURS);

    if (field === 'start') {
      this.draftStart.set(this.form.controls.start.value || defaults.start);
      this.startModalOpen.set(true);
      return;
    }

    this.draftEnd.set(this.form.controls.end.value || defaults.end);
    this.endModalOpen.set(true);
  }

  protected closeDateModal(field: 'start' | 'end'): void {
    if (field === 'start') {
      this.startModalOpen.set(false);
      return;
    }

    this.endModalOpen.set(false);
  }

  protected onDateSelection(field: 'start' | 'end', value: string | string[] | null | undefined): void {
    if (typeof value !== 'string' || !value) {
      return;
    }

    if (field === 'start') {
      this.draftStart.set(value);
      return;
    }

    this.draftEnd.set(value);
  }

  protected applyDateSelection(field: 'start' | 'end'): void {
    const value = toLocalDateTimeString(field === 'start' ? this.draftStart() : this.draftEnd());
    if (value === null) {
      return;
    }

    this.form.controls[field].setValue(value);
    this.form.controls[field].markAsTouched();
    this.form.controls[field].markAsDirty();
    this.closeDateModal(field);
  }

  protected dateButtonLabel(field: 'start' | 'end'): string {
    const value = this.form.controls[field].value;
    if (!value) {
      return 'Seleccionar fecha y hora';
    }

    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
      return 'Seleccionar fecha y hora';
    }

    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(date);
  }

  protected isControlInvalid(control: 'start' | 'end' | 'hourlyRate'): boolean {
    const controlRef = this.form.controls[control];
    return controlRef.invalid && (controlRef.touched || controlRef.dirty);
  }

  protected formatHours(value: number | null): string {
    return value === null ? '--' : `${value.toFixed(2)} h`;
  }

  protected formatCurrency(value: number | null): string {
    if (value === null) {
      return '$0.00';
    }
    return `$${value.toFixed(2)}`;
  }

  private async initializePage(): Promise<void> {
    try {
      await Promise.all([this.sessionsStore.ensureLoaded(), this.preferences.ensureLoaded()]);
      this.loadFailed.set(false);
    } catch (error) {
      // Saving retries the load, so the form stays usable and the error is shown meanwhile.
      const fallback = error instanceof Error ? error.message : 'No se pudieron cargar los datos.';
      this.loadFailed.set(true);
      this.errorMessage.set(fallback);
    }
    this.centerGuardDismissed.set(false);

    const defaultRate = this.preferences.defaultHourlyRate();
    const range = buildDefaultLocalRange(new Date(), DEFAULT_SESSION_HOURS);

    this.form.patchValue(
      {
        start: range.start,
        end: range.end,
        hourlyRate: defaultRate.toFixed(2)
      },
      { emitEvent: true }
    );
  }

  private validateDateRange(control: AbstractControl): ValidationErrors | null {
    const { start, end } = (control as SessionFormGroup).getRawValue();
    if (!start || !end) {
      return null;
    }

    const startTime = new Date(start).getTime();
    const endTime = new Date(end).getTime();
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
      return { invalidDate: true };
    }

    if (endTime <= startTime) {
      return { range: true };
    }

    return null;
  }

  private parseHourlyRate(value: string | number): number | null {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return null;
    }
    return this.roundTo2(parsed);
  }

  private roundTo2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private resetSessionForm(hourlyRateToKeep?: number): void {
    const defaultRate = hourlyRateToKeep ?? this.preferences.defaultHourlyRate();
    this.form.reset(
      {
        start: '',
        end: '',
        hourlyRate: defaultRate.toFixed(2)
      },
      { emitEvent: true }
    );
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.errorMessage.set(null);

    const range = buildDefaultLocalRange(new Date(), DEFAULT_SESSION_HOURS);
    this.draftStart.set(range.start);
    this.draftEnd.set(range.end);
  }

}
