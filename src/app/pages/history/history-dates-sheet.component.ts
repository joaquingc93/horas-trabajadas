import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';

import { HistoryCalendarComponent } from './history-calendar.component';
import { DatePickMode, formatShortDay, pickDay } from './history-view.util';

export interface DateSelection {
  mode: DatePickMode;
  /** For a range: [first, last]. For loose days: every chosen day. */
  days: string[];
}

/** Draft date selection; nothing changes outside until the user applies or clears it. */
@Component({
  selector: 'app-history-dates-sheet',
  imports: [HistoryCalendarComponent],
  templateUrl: './history-dates-sheet.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HistoryDatesSheetComponent {
  readonly initial = input<DateSelection | null>(null);
  readonly workedDays = input<ReadonlySet<string>>(new Set<string>());
  readonly applied = output<DateSelection>();
  readonly cleared = output<void>();
  readonly dismissed = output<void>();

  protected readonly modes: readonly { id: DatePickMode; label: string }[] = [
    { id: 'range', label: 'Rango' },
    { id: 'days', label: 'Días sueltos' }
  ];
  protected readonly mode = linkedSignal<DatePickMode>(() => this.initial()?.mode ?? 'range');
  protected readonly picked = linkedSignal<string[]>(() => [...new Set(this.initial()?.days)]);
  protected readonly visibleMonth = linkedSignal(() => {
    const [year, month] = this.initial()?.days[0]?.split('-').map(Number) ?? [];
    return year ? new Date(year, month - 1, 1) : new Date();
  });
  protected readonly hint = computed(() => {
    const picked = this.picked();
    if (this.mode() === 'days') {
      return picked.length ? `Días elegidos: ${picked.length}` : 'Toca los días que quieras ver.';
    }

    if (!picked.length) {
      return 'Toca el primer día y luego el último.';
    }

    return picked.length === 1
      ? `Desde ${formatShortDay(picked[0])}. Ahora toca el último día.`
      : `Del ${formatShortDay(picked[0])} al ${formatShortDay(picked[1])}`;
  });

  protected setMode(mode: DatePickMode): void {
    if (mode !== this.mode()) {
      this.mode.set(mode);
      this.picked.set([]);
    }
  }

  protected onDayPick(key: string): void {
    this.picked.set(pickDay(this.mode(), this.picked(), key));
  }

  protected stepMonth(step: number): void {
    this.visibleMonth.update(
      (month) => new Date(month.getFullYear(), month.getMonth() + step, 1)
    );
  }

  protected apply(): void {
    const picked = this.picked();
    if (!picked.length) {
      this.dismissed.emit();
      return;
    }

    const days = this.mode() === 'range' ? [picked[0], picked[picked.length - 1]] : picked;
    this.applied.emit({ mode: this.mode(), days });
  }
}
