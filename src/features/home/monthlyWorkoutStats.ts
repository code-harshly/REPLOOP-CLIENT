import type { LoggedSet, WorkoutSession } from '../../types';
import { toLocalDateKey } from '../../lib/dates';

export interface MonthlyWorkoutStats {
  completedWorkouts: number;
  completedSets: number;
}

/** Dashboard-only monthly totals, based on the device's local calendar. */
export function getMonthlyWorkoutStats(
  sessions: WorkoutSession[],
  sets: LoggedSet[],
  now: Date = new Date(),
): MonthlyWorkoutStats {
  const monthKey = toLocalDateKey(now).slice(0, 7);
  const completedSessionIds = new Set(
    sessions
      .filter((session) => {
        if (session.status !== 'completed' || session.deletedAt) return false;
        const finishedAt = session.endedAt || session.startedAt;
        return Boolean(finishedAt) && toLocalDateKey(new Date(finishedAt)).startsWith(monthKey);
      })
      .map((session) => session.id),
  );

  return {
    completedWorkouts: completedSessionIds.size,
    // A saved row is not necessarily performed: only checked-off sets count.
    completedSets: sets.filter(
      (set) => completedSessionIds.has(set.sessionId) && set.completed === true,
    ).length,
  };
}
