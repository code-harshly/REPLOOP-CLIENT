import type { Exercise, LoggedSet, WorkoutSession } from '../../types';

export interface WorkoutVolumeComparison {
  previousVolumeKg: number;
  differenceKg: number;
  differencePercent: number | null;
}

export interface WorkoutLoadPr {
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
}

export interface WorkoutCompletionSummary {
  completedSets: LoggedSet[];
  performedExercises: Exercise[];
  musclesTrained: string[];
  totalVolumeKg: number;
  volumeBySetKg: number[];
  intensityPerHour: number | null;
  loadPrs: WorkoutLoadPr[];
  volumeComparison: WorkoutVolumeComparison | null;
}

function isCompleted(set: LoggedSet): boolean {
  return !set.deletedAt && set.completed !== false && set.weightKg > 0 && set.reps > 0;
}

function volumeForSession(sets: LoggedSet[], sessionId: string): number {
  return sets
    .filter((set) => set.sessionId === sessionId && isCompleted(set))
    .reduce((total, set) => total + set.weightKg * set.reps, 0);
}

export function getWorkoutCompletionSummary(
  session: WorkoutSession,
  allSessions: WorkoutSession[],
  allSets: LoggedSet[],
  exerciseLibrary: Exercise[],
): WorkoutCompletionSummary {
  const completedSets = allSets.filter(
    (set) => set.sessionId === session.id && isCompleted(set),
  );
  const totalVolumeKg = completedSets.reduce(
    (total, set) => total + set.weightKg * set.reps,
    0,
  );
  const performedIds = new Set(
    completedSets.filter((set) => set.type !== 'warmup').map((set) => set.exerciseId),
  );
  const performedExercises = exerciseLibrary.filter((exercise) => performedIds.has(exercise.id));
  const musclesTrained = Array.from(
    new Set(
      performedExercises.flatMap((exercise) => [
        exercise.primaryMuscle,
        ...exercise.secondaryMuscles,
      ]),
    ),
  );

  const previousSessions = allSessions
    .filter((candidate) =>
      candidate.id !== session.id &&
      candidate.status === 'completed' &&
      !candidate.deletedAt &&
      (session.templateId
        ? candidate.templateId === session.templateId
        : !candidate.templateId && candidate.name === session.name),
    )
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  const previousSession = previousSessions.find(
    (candidate) => allSets.some((set) => set.sessionId === candidate.id && isCompleted(set)),
  );
  const previousVolumeKg = previousSession
    ? volumeForSession(allSets, previousSession.id)
    : null;

  const previousBestByExercise = new Map<string, number>();
  const previousSessionIds = new Set(
    allSessions
      .filter((candidate) =>
        candidate.id !== session.id &&
        candidate.status === 'completed' &&
        !candidate.deletedAt,
      )
      .map((candidate) => candidate.id),
  );
  for (const set of allSets) {
    if (
      previousSessionIds.has(set.sessionId) &&
      set.type !== 'warmup' &&
      isCompleted(set)
    ) {
      previousBestByExercise.set(
        set.exerciseId,
        Math.max(previousBestByExercise.get(set.exerciseId) ?? 0, set.weightKg),
      );
    }
  }

  const loadPrs = performedExercises.flatMap((exercise) => {
    const bestLoad = Math.max(
      ...completedSets
        .filter((set) => set.exerciseId === exercise.id && set.type !== 'warmup')
        .map((set) => set.weightKg),
    );
    const previousBest = previousBestByExercise.get(exercise.id);
    return previousBest != null && bestLoad > previousBest
      ? [{ exerciseId: exercise.id, exerciseName: exercise.name, weightKg: bestLoad }]
      : [];
  });

  return {
    completedSets,
    performedExercises,
    musclesTrained,
    totalVolumeKg,
    volumeBySetKg: completedSets
      .filter((set) => set.type !== 'warmup')
      .map((set) => set.weightKg * set.reps),
    intensityPerHour:
      session.durationSeconds > 0
        ? performedExercises.length / (session.durationSeconds / 3600)
        : null,
    loadPrs,
    volumeComparison:
      previousSession && previousVolumeKg != null
        ? {
            previousVolumeKg,
            differenceKg: totalVolumeKg - previousVolumeKg,
            differencePercent:
              previousVolumeKg > 0
                ? ((totalVolumeKg - previousVolumeKg) / previousVolumeKg) * 100
                : null,
          }
        : null,
  };
}
