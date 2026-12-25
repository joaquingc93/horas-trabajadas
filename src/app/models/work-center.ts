export interface WorkCenter {
  id: string;
  name: string;
  createdAtIso: string;
}

// Id that older app versions used for the single, implicit work center.
export const LEGACY_WORK_CENTER_ID = 'centro-principal';

export const LEGACY_WORK_CENTER: WorkCenter = {
  id: LEGACY_WORK_CENTER_ID,
  name: 'Centro principal',
  createdAtIso: '2026-01-01T00:00:00.000Z'
};
