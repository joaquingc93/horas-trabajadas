import { WorkSession } from '../../models/work-session';
import { extractLocalDateKey } from './history-specific-date-filter.util';

export type MonthPeriod = 'this-month' | 'last-month';
export type DatePickMode = 'range' | 'days';

export interface SessionMonthGroup {
  key: string;
  name: string;
  sessions: WorkSession[];
  minutes: number;
  income: number;
}

export const MONTH_NAMES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
] as const;

/** First and last local day of the current or previous month, as 'YYYY-MM-DD' keys. */
export function monthPeriodRange(period: MonthPeriod, now: Date): { from: string; to: string } {
  const month = now.getMonth() - (period === 'last-month' ? 1 : 0);

  // The Date constructor rolls month -1 back to December, and day 0 to the previous month end.
  return {
    from: toDateKey(new Date(now.getFullYear(), month, 1)),
    to: toDateKey(new Date(now.getFullYear(), month + 1, 0))
  };
}

/** Groups already sorted sessions by local start month, keeping their order. */
export function groupSessionsByMonth(sessions: readonly WorkSession[]): SessionMonthGroup[] {
  const groups = new Map<string, SessionMonthGroup>();

  for (const session of sessions) {
    const key = extractLocalDateKey(session.startIso)?.slice(0, 7);
    if (!key) {
      continue;
    }

    let group = groups.get(key);
    if (!group) {
      const [year, month] = key.split('-').map(Number);
      group = { key, name: formatMonthTitle(year, month - 1), sessions: [], minutes: 0, income: 0 };
      groups.set(key, group);
    }

    group.sessions.push(session);
    group.minutes += toMinutes(session.durationHours);
    group.income = Math.round((group.income + session.totalIncome) * 100) / 100;
  }

  return [...groups.values()];
}

export function toMinutes(hours: number): number {
  return Math.round(hours * 60);
}

/** Decimal hours as '8 h 30 min'. */
export function formatDuration(hours: number): string {
  const total = toMinutes(hours);
  const wholeHours = Math.floor(total / 60);
  const minutes = total % 60;

  if (!minutes) {
    return `${wholeHours} h`;
  }

  return wholeHours ? `${wholeHours} h ${minutes} min` : `${minutes} min`;
}

/** Cells of a Monday-first month calendar: null for leading blanks, then one date key per day. */
export function buildMonthGrid(year: number, monthIndex: number): (string | null)[] {
  const leading = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const length = new Date(year, monthIndex + 1, 0).getDate();

  return [
    ...Array<null>(leading).fill(null),
    ...Array.from({ length }, (_, index) => toDateKey(new Date(year, monthIndex, index + 1)))
  ];
}

/** Selection after tapping a day. A range is [first] or [first, last]. */
export function pickDay(mode: DatePickMode, picked: readonly string[], key: string): string[] {
  if (mode === 'days') {
    return picked.includes(key)
      ? picked.filter((value) => value !== key)
      : [...picked, key].sort();
  }

  return picked.length === 1 && picked[0] !== key ? [picked[0], key].sort() : [key];
}

export function formatMonthTitle(year: number, monthIndex: number): string {
  const name = MONTH_NAMES[monthIndex];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

/** '2026-12-22' as '22 dic'. */
export function formatShortDay(key: string): string {
  const [, month, day] = key.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1].slice(0, 3)}`;
}

function toDateKey(date: Date): string {
  return extractLocalDateKey(date.toISOString()) ?? '';
}
