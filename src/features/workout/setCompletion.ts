import type { LoggedSet } from '../../types';

/** A logged set needs an actual load and rep count before it can be completed. */
export function isSetReadyToComplete(set: Pick<LoggedSet, 'weightKg' | 'reps'>): boolean {
  return Number.isFinite(set.weightKg)
    && Number.isFinite(set.reps)
    && set.weightKg > 0
    && set.reps > 0;
}
