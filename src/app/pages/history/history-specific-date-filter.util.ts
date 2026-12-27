import { WorkSession } from '../../models/work-session';
import { parseFilterDateTime } from './history-filter-datetime.util';

export function filterSessionsBySpecificDates(sessions: WorkSession[], dates: readonly string[]): WorkSession[] {
  if (dates.length === 0) {
    return [];
  }

  const selectedDates = new Set(dates);

  return sessions.filter((session) => {
    const sessionDate = extractLocalDateKey(session.startIso);
    return sessionDate !== null && selectedDates.has(sessionDate);
  });
}

export function formatSelectedSpecificDates(dates: readonly string[]): string {
  if (dates.length === 0) {
    return 'Sin fechas seleccionadas';
  }

  return dates
    .map((value) => {
      const timestamp = parseFilterDateTime(value);
      if (timestamp === null) {
        return null;
      }

      return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      }).format(new Date(timestamp));
    })
    .filter((value): value is string => value !== null)
    .join(', ');
}

export function formatSpecificDateShort(value: string): string {
  const timestamp = parseFilterDateTime(value);
  if (timestamp === null) {
    return value;
  }

  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit'
  }).format(new Date(timestamp));
}

export function extractLocalDateKey(value: string): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  const year = `${date.getFullYear()}`.padStart(4, '0');
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}
