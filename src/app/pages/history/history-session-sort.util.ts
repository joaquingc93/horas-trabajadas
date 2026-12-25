import { WorkSession } from '../../models/work-session';

export type HistorySortDirection = 'asc' | 'desc';

export function sortSessionsByStartDate(
  sessions: readonly WorkSession[],
  direction: HistorySortDirection
): WorkSession[] {
  return [...sessions].sort((leftSession, rightSession) => {
    const leftTime = Date.parse(leftSession.startIso);
    const rightTime = Date.parse(rightSession.startIso);

    if (!Number.isFinite(leftTime) && !Number.isFinite(rightTime)) {
      return 0;
    }

    if (!Number.isFinite(leftTime)) {
      return 1;
    }

    if (!Number.isFinite(rightTime)) {
      return -1;
    }

    return direction === 'asc' ? leftTime - rightTime : rightTime - leftTime;
  });
}
