import { WorkSession } from '../../models/work-session';

import {
  extractLocalDateKey,
  filterSessionsBySpecificDates,
  formatSelectedSpecificDates
} from './history-specific-date-filter.util';

describe('history specific date filter utils', () => {
  const sessions: WorkSession[] = [
    {
      id: 'first',
      workCenterId: 'center-1',
      startIso: '2026-03-16T08:00:00.000Z',
      endIso: '2026-03-16T10:00:00.000Z',
      durationHours: 2,
      hourlyRate: 10,
      totalIncome: 20,
      createdAtIso: '2026-03-16T10:01:00.000Z'
    },
    {
      id: 'second',
      workCenterId: 'center-1',
      startIso: '2026-03-18T08:00:00.000Z',
      endIso: '2026-03-18T10:00:00.000Z',
      durationHours: 2,
      hourlyRate: 10,
      totalIncome: 20,
      createdAtIso: '2026-03-18T10:01:00.000Z'
    }
  ];

  it('filters sessions by concrete selected dates', () => {
    expect(filterSessionsBySpecificDates(sessions, ['2026-03-16']).map((session) => session.id)).toEqual(['first']);
    expect(filterSessionsBySpecificDates(sessions, ['2026-03-18']).map((session) => session.id)).toEqual(['second']);
  });

  it('returns empty results when no dates are selected', () => {
    expect(filterSessionsBySpecificDates(sessions, [])).toEqual([]);
  });

  it('formats selected date labels and extracts local keys', () => {
    expect(formatSelectedSpecificDates([])).toBe('Sin fechas seleccionadas');
    expect(formatSelectedSpecificDates(['2026-03-16', '2026-03-18'])).toContain('16/03/2026');
    expect(extractLocalDateKey('2026-03-16T08:00:00.000Z')).toBeTruthy();
  });
});
