import type { LoggedSet, WorkoutSession } from '../../types';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { getWorkoutCompletionSummary } from './workoutCompletion';
import {
  addDiagnosticCooldown,
  diagnosticCooldownKey,
  getActiveWorkoutDiagnostic,
  getActiveWorkoutDiagnostics,
  getPostWorkoutDiagnostics,
  isDiagnosticCoolingDown,
  normalizeDiagnosticCooldowns,
} from './workoutDiagnostics';

function makeSession(
  id: string,
  startedAt: string,
  status: WorkoutSession['status'],
  name = 'Push Day',
  durationSeconds = 1800,
): WorkoutSession {
  return {
    id,
    userId: 'u1',
    name,
    startedAt,
    endedAt: status === 'completed' ? startedAt : undefined,
    durationSeconds,
    status,
    createdAt: startedAt,
    updatedAt: startedAt,
  };
}

function makeSet(
  id: string,
  sessionId: string,
  exerciseId: string,
  setIndex: number,
  weightKg: number,
  reps: number,
  type: LoggedSet['type'] = 'working',
): LoggedSet {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id,
    userId: 'u1',
    sessionId,
    exerciseId,
    setIndex,
    weightKg,
    reps,
    type,
    completed: true,
    performedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

describe('active workout diagnostics', () => {
  const exercise = EXERCISE_LIBRARY[0];

  it('detects rep falloff and includes recent set context in the AI prompt', () => {
    const active = makeSession('active', '2026-01-03T00:00:00.000Z', 'in_progress');
    const diagnostic = getActiveWorkoutDiagnostic(
      exercise.id,
      exercise.name,
      active.id,
      [active],
      [
        makeSet('set-1', active.id, exercise.id, 1, 50, 12),
        makeSet('set-2', active.id, exercise.id, 2, 50, 9),
        makeSet('set-3', active.id, exercise.id, 3, 50, 6),
      ],
      'kg',
    );

    expect(diagnostic?.type).toBe('rep_falloff');
    expect(diagnostic?.message).toContain('12 → 9 → 6');
    expect(diagnostic?.prompt).toContain(`Exercise: ${exercise.name}`);
    expect(diagnostic?.prompt).toContain('Set 1: 50 kg × 12 reps');
    expect(diagnostic?.prompt).toContain('rep falloff');
  });

  it('keeps simultaneous trigger types available so one cooldown cannot hide another', () => {
    const previous = makeSession('previous', '2026-01-02T00:00:00.000Z', 'completed');
    const active = makeSession('active', '2026-01-03T00:00:00.000Z', 'in_progress');
    const diagnostics = getActiveWorkoutDiagnostics(
      exercise.id,
      exercise.name,
      active.id,
      [previous, active],
      [
        makeSet('previous-set', previous.id, exercise.id, 1, 50, 12),
        makeSet('active-1', active.id, exercise.id, 1, 45, 12),
        makeSet('active-2', active.id, exercise.id, 2, 45, 9),
        makeSet('active-3', active.id, exercise.id, 3, 45, 6),
      ],
      'kg',
    );
    expect(diagnostics.map((diagnostic) => diagnostic.type)).toEqual([
      'rep_falloff',
      'weight_drop',
    ]);
  });

  it('flags a steep working-set jump and back-to-back failure sets', () => {
    const active = makeSession('active', '2026-01-03T00:00:00.000Z', 'in_progress');
    const jump = getActiveWorkoutDiagnostic(
      exercise.id,
      exercise.name,
      active.id,
      [active],
      [
        makeSet('set-1', active.id, exercise.id, 1, 50, 8),
        makeSet('set-2', active.id, exercise.id, 2, 65, 5),
      ],
      'kg',
    );
    expect(jump?.type).toBe('over_exertion');
    expect(jump?.message).toContain('50 kg to 65 kg');
    expect(jump?.prompt).toContain('Set 2: 65 kg × 5 reps');

    const maxEffort = getActiveWorkoutDiagnostic(
      exercise.id,
      exercise.name,
      active.id,
      [active],
      [
        makeSet('failure-1', active.id, exercise.id, 1, 50, 8, 'failure'),
        makeSet('failure-2', active.id, exercise.id, 2, 50, 6, 'failure'),
      ],
      'kg',
    );
    expect(maxEffort?.type).toBe('over_exertion');
    expect(maxEffort?.message).toContain('back-to-back max-effort sets');
  });

  it('detects a five-session plateau and a lower load with structured prompts', () => {
    const pastSessions = Array.from({ length: 4 }, (_, index) =>
      makeSession(`past-${index}`, `2026-01-0${index + 1}T00:00:00.000Z`, 'completed'),
    );
    const active = makeSession('active', '2026-01-10T00:00:00.000Z', 'in_progress');
    const plateauSets = [
      ...pastSessions.map((session, index) =>
        makeSet(`past-set-${index}`, session.id, exercise.id, 1, 80, 8),
      ),
      makeSet('active-set', active.id, exercise.id, 1, 80, 8),
    ];
    const plateau = getActiveWorkoutDiagnostic(
      exercise.id,
      exercise.name,
      active.id,
      [...pastSessions, active],
      plateauSets,
      'kg',
    );
    expect(plateau?.type).toBe('weight_plateau');
    expect(plateau?.message).toContain('80 kg for 5 sessions');

    const previous = pastSessions[pastSessions.length - 1];
    const drop = getActiveWorkoutDiagnostic(
      exercise.id,
      exercise.name,
      active.id,
      [previous, active],
      [
        makeSet('previous-set', previous.id, exercise.id, 1, 80, 8),
        makeSet('active-drop', active.id, exercise.id, 1, 65, 8),
      ],
      'kg',
    );
    expect(drop?.type).toBe('weight_drop');
    expect(drop?.prompt).toContain('Most recent previous session sets');
    expect(drop?.prompt).toContain('Set 1: 65 kg × 8 reps');
  });
});

describe('post-workout diagnostics', () => {
  it('identifies lower session trends, skipped muscles, and a return after a break', () => {
    const currentExercise = EXERCISE_LIBRARY[0];
    const skippedExercise = EXERCISE_LIBRARY.find((candidate) =>
      candidate.primaryMuscle !== currentExercise.primaryMuscle &&
      !currentExercise.secondaryMuscles.includes(candidate.primaryMuscle),
    );
    expect(skippedExercise).toBeTruthy();

    const first = makeSession('past-1', '2026-02-10T00:00:00.000Z', 'completed');
    const second = makeSession('past-2', '2026-02-15T00:00:00.000Z', 'completed');
    first.endedAt = '2026-02-10T00:00:00.000Z';
    second.endedAt = '2026-02-15T00:00:00.000Z';
    const current = makeSession('current', '2026-03-01T00:00:00.000Z', 'completed');
    const historicalSets = [first, second].flatMap((session) => [
      makeSet(`${session.id}-current-muscle`, session.id, currentExercise.id, 1, 100, 10),
      makeSet(`${session.id}-skipped-muscle`, session.id, skippedExercise!.id, 2, 60, 10),
    ]);
    const currentSets = [makeSet('current-set', current.id, currentExercise.id, 1, 50, 8)];
    const allSets = [...historicalSets, ...currentSets];
    const summary = getWorkoutCompletionSummary(
      current,
      [first, second, current],
      allSets,
      EXERCISE_LIBRARY,
    );

    const diagnostics = getPostWorkoutDiagnostics(
      current,
      summary,
      [first, second, current],
      allSets,
      EXERCISE_LIBRARY,
      'kg',
    );
    expect(diagnostics.map((diagnostic) => diagnostic.type)).toEqual([
      'volume_intensity_dip',
      'muscle_group_skipped',
      'return_after_break',
    ]);
    expect(diagnostics[0].prompt).toContain('Recent sessions:');
    expect(diagnostics[1].message).toContain(skippedExercise!.primaryMuscle);
    expect(diagnostics[2].message).toContain('14 days');
  });
});

describe('diagnostic cooldowns', () => {
  it('keys suppressions by type and scope and drops expired entries', () => {
    const now = 1000;
    const cooldowns = addDiagnosticCooldown({}, 'weight_drop', 'ex_squat', now);
    expect(diagnosticCooldownKey('weight_drop', 'ex_squat')).not.toBe(
      diagnosticCooldownKey('rep_falloff', 'ex_squat'),
    );
    expect(isDiagnosticCoolingDown(cooldowns, 'weight_drop', 'ex_squat', now + 1)).toBe(true);
    expect(isDiagnosticCoolingDown(cooldowns, 'weight_drop', 'ex_bench', now + 1)).toBe(false);
    expect(isDiagnosticCoolingDown(cooldowns, 'weight_drop', 'ex_squat', now + 25 * 60 * 60 * 1000)).toBe(false);
    expect(normalizeDiagnosticCooldowns({ ...cooldowns, invalid: 'forever' }, now)).toEqual(cooldowns);
  });
});
