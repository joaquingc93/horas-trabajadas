import { WorkSession } from '../../models/work-session';
import {
  buildMonthGrid,
  formatDuration,
  formatShortDay,
  groupSessionsByMonth,
  monthPeriodRange,
  pickDay
} from './history-view.util';

function session(id: string, start: Date, durationHours: number, totalIncome: number): WorkSession {
  return {
    id,
    workCenterId: 'center-1',
    startIso: start.toISOString(),
    endIso: start.toISOString(),
    durationHours,
    hourlyRate: 10,
    totalIncome,
    createdAtIso: start.toISOString()
  };
}

describe('history view utils', () => {
  it.each([
    ['this-month' as const, new Date(2026, 11, 27), '2026-12-01', '2026-12-31'],
    ['last-month' as const, new Date(2026, 11, 27), '2026-11-01', '2026-11-30'],
    ['last-month' as const, new Date(2027, 0, 1), '2026-12-01', '2026-12-31'],
    ['last-month' as const, new Date(2028, 2, 31, 23, 59), '2028-02-01', '2028-02-29']
  ])('gives the %s range seen from %s', (period, now, from, to) => {
    expect(monthPeriodRange(period, now)).toEqual({ from, to });
  });

  it('groups by local start month, keeping either sort order, with subtotals', () => {
    const newest = session('a', new Date(2027, 0, 1, 0, 30), 4.2, 42);
    const late = session('b', new Date(2026, 11, 31, 23, 30), 8.33, 0.1);
    const early = session('c', new Date(2026, 11, 1, 8, 0), 8.33, 0.2);

    const descending = groupSessionsByMonth([newest, late, early]);
    expect(descending.map((group) => group.name)).toEqual(['Enero 2027', 'Diciembre 2026']);
    expect(descending[1].sessions.map((item) => item.id)).toEqual(['b', 'c']);
    expect(descending[1].minutes).toBe(1000);
    expect(descending[1].income).toBe(0.3);

    const ascending = groupSessionsByMonth([early, late, newest]);
    expect(ascending.map((group) => group.key)).toEqual(['2026-12', '2027-01']);
    expect(ascending[0].sessions.map((item) => item.id)).toEqual(['c', 'b']);
  });

  it.each([
    [8.5, '8 h 30 min'],
    [4.2, '4 h 12 min'],
    [2, '2 h'],
    [1.9999, '2 h'],
    [0.25, '15 min'],
    [0, '0 h']
  ])('formats %s hours as %s', (hours, label) => {
    expect(formatDuration(hours)).toBe(label);
  });

  it('builds a Monday-first month grid', () => {
    // 1 December 2026 is a Tuesday; 1 November 2026 is a Sunday.
    const december = buildMonthGrid(2026, 11);
    expect(december.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(december).toHaveLength(32);
    expect(buildMonthGrid(2026, 10).indexOf('2026-11-01')).toBe(6);
  });

  it('picks a range, swapping when the second tap is earlier, and restarts on the third', () => {
    const first = pickDay('range', [], '2026-12-22');
    const range = pickDay('range', first, '2026-12-15');

    expect(range).toEqual(['2026-12-15', '2026-12-22']);
    expect(pickDay('range', first, '2026-12-22')).toEqual(['2026-12-22']);
    expect(pickDay('range', range, '2026-12-01')).toEqual(['2026-12-01']);
  });

  it('toggles loose days in date order', () => {
    const picked = pickDay('days', ['2026-12-22'], '2026-12-15');

    expect(picked).toEqual(['2026-12-15', '2026-12-22']);
    expect(pickDay('days', picked, '2026-12-22')).toEqual(['2026-12-15']);
  });

  it('formats a short day', () => {
    expect(formatShortDay('2026-12-05')).toBe('5 dic');
  });
});
