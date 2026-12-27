import { WorkSession } from '../models/work-session';
import { MONTH_NAMES } from '../pages/history/history-view.util';
import { localDateTimeToIso, toLocalDateTimeString } from './local-datetime.util';

/** Local wall clock times as 'HH:mm'. */
export interface ShiftTimes {
  start: string;
  end: string;
}

export interface ShiftProposal extends ShiftTimes {
  fromLastSession: boolean;
}

export interface Shift {
  /** Local calendar day of the exit, as 'YYYY-MM-DD'. */
  endDay: string;
  startIso: string;
  endIso: string;
  hours: number;
}

const DEFAULT_TIMES: ShiftTimes = { start: '08:00', end: '16:00' };
const DAY_MS = 86_400_000;
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const SHORT_WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/** Local calendar day of a date, as 'YYYY-MM-DD'. */
export function toDayKey(date: Date): string {
  return toLocalDateTimeString(date)?.slice(0, 10) ?? '';
}

/** Steps whole calendar days, so days with a clock change count as one. */
export function addLocalDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return toDayKey(new Date(year, month - 1, date + days));
}

export function isOvernight({ start, end }: ShiftTimes): boolean {
  return end < start;
}

/** Times of the most recent session, when they describe a usable schedule. */
export function proposeShiftTimes(sessions: readonly WorkSession[]): ShiftProposal {
  let last: WorkSession | null = null;
  for (const session of sessions) {
    if (!last || Date.parse(session.startIso) > Date.parse(last.startIso)) {
      last = session;
    }
  }

  if (last) {
    const start = toLocalDateTimeString(last.startIso)?.slice(11);
    const end = toLocalDateTimeString(last.endIso)?.slice(11);
    const length = Date.parse(last.endIso) - Date.parse(last.startIso);
    if (start && end && start !== end && length > 0 && length < DAY_MS) {
      return { start, end, fromLastSession: true };
    }
  }

  return { ...DEFAULT_TIMES, fromLastSession: false };
}

/** A night shift is usually entered after it ended, so it is proposed for yesterday. */
export function proposeEntryDay(
  sessions: readonly WorkSession[],
  times: ShiftTimes,
  now: Date,
): string {
  const today = toDayKey(now);
  if (!isOvernight(times)) {
    return today;
  }

  const yesterday = addLocalDays(today, -1);
  const taken = sessions.some(
    (session) => toLocalDateTimeString(session.startIso)?.slice(0, 10) === yesterday,
  );
  return taken ? today : yesterday;
}

/** The shift that starts on `day`; null when it cannot be saved. */
export function buildShift(day: string, times: ShiftTimes): Shift | null {
  if (times.start === times.end) {
    return null;
  }

  const endDay = isOvernight(times) ? addLocalDays(day, 1) : day;
  const startIso = localDateTimeToIso(`${day}T${times.start}`);
  const endIso = localDateTimeToIso(`${endDay}T${times.end}`);
  if (!startIso || !endIso) {
    return null;
  }

  const length = Date.parse(endIso) - Date.parse(startIso);
  return length > 0 ? { endDay, startIso, endIso, hours: roundAmount(length / 3_600_000) } : null;
}

/** Same two-decimal rounding the sessions store applies. */
export function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Hourly rate typed with a comma or a dot and at most two decimals. */
export function parseRate(value: string): number | null {
  const text = value.trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(text) ? Number(text) : null;
}

/** 'domingo 27 de diciembre', with the year when it is not the current one. */
export function formatLongDay(day: string, today: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(year, month - 1, date).getDay()];
  const suffix = day.slice(0, 4) === today.slice(0, 4) ? '' : ` de ${year}`;
  return `${weekday} ${date} de ${MONTH_NAMES[month - 1]}${suffix}`;
}

export function formatEntryDayLabel(day: string, today: string): string {
  const label = formatLongDay(day, today);
  if (day === today) {
    return `Hoy, ${label}`;
  }

  if (day === addLocalDays(today, -1)) {
    return `Ayer, ${label}`;
  }

  return `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
}

/** 'sáb 26 dic', with the year when it is not the current one. */
export function formatBriefDay(day: string, today: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = SHORT_WEEKDAYS[new Date(year, month - 1, date).getDay()];
  const suffix = day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${year}`;
  return `${weekday} ${date} ${MONTH_NAMES[month - 1].slice(0, 3)}${suffix}`;
}
