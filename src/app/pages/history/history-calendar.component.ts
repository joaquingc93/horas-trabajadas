import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  DatePickMode,
  MONTH_NAMES,
  buildMonthGrid,
  formatMonthTitle
} from './history-view.util';

@Component({
  selector: 'app-history-calendar',
  templateUrl: './history-calendar.component.html',
  styleUrl: './history-calendar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HistoryCalendarComponent {
  readonly year = input.required<number>();
  readonly month = input.required<number>();
  readonly mode = input<DatePickMode>('range');
  readonly picked = input<readonly string[]>([]);
  readonly workedDays = input<ReadonlySet<string>>(new Set<string>());
  readonly dayPick = output<string>();
  readonly monthStep = output<number>();

  protected readonly weekdays = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  protected readonly title = computed(() => formatMonthTitle(this.year(), this.month()));
  protected readonly cells = computed(() => {
    const picked = this.picked();
    const inRange = this.mode() === 'range' && picked.length === 2;

    return buildMonthGrid(this.year(), this.month()).map((key, index) => {
      if (!key) {
        return { id: `blank-${index}`, key: null };
      }

      const day = Number(key.slice(8));
      const selected = picked.includes(key);
      const between = inRange && key > picked[0] && key < picked[1];
      const worked = this.workedDays().has(key);
      const label = `${day} de ${MONTH_NAMES[this.month()]}`;

      return {
        id: key,
        key,
        day,
        selected,
        between,
        worked,
        label: `${label}${worked ? ', con jornada' : ''}${between ? ', dentro del rango' : ''}`
      };
    });
  });
}
