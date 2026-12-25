import { WorkSession } from '../../models/work-session';
import { parseFilterDateTime } from './history-filter-datetime.util';
import { extractLocalDateKey } from './history-specific-date-filter.util';

/**
 * Keeps the sessions whose local START date falls inside [from, to], both inclusive.
 * Bounds are 'YYYY-MM-DD' keys; an empty or malformed bound means no limit. Keys are compared
 * as strings, which avoids timestamp arithmetic that breaks on DST days.
 */
export function filterSessionsByStartDateRange(
  sessions: WorkSession[],
  from: string,
  to: string
): WorkSession[] {
  const fromKey = resolveBoundKey(from);
  const toKey = resolveBoundKey(to);

  return sessions.filter((session) => {
    const startKey = extractLocalDateKey(session.startIso);
    if (startKey === null) {
      return false;
    }

    return (fromKey === null || startKey >= fromKey) && (toKey === null || startKey <= toKey);
  });
}

function resolveBoundKey(value: string): string | null {
  return parseFilterDateTime(value) === null ? null : value;
}
