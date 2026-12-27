import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { IonContent, IonDatetime, IonIcon, IonModal } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  checkmarkOutline,
  chevronBackOutline,
  chevronForwardOutline,
  closeOutline,
} from 'ionicons/icons';

import { WorkCenterSelectorComponent } from '../../components/work-center-selector/work-center-selector.component';
import { WorkSession } from '../../models/work-session';
import { PreferencesService } from '../../services/preferences.service';
import { SessionsStoreService } from '../../services/sessions-store.service';
import { toLocalDateTimeString } from '../../utils/local-datetime.util';
import {
  addLocalDays,
  buildShift,
  formatBriefDay,
  formatEntryDayLabel,
  formatLongDay,
  isOvernight,
  parseRate,
  proposeEntryDay,
  proposeShiftTimes,
  ShiftTimes,
  roundAmount,
  toDayKey,
} from '../../utils/shift.util';
import { HistoryCalendarComponent } from '../history/history-calendar.component';
import { formatDuration } from '../history/history-view.util';

type TimeField = 'start' | 'end';

const EQUAL_TIMES_MESSAGE = 'La salida no puede ser igual a la entrada.';

@Component({
  selector: 'app-entry-page',
  imports: [
    HistoryCalendarComponent,
    WorkCenterSelectorComponent,
    IonContent,
    IonDatetime,
    IonIcon,
    IonModal,
  ],
  templateUrl: './entry.page.html',
  styleUrl: './entry.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'onVisibilityChange()' },
})
export class EntryPage {
  private readonly router = inject(Router);
  private readonly sessionsStore = inject(SessionsStoreService);
  private readonly preferences = inject(PreferencesService);
  private readonly savedHeading = viewChild<ElementRef<HTMLElement>>('savedHeading');

  protected readonly today = signal(toDayKey(new Date()));
  protected readonly day = signal(this.today());
  protected readonly start = signal('08:00');
  protected readonly end = signal('16:00');
  protected readonly rate = signal('20.00');
  private readonly fromLastSession = signal(false);
  private readonly dayEdited = signal(false);
  private readonly timesEdited = signal(false);
  private readonly rateEdited = signal(false);

  protected readonly saving = signal(false);
  protected readonly saved = signal<WorkSession | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly centerGuardDismissed = signal(false);
  /** The stored data could not be read, so a missing active center is unknown, not real. */
  protected readonly loadFailed = signal(false);

  protected readonly dateSheetOpen = signal(false);
  protected readonly visibleMonth = signal(new Date());
  protected readonly timeSheetOpen = signal(false);
  protected readonly timeField = signal<TimeField>('start');
  protected readonly timeDraft = signal('08:00');
  /** Full local date and time, which is what the time wheel is given. */
  protected readonly timeValue = signal('');

  protected readonly workCenters = computed(() => this.preferences.workCenters());
  protected readonly hasMultipleWorkCenters = computed(() => this.workCenters().length > 1);
  protected readonly activeWorkCenterId = computed(() => this.preferences.activeWorkCenterId());
  protected readonly activeWorkCenterName = computed(
    () => this.preferences.activeWorkCenter()?.name ?? 'Sin centro activo',
  );
  protected readonly hasActiveWorkCenter = computed(
    () => this.activeWorkCenterId().trim().length > 0,
  );
  protected readonly centerGuardVisible = computed(
    () => !this.hasActiveWorkCenter() && !this.centerGuardDismissed() && !this.loadFailed(),
  );
  /** Preferences are unknown: reload them before saving, so the real center and rate are used. */
  protected readonly needsReload = computed(() => this.loadFailed() && !this.hasActiveWorkCenter());

