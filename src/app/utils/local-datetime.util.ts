const LOCAL_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export interface LocalDateTimeRange {
  start: string;
  end: string;
}

/**
 * Formats a Date or an ISO-like string as local wall time ('YYYY-MM-DDTHH:mm').
 * ion-datetime ignores any offset and shows the literal clock digits, so values given to
 * a picker must already be expressed in local time.
 */
export function toLocalDateTimeString(value: Date | string): string | null {
  const date = parseDateTime(value);
  if (date === null) {
    return null;
  }

  const year = `${date.getFullYear()}`.padStart(4, '0');
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  const hours = `${date.getHours()}`.padStart(2, '0');
  const minutes = `${date.getMinutes()}`.padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/** Converts a local wall time string into the UTC ISO string that is persisted. */
export function localDateTimeToIso(value: string): string | null {
  const date = parseDateTime(value);
  return date === null ? null : date.toISOString();
}

/** Builds a local start/end pair from one instant so the duration is exact. */
export function buildDefaultLocalRange(now: Date, durationHours: number): LocalDateTimeRange {
  const start = toLocalDateTimeString(now);
  const end = toLocalDateTimeString(new Date(now.getTime() + durationHours * 60 * 60 * 1000));
  if (start === null || end === null) {
    throw new Error('Fecha de referencia no válida.');
  }

  return { start, end };
}

function parseDateTime(value: Date | string): Date | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null;
  }

  if (!value) {
    return null;
  }

  // A bare 'YYYY-MM-DD' would be parsed as UTC; treat it as local midnight instead.
  const date = new Date(LOCAL_DATE_ONLY.test(value) ? `${value}T00:00` : value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** Calendar days from one local date to another; UTC arithmetic keeps DST days at 24 hours. */
export function countLocalDaysBetween(start: Date, end: Date): number {
  const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((endDay - startDay) / 86_400_000);
}
