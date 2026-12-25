import { WorkSession } from '../../models/work-session';

import { sortSessionsByStartDate } from './history-session-sort.util';

describe('history session sort utils', () => {
  const sessions: WorkSession[] = [
    {
      id: 'middle',
      workCenterId: 'center-1',
      startIso: '2026-03-18T08:00:00.000Z',
      endIso: '2026-03-18T10:00:00.000Z',
      durationHours: 2,
      hourlyRate: 10,
      totalIncome: 20,
      createdAtIso: '2026-03-18T10:01:00.000Z'
    },
    {
      id: 'oldest',
      workCenterId: 'center-1',
      startIso: '2026-03-12T08:00:00.000Z',
      endIso: '2026-03-12T10:00:00.000Z',
      durationHours: 2,
      hourlyRate: 10,
      totalIncome: 20,
      createdAtIso: '2026-03-12T10:01:00.000Z'
    },
    {
      id: 'latest',
      workCenterId: 'center-1',
      startIso: '2026-03-29T08:00:00.000Z',
      endIso: '2026-03-29T10:00:00.000Z',
      durationHours: 2,
      hourlyRate: 10,
      totalIncome: 20,
      createdAtIso: '2026-03-29T10:01:00.000Z'
    }
  ];

  it('sorts sessions by oldest first', () => {
    expect(sortSessionsByStartDate(sessions, 'asc').map((session) => session.id)).toEqual([
      'oldest',
      'middle',
      'latest'
    ]);
  });

  it('sorts sessions by latest first', () => {
    expect(sortSessionsByStartDate(sessions, 'desc').map((session) => session.id)).toEqual([
      'latest',
      'middle',
      'oldest'
    ]);
  });

  it('does not mutate the original collection', () => {
    const originalIds = sessions.map((session) => session.id);

    sortSessionsByStartDate(sessions, 'desc');

    expect(sessions.map((session) => session.id)).toEqual(originalIds);
  });
});
