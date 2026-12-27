import { normalizeFilterDateTimeValue } from './history-filter-datetime.util';
import {
  formatSelectedSpecificDates,
  formatSpecificDateShort
} from './history-specific-date-filter.util';

type ProcessEnv = Record<string, string | undefined>;
const processEnv = (globalThis as unknown as { process: { env: ProcessEnv } }).process.env;

// `new Date('YYYY-MM-DD')` is parsed as UTC midnight, which is the previous local day in the
// Americas. Node re-reads process.env.TZ on assignment, so the offset below is really applied.
describe('date-only filter values in a negative UTC offset zone', () => {
  const originalTimeZone = processEnv['TZ'];

  beforeEach(() => {
    processEnv['TZ'] = 'America/Bogota';
  });

  afterEach(() => {
    if (originalTimeZone === undefined) {
      delete processEnv['TZ'];
    } else {
      processEnv['TZ'] = originalTimeZone;
    }
  });

  it('applies the simulated time zone (guard for the other tests)', () => {
    expect(new Date(2026, 5, 10, 12).getTimezoneOffset()).toBe(300);
  });

  it('returns date-only values unchanged, however many times they are normalized', () => {
    let value = normalizeFilterDateTimeValue('2026-06-10');
    value = normalizeFilterDateTimeValue(value);
    value = normalizeFilterDateTimeValue(value);

    expect(value).toBe('2026-06-10');
  });

  it('rejects date-only values that are not real calendar days', () => {
    expect(normalizeFilterDateTimeValue('2026-02-30')).toBeNull();
    expect(normalizeFilterDateTimeValue('2026-13-01')).toBeNull();
  });

  it('keeps converting full ISO strings to the local day', () => {
    // 03:00Z is 22:00 of the previous day in UTC-5.
    expect(normalizeFilterDateTimeValue('2026-06-10T03:00:00.000Z')).toBe('2026-06-09');
    expect(normalizeFilterDateTimeValue(['2026-06-10T15:00:00.000Z'])).toBe('2026-06-10');
  });

  it('formats selected specific dates with the chosen day', () => {
    expect(formatSelectedSpecificDates(['2026-06-10', '2026-06-11'])).toBe('10/06/2026, 11/06/2026');
  });

  it('formats a specific date chip with the chosen day', () => {
    expect(formatSpecificDateShort('2026-06-10')).toBe('10/6');
    expect(formatSpecificDateShort('no-es-fecha')).toBe('no-es-fecha');
  });
});