  protected readonly dayLabel = computed(() => formatEntryDayLabel(this.day(), this.today()));
  protected readonly isLatestDay = computed(() => this.day() >= this.today());
  private readonly shift = computed(() =>
    buildShift(this.day(), { start: this.start(), end: this.end() }),
  );
  protected readonly overnight = computed(() =>
    isOvernight({ start: this.start(), end: this.end() }),
  );
  protected readonly startDayLabel = computed(() => formatBriefDay(this.day(), this.today()));
  protected readonly endDayLabel = computed(() =>
    formatBriefDay(this.overnight() ? addLocalDays(this.day(), 1) : this.day(), this.today()),
  );
  protected readonly timesInvalid = computed(() => this.shift() === null);
  protected readonly note = computed(() => {
    if (this.timesInvalid()) {
      return this.start() === this.end()
        ? EQUAL_TIMES_MESSAGE
        : 'La salida debe ser posterior a la entrada.';
    }

    if (this.overnight()) {
      const exitDay = formatLongDay(addLocalDays(this.day(), 1), this.today());
      return `Pasa la medianoche: sales el ${exitDay}.`;
    }

    return !this.timesEdited() && this.fromLastSession()
      ? 'Mismo horario que tu última jornada.'
      : '';
  });

  private readonly rateValue = computed(() => parseRate(this.rate()));
  protected readonly rateInvalid = computed(() => this.rateValue() === null);
  protected readonly rateNote = computed(() => {
    const rate = this.rateValue();
    if (rate === null) {
      return 'Escribe un número, por ejemplo 20.00';
    }

    return rate === this.preferences.defaultHourlyRate()
      ? 'Tu tarifa habitual'
      : 'Solo para esta jornada';
  });
  protected readonly duration = computed(() => {
    const shift = this.shift();
    return shift ? formatDuration(shift.hours) : '—';
  });
  protected readonly income = computed(() => {
    const shift = this.shift();
    const rate = this.rateValue();
    return shift && rate !== null ? this.formatCurrency(roundAmount(shift.hours * rate)) : '—';
  });
  protected readonly saveDisabled = computed(
    () =>
      this.saving() ||
      (!this.needsReload() &&
        (!this.hasActiveWorkCenter() || this.timesInvalid() || this.rateInvalid())),
  );

  protected readonly timeSheetTitle = computed(() =>
    this.timeField() === 'start' ? 'Hora de entrada' : 'Hora de salida',
  );
  protected readonly draftPreview = computed(() => {
    const isEnd = this.timeField() === 'end';
    const times = {
      start: isEnd ? this.start() : this.timeDraft(),
      end: isEnd ? this.timeDraft() : this.end(),
    };
    const day = this.entryDayFor(times);
    const next = isOvernight(times);
    const shift = buildShift(day, times);
    const exitDay = formatLongDay(next ? addLocalDays(day, 1) : day, this.today());
    const heading = isEnd
      ? `${next ? 'Día siguiente' : 'Mismo día'}: ${exitDay}`
      : `Entras el ${formatLongDay(day, this.today())}`;

    if (!shift) {
      return { heading, info: EQUAL_TIMES_MESSAGE, highlight: false };
    }

    const lead = isEnd
      ? `Entraste a las ${times.start}.`
      : `${next ? 'Sales al día siguiente a las' : 'Sales a las'} ${times.end}.`;
    return {
      heading,
      info: `${lead} Son ${formatDuration(shift.hours)}.`,
      highlight: isEnd && next,
    };
  });

  protected readonly summary = computed(() => {
    const session = this.saved();
    if (!session) {
      return null;
    }

    const describe = (iso: string) => {
      const [day, time] = (toLocalDateTimeString(iso) ?? 'T').split('T');
      return { day: formatBriefDay(day, this.today()), time };
    };

    return {
      start: describe(session.startIso),
      end: describe(session.endIso),
      duration: formatDuration(session.durationHours),
      income: this.formatCurrency(session.totalIncome),
    };
  });

  constructor() {
    addIcons({
      'checkmark-outline': checkmarkOutline,
      'chevron-back-outline': chevronBackOutline,
      'chevron-forward-outline': chevronForwardOutline,
      'close-outline': closeOutline,
    });

    // The form is replaced by the summary, so screen readers are moved to it.
    effect(() => this.savedHeading()?.nativeElement.focus());
    void this.initializePage();
  }

  ionViewWillEnter(): void {
    if (this.saved()) {
      this.startAnother();
      return;
    }

    this.refresh();
  }

