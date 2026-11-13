import type { LoggedSet, WorkoutSession, WorkoutTemplate } from '../../types';

export interface ExerciseHistory {
  /** Most-recent completed session sets for this exercise (ascending setIndex). */
  recent: LoggedSet[];
  /** Session those recent sets came from. */
  recentSession: WorkoutSession | null;
  /** Previous completed session sets for comparing actual performance. */
  previous: LoggedSet[];
  /** Heaviest single set ever (max weightKg, tie-break max reps). */
  best: LoggedSet | null;
  /** Best set per setIndex across all completed sessions (blank where never performed). */
  bestByIndex: LoggedSet[];
}

function completedSorted(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions
    .filter((s) => s.status === 'completed' && !s.deletedAt)
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
}

function setsFor(sets: LoggedSet[], sessionId: string, exerciseId: string): LoggedSet[] {
  return sets
    .filter((st) => st.sessionId === sessionId && st.exerciseId === exerciseId && !st.deletedAt)
    .sort((a, b) => a.setIndex - b.setIndex);
}

/** Most-recent completed performance of one exercise. */
export function getRecentSetsForExercise(
  exerciseId: string,
  sessions: WorkoutSession[],
  sets: LoggedSet[]
): { sets: LoggedSet[]; session: WorkoutSession } | null {
  for (const s of completedSorted(sessions)) {
    const rows = setsFor(sets, s.id, exerciseId);
    if (rows.length > 0) return { sets: rows, session: s };
  }
  return null;
}

/** Previous completed performance, excluding the most-recent session. */
export function getPreviousSetsForExercise(
  exerciseId: string,
  sessions: WorkoutSession[],
  sets: LoggedSet[]
): LoggedSet[] {
  let mostRecentFound = false;
  for (const s of completedSorted(sessions)) {
    const rows = setsFor(sets, s.id, exerciseId);
    if (rows.length === 0) continue;
    if (mostRecentFound) return rows;
    mostRecentFound = true;
  }
  return [];
}

/** Heaviest single set ever logged for one exercise. */
export function getBestSetForExercise(
  exerciseId: string,
  sessions: WorkoutSession[],
  sets: LoggedSet[]
): LoggedSet | null {
  const doneIds = new Set(completedSorted(sessions).map((s) => s.id));
  let best: LoggedSet | null = null;
  for (const st of sets) {
    if (st.exerciseId !== exerciseId || st.deletedAt) continue;
    if (!doneIds.has(st.sessionId)) continue;
    if (!best || st.weightKg > best.weightKg || (st.weightKg === best.weightKg && st.reps > best.reps)) {
      best = st;
    }
  }
  return best;
}

/**
 * Best set per setIndex across all completed sessions: for each position
 * (set 1, set 2, …) the heaviest weight ever logged (tie-break max reps).
 * Powers the detail table's BEST column; empty when never performed.
 */
export function getBestSetsByIndex(
  exerciseId: string,
  sessions: WorkoutSession[],
  sets: LoggedSet[]
): LoggedSet[] {
  const doneIds = new Set(completedSorted(sessions).map((s) => s.id));
  const bestByIdx = new Map<number, LoggedSet>();
  for (const st of sets) {
    if (st.exerciseId !== exerciseId || st.deletedAt) continue;
    if (!doneIds.has(st.sessionId)) continue;
    if (!(st.weightKg > 0 || st.reps > 0)) continue;
    const cur = bestByIdx.get(st.setIndex);
    if (!cur || st.weightKg > cur.weightKg || (st.weightKg === cur.weightKg && st.reps > cur.reps)) {
      bestByIdx.set(st.setIndex, st);
    }
  }
  return [...bestByIdx.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, st]) => st);
}

/** Recent + best per exercise in a template. Missing history stays empty (null). */
export function getTemplateExerciseHistory(
  template: WorkoutTemplate,
  sessions: WorkoutSession[],
  sets: LoggedSet[]
): Map<string, ExerciseHistory> {
  const out = new Map<string, ExerciseHistory>();
  for (const te of template.exercises || []) {
    if (out.has(te.exerciseId)) continue;
    const recent = getRecentSetsForExercise(te.exerciseId, sessions, sets);
    const best = getBestSetForExercise(te.exerciseId, sessions, sets);
    out.set(te.exerciseId, {
      recent: recent ? recent.sets : [],
      recentSession: recent ? recent.session : null,
      previous: getPreviousSetsForExercise(te.exerciseId, sessions, sets),
      best,
      bestByIndex: getBestSetsByIndex(te.exerciseId, sessions, sets),
    });
  }
  return out;
}

/** "8 × 20" (weight rendered in the given unit) or null when never performed. */
export function formatSetPair(
  set: Pick<LoggedSet, 'weightKg' | 'reps'> | null | undefined,
  weightUnit: 'kg' | 'lb' = 'kg'
): string | null {
  if (!set || !(set.weightKg > 0 || set.reps > 0)) return null;
  const w = weightUnit === 'lb' ? Math.round(set.weightKg * 2.20462 * 10) / 10 : set.weightKg;
  return `${set.reps} × ${w}`;
}

/** Sum of weight×reps over a set list (kg). */
export function sumVolumeKg(sets: Pick<LoggedSet, 'weightKg' | 'reps'>[]): number {
  return sets.reduce((sum, s) => sum + (s.weightKg || 0) * (s.reps || 0), 0);
}
