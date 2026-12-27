import { WorkSession } from '../models/work-session';
import {
  addLocalDays,
  buildShift,
  formatBriefDay,
  formatEntryDayLabel,
  parseRate,
  proposeEntryDay,
  proposeShiftTimes,
} from './shift.util';

function session(start: Date, end: Date): WorkSession {
  return {
    id: start.toISOString(),
    workCenterId: 'a',
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    durationHours: 0,
    hourlyRate: 20,
    totalIncome: 0,
    createdAtIso: start.toISOString(),
  };
}

// December 2026: the 27th is a Sunday.
const at = (day: number, hour: number, minute = 0): Date => new Date(2026, 11, day, hour, minute);
const DEFAULT = { start: '08:00', end: '16:00', fromLastSession: false };

describe('proposeShiftTimes', () => {
  it('uses the default schedule without sessions', () => {
    expect(proposeShiftTimes([])).toEqual(DEFAULT);
  });

  it('uses the times of the session that started last, whatever the list order', () => {
    const sessions = [session(at(20, 9), at(20, 12)), session(at(26, 20), at(27, 0, 30))];
    const expected = { start: '20:00', end: '00:30', fromLastSession: true };

    expect(proposeShiftTimes(sessions)).toEqual(expected);
    expect(proposeShiftTimes([...sessions].reverse())).toEqual(expected);
  });

  it('ignores a last session of 24 hours or more, or with equal clock times', () => {
    expect(proposeShiftTimes([session(at(20, 9), at(21, 10))])).toEqual(DEFAULT);
    expect(proposeShiftTimes([session(at(20, 9), at(21, 9))])).toEqual(DEFAULT);
  });
});

describe('proposeEntryDay', () => {
  const night = { start: '20:00', end: '00:30' };

  it('proposes today for a daytime schedule', () => {
    expect(proposeEntryDay([], { start: '08:00', end: '16:00' }, at(27, 10))).toBe('2026-12-27');
  });

  it('proposes yesterday for a night schedule, unless a session already starts then', () => {
    expect(proposeEntryDay([], night, at(27, 10))).toBe('2026-12-26');
    expect(proposeEntryDay([session(at(26, 20), at(27, 1))], night, at(27, 10))).toBe('2026-12-27');
  });
});

describe('buildShift', () => {
  it('ends the same day when the exit is later than the entry', () => {
    expect(buildShift('2026-12-26', { start: '08:00', end: '16:30' })).toEqual({
      endDay: '2026-12-26',
      startIso: at(26, 8).toISOString(),
      endIso: at(26, 16, 30).toISOString(),
      hours: 8.5,
    });
  });

  it('ends the next day when the exit is earlier, including midnight', () => {
    expect(buildShift('2026-12-26', { start: '20:00', end: '00:30' })?.endIso).toBe(
      at(27, 0, 30).toISOString(),
    );
    expect(buildShift('2026-12-26', { start: '20:00', end: '00:00' })).toMatchObject({
      endDay: '2026-12-27',
      hours: 4,
    });
  });

  it('rejects equal times', () => {
    expect(buildShift('2026-12-26', { start: '20:00', end: '20:00' })).toBeNull();
  });
});

describe('day keys and labels', () => {
  it('steps calendar days across months, years and clock changes', () => {
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addLocalDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addLocalDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addLocalDays('2026-10-25', 1)).toBe('2026-10-26');
  });

  it('names today, yesterday and other days, with the year only when it differs', () => {
    const today = '2026-12-27';

    expect(formatEntryDayLabel(today, today)).toBe('Hoy, domingo 27 de diciembre');
    expect(formatEntryDayLabel('2026-12-26', today)).toBe('Ayer, sábado 26 de diciembre');
    expect(formatEntryDayLabel('2026-12-21', today)).toBe('Lunes 21 de diciembre');
    expect(formatEntryDayLabel('2025-12-31', today)).toBe('Miércoles 31 de diciembre de 2025');
    expect(formatBriefDay('2026-12-26', today)).toBe('sáb 26 dic');
    expect(formatBriefDay('2025-12-31', today)).toBe('mié 31 dic 2025');
  });
});

describe('parseRate', () => {
  it('accepts comma or dot with at most two decimals', () => {
    expect(parseRate('20,5')).toBe(20.5);
    expect(parseRate(' 20.25 ')).toBe(20.25);
    expect(parseRate('20')).toBe(20);
    expect(['', '-1', '20.255', '1.000,50', 'abc'].map(parseRate)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});