  protected onVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      this.refresh();
    }
  }

  protected startAnother(): void {
    this.saved.set(null);
    this.errorMessage.set(null);
    this.dayEdited.set(false);
    this.timesEdited.set(false);
    this.rateEdited.set(false);
    this.refresh();
  }

  protected stepDay(step: number): void {
    this.pickDay(addLocalDays(this.day(), step));
  }

  protected pickDay(day: string): void {
    this.dateSheetOpen.set(false);
    if (day > this.today()) {
      return;
    }

    this.day.set(day);
    this.dayEdited.set(true);
  }

  protected openDateSheet(): void {
    const [year, month] = this.day().split('-').map(Number);
    this.visibleMonth.set(new Date(year, month - 1, 1));
    this.dateSheetOpen.set(true);
  }

  protected stepMonth(step: number): void {
    this.visibleMonth.update((month) => new Date(month.getFullYear(), month.getMonth() + step, 1));
  }

  protected openTimeSheet(field: TimeField): void {
    const time = field === 'start' ? this.start() : this.end();
    this.timeField.set(field);
    this.timeDraft.set(time);
    this.timeValue.set(`${this.day()}T${time}`);
    this.timeSheetOpen.set(true);
  }

  protected onTimeChange(value: string | string[] | null | undefined): void {
    const time = typeof value === 'string' ? /(?:^|T)(\d{2}:\d{2})/.exec(value)?.[1] : undefined;
    if (time) {
      this.timeDraft.set(time);
    }
  }

  protected applyTime(): void {
    const target = this.timeField() === 'start' ? this.start : this.end;
    target.set(this.timeDraft());
    this.day.set(this.entryDayFor({ start: this.start(), end: this.end() }));
    this.timesEdited.set(true);
    this.timeSheetOpen.set(false);
  }

  protected onRateInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.rate.set(event.target.value);
      this.rateEdited.set(true);
    }
  }

  protected async saveSession(): Promise<void> {
    if (this.saving()) {
      return;
    }

    this.errorMessage.set(null);

    if (this.needsReload()) {
      await this.initializePage();
      return;
    }

    const shift = this.shift();
    const hourlyRate = this.rateValue();
    if (!shift) {
      this.errorMessage.set(this.note());
      return;
    }

    if (hourlyRate === null) {
      this.errorMessage.set('La tarifa por hora debe ser un número válido.');
      return;
    }

    this.saving.set(true);

    try {
      await Promise.all([this.sessionsStore.ensureLoaded(), this.preferences.ensureLoaded()]);
      this.loadFailed.set(false);

      const workCenterId = this.preferences.activeWorkCenterId().trim();
      if (!workCenterId) {
        this.centerGuardDismissed.set(false);
        this.errorMessage.set(
          'Selecciona o crea un centro de trabajo antes de guardar la jornada.',
        );
        return;
      }

      this.saved.set(
        await this.sessionsStore.add(shift.startIso, shift.endIso, hourlyRate, workCenterId),
      );
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'No se pudo guardar la jornada.';
      this.errorMessage.set(fallback);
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
    const centerId = selectedCenterId.trim();
    if (!centerId || centerId === this.preferences.activeWorkCenterId()) {
      return;
    }

    try {
      await this.preferences.setActiveWorkCenter(centerId);
      this.errorMessage.set(null);
    } catch (error) {
      const fallback =
        error instanceof Error ? error.message : 'No se pudo cambiar el centro activo.';
      this.errorMessage.set(fallback);
    }
  }

  private formatCurrency(value: number): string {
    return `$${value.toFixed(2)}`;
  }

  /** The chosen day, or the proposal for these times while the user has not chosen one. */
  private entryDayFor(times: ShiftTimes): string {
    return this.dayEdited()
      ? this.day()
      : proposeEntryDay(this.sessionsStore.sessions(), times, new Date());
  }

  /** Proposes day, times and rate from current data, keeping whatever the user changed. */
  private refresh(): void {
    const now = new Date();
    this.today.set(toDayKey(now));

    if (!this.dayEdited() && !this.timesEdited()) {
      const sessions = this.sessionsStore.sessions();
      const proposal = proposeShiftTimes(sessions);
      this.start.set(proposal.start);
      this.end.set(proposal.end);
      this.fromLastSession.set(proposal.fromLastSession);
      this.day.set(proposeEntryDay(sessions, proposal, now));
    }

    if (!this.rateEdited()) {
      this.rate.set(this.preferences.defaultHourlyRate().toFixed(2));
    }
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
    this.refresh();
  }
}
