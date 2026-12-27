import { WorkSession } from '../../models/work-session';
import { filterSessionsByStartDateRange } from './history-range-filter.util';

function buildSession(id: string, start: Date, end: Date): WorkSession {
  return {
    id,
    workCenterId: 'center-1',
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    durationHours: (end.getTime() - start.getTime()) / 3600000,
    hourlyRate: 10,
    totalIncome: 0,
    createdAtIso: start.toISOString()
  };
}

describe('filterSessionsByStartDateRange', () => {
  const dayBefore = buildSession('before', new Date(2026, 2, 9, 9), new Date(2026, 2, 9, 17));
  const onFrom = buildSession('on-from', new Date(2026, 2, 10, 0, 30), new Date(2026, 2, 10, 8));
  const overnightOnTo = buildSession('overnight-on-to', new Date(2026, 2, 12, 22), new Date(2026, 2, 13, 6));
  const lateOnTo = buildSession('late-on-to', new Date(2026, 2, 12, 23, 59), new Date(2026, 2, 13, 1));
  const dayAfter = buildSession('after', new Date(2026, 2, 13, 9), new Date(2026, 2, 13, 17));
  const sessions = [dayBefore, onFrom, overnightOnTo, lateOnTo, dayAfter];

  function ids(from: string, to: string): string[] {
    return filterSessionsByStartDateRange(sessions, from, to).map((session) => session.id);
  }

  it('keeps an overnight shift that starts on the To day', () => {
    expect(ids('2026-03-10', '2026-03-12')).toEqual(['on-from', 'overnight-on-to', 'late-on-to']);
  });

  it('is inclusive at both ends', () => {
    expect(ids('2026-03-12', '2026-03-12')).toEqual(['overnight-on-to', 'late-on-to']);
  });

  it('treats an empty bound as no limit', () => {
    expect(ids('', '2026-03-10')).toEqual(['before', 'on-from']);
    expect(ids('2026-03-13', '')).toEqual(['after']);
    expect(ids('', '')).toHaveLength(5);
  });

  it('ignores a malformed bound instead of hiding everything', () => {
    expect(ids('garbage', '')).toHaveLength(5);
  });

  it('drops sessions whose start cannot be parsed', () => {
    const broken: WorkSession = { ...dayBefore, id: 'broken', startIso: 'nope' };

    expect(filterSessionsByStartDateRange([broken], '', '').map((session) => session.id)).toEqual([]);
  });
});
