import type { LoggedSet, TemplateExercise, WorkoutTemplate } from '../../types';

/**
 * One-line prescription for a template exercise, e.g. "4 sets × 8 @ 60 kg".
 * Missing pieces are omitted, never rendered as undefined.
 */
export function formatPrescription(te: TemplateExercise): string {
  let line = `${te.plannedSets || 3} sets`;
  if (te.plannedReps) line += ` × ${te.plannedReps}`;
  if (te.plannedWeightKg) line += ` @ ${te.plannedWeightKg} kg`;
  return line;
}

let setSeq = 0;

/** Total planned sets across a template's exercises. */
export function countTemplateSets(
  exercises: Pick<TemplateExercise, 'plannedSets'>[] | undefined | null
): number {
  let total = 0;
  for (const te of exercises || []) total += Math.max(0, te.plannedSets || 0);
  return total;
}

/**
 * Estimated session volume (kg) from prescriptions: sets × reps × weight
 * per exercise. Unprescribed pieces contribute 0 — bodyweight work and
 * open targets simply don't move the estimate.
 */
export function estimateTemplateVolume(
  exercises: Pick<TemplateExercise, 'plannedSets' | 'plannedReps' | 'plannedWeightKg'>[] | undefined | null
): number {
  let total = 0;
  for (const te of exercises || []) {
    total += (te.plannedSets || 0) * (te.plannedReps || 0) * (te.plannedWeightKg || 0);
  }
  return Math.round(total);
}
/**
 * Build the opening sets for a session started from a template: one
 * LoggedSet per planned set of every template exercise, pre-filled with the
 * prescribed reps/weight. Unprescribed values stay 0, which the session view
 * renders as empty fields. completed=false throughout — nothing is logged
 * until the athlete checks it off.
 *
 * When history is provided, performed exercises instead expand with their
 * last performance: same number of sets, pre-filled with the previous
 * weight/reps (types carried over, completion reset).
 */
export function buildPlannedSets(
  template: WorkoutTemplate,
  userId: string,
  sessionId: string,
  nowIso: string,
  makeId: () => string = () => `c_${Date.now().toString(36)}_${(setSeq++).toString(36)}`,
  historyByExercise?: Map<string, LoggedSet[]>
): LoggedSet[] {
  const sets: LoggedSet[] = [];
  for (const te of template.exercises || []) {
    const prior = [...(historyByExercise?.get(te.exerciseId) || [])]
      .sort((a, b) => a.setIndex - b.setIndex);
    if (prior.length > 0) {
      prior.forEach((prev, i) => {
        sets.push({
          id: makeId(),
          userId,
          sessionId,
          exerciseId: te.exerciseId,
          setIndex: i + 1,
          weightKg: prev.weightKg || 0,
          reps: prev.reps || 0,
          type: prev.type || 'working',
          completed: false,
          performedAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      });
      continue;
    }
    const count = Math.max(1, te.plannedSets || 1);
    for (let i = 0; i < count; i++) {
      sets.push({
        id: makeId(),
        userId,
        sessionId,
        exerciseId: te.exerciseId,
        setIndex: i + 1,
        weightKg: te.plannedWeightKg || 0,
        reps: te.plannedReps || 0,
        type: 'working',
        completed: false,
        performedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }
  return sets;
}

/**
 * Apply a changed load to subsequent empty sets, leaving entered values intact.
 */
export function carryWeightToFollowingSets(
  sets: LoggedSet[],
  setId: string,
  weightKg: number,
  updatedAt: string,
  autoFilledSetIds: ReadonlySet<string> = new Set()
): LoggedSet[] {
  const source = sets.find((set) => set.id === setId);
  if (!source) return [];
  const ordered = sets
    .filter((set) => set.exerciseId === source.exerciseId)
    .sort((a, b) => a.setIndex - b.setIndex);
  const sourceIndex = ordered.findIndex((set) => set.id === setId);

  const updated: LoggedSet[] = [];
  for (const set of ordered.slice(sourceIndex + 1)) {
    if (set.completed || (set.weightKg !== 0 && !autoFilledSetIds.has(set.id))) break;
    updated.push({ ...set, weightKg, updatedAt });
  }
  return updated;
}
