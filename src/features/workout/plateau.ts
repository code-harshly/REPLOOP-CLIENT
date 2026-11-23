import type { LoggedSet, WorkoutSession } from '../../types';

export const PLATEAU_WORKOUT_THRESHOLD = 5;

export interface ExerciseWeightDrop {
  previousWeightKg: number;
  currentWeightKg: number;
}

function topSetWeight(
  sets: LoggedSet[],
  sessionId: string,
  exerciseId: string,
  requireCompleted: boolean,
): number | null {
  const weights = sets
    .filter((set) =>
      set.sessionId === sessionId &&
      set.exerciseId === exerciseId &&
      !set.deletedAt &&
      set.type === 'working' &&
      set.weightKg > 0 &&
      set.reps > 0 &&
      (requireCompleted ? set.completed === true : set.completed !== false),
    )
    .map((set) => set.weightKg);
  return weights.length > 0 ? Math.max(...weights) : null;
}

/** Counts consecutive exercise performances at today's top load, including the active workout. */
export function getConsecutiveSameWeightWorkoutCount(
  exerciseId: string,
  activeSessionId: string,
  sessions: WorkoutSession[],
  sets: LoggedSet[],
): number {
  const activeWeight = topSetWeight(sets, activeSessionId, exerciseId, true);
  if (activeWeight == null) return 0;

  const previousSessions = sessions
    .filter((session) =>
      session.id !== activeSessionId &&
      session.status === 'completed' &&
      !session.deletedAt,
    )
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  let count = 1;
  for (const session of previousSessions) {
    const previousWeight = topSetWeight(sets, session.id, exerciseId, false);
    if (previousWeight == null) continue;
    if (previousWeight !== activeWeight) break;
    count += 1;
  }
  return count;
}

/** Returns a drop from the most recent completed performance of this exercise. */
export function getExerciseWeightDrop(
  exerciseId: string,
  activeSessionId: string,
  sessions: WorkoutSession[],
  sets: LoggedSet[],
): ExerciseWeightDrop | null {
  const currentWeight = topSetWeight(sets, activeSessionId, exerciseId, true);
  if (currentWeight == null) return null;

  const previousSessions = sessions
    .filter((session) =>
      session.id !== activeSessionId &&
      session.status === 'completed' &&
      !session.deletedAt,
    )
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  for (const session of previousSessions) {
    const previousWeight = topSetWeight(sets, session.id, exerciseId, false);
    if (previousWeight == null) continue;
    return currentWeight < previousWeight
      ? { previousWeightKg: previousWeight, currentWeightKg: currentWeight }
      : null;
  }
  return null;
}
