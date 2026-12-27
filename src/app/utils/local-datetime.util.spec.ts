import {
  buildDefaultLocalRange,
  localDateTimeToIso,
  toLocalDateTimeString
} from './local-datetime.util';

describe('local datetime utils', () => {
  it('formats a Date as local wall time without seconds', () => {
    expect(toLocalDateTimeString(new Date(2026, 11, 25, 10, 30, 45, 999))).toBe('2026-12-25T10:30');
  });

  it('converts a UTC ISO string to the local wall time digits', () => {
    const local = new Date(2026, 5, 1, 23, 15, 59);

    expect(toLocalDateTimeString(local.toISOString())).toBe('2026-06-01T23:15');
  });

  it('keeps an already local string stable and drops its seconds', () => {
    expect(toLocalDateTimeString('2026-03-04T08:09')).toBe('2026-03-04T08:09');
    expect(toLocalDateTimeString('2026-03-04T08:09:55')).toBe('2026-03-04T08:09');
  });

  it('returns null for invalid input', () => {
    expect(toLocalDateTimeString('')).toBeNull();
    expect(toLocalDateTimeString('not-a-date')).toBeNull();
    expect(toLocalDateTimeString(new Date(Number.NaN))).toBeNull();
  });

  it('converts a local string to the UTC ISO of that wall time', () => {
    expect(localDateTimeToIso('2026-12-25T10:30')).toBe(new Date(2026, 11, 25, 10, 30).toISOString());
  });

  it('round-trips ISO -> local string -> ISO at minute precision', () => {
    const iso = new Date(2026, 6, 15, 7, 5).toISOString();

    const local = toLocalDateTimeString(iso);

    expect(local).not.toBeNull();
    expect(localDateTimeToIso(local as string)).toBe(iso);
  });

  it('returns null when a local string cannot be converted', () => {
    expect(localDateTimeToIso('')).toBeNull();
    expect(localDateTimeToIso('garbage')).toBeNull();
  });

  it('builds a default range of exactly the requested hours with no hidden seconds', () => {
    const now = new Date(2026, 0, 10, 12, 34, 59, 900);

    const range = buildDefaultLocalRange(now, 2);

    expect(range.start).toBe('2026-01-10T12:34');
    expect(range.end).toBe('2026-01-10T14:34');
    const startMs = new Date(range.start).getTime();
    const endMs = new Date(range.end).getTime();
    expect((endMs - startMs) / 3600000).toBe(2);
  });
});
