import type { LoggedSet, WorkoutSession } from '../../types';
import {
  getConsecutiveSameWeightWorkoutCount,
  getExerciseWeightDrop,
  PLATEAU_WORKOUT_THRESHOLD,
} from './plateau';

function session(id: string, startedAt: string, status: WorkoutSession['status'] = 'completed'): WorkoutSession {
  return {
    id,
    userId: 'u1',
    name: 'Workout',
    startedAt,
    durationSeconds: 1800,
    status,
    createdAt: startedAt,
    updatedAt: startedAt,
  };
}

function set(id: string, sessionId: string, weightKg: number, completed = true): LoggedSet {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id,
    userId: 'u1',
    sessionId,
    exerciseId: 'ex_squat',
    setIndex: 1,
    weightKg,
    reps: 8,
    type: 'working',
    completed,
    performedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

describe('getConsecutiveSameWeightWorkoutCount', () => {
  it('counts the active workout toward the five-workout plateau threshold', () => {
    const previousSessions = Array.from({ length: 4 }, (_, index) =>
      session(`past-${index}`, `2026-01-0${index + 1}T00:00:00.000Z`)
    );
    const sessions = [...previousSessions, session('active', '2026-01-10T00:00:00.000Z', 'in_progress')];
    const sets = [
      ...previousSessions.map((previous, index) => set(`set-${index}`, previous.id, 80)),
      set('active-set', 'active', 80),
    ];

    expect(
      getConsecutiveSameWeightWorkoutCount('ex_squat', 'active', sessions, sets)
    ).toBe(PLATEAU_WORKOUT_THRESHOLD);
  });

  it('stops at a different recent top weight and ignores warmups', () => {
    const sessions = [
      session('newest', '2026-01-03T00:00:00.000Z'),
      session('older', '2026-01-02T00:00:00.000Z'),
      session('active', '2026-01-04T00:00:00.000Z', 'in_progress'),
    ];
    const sets = [
      { ...set('newest-warmup', 'newest', 100), type: 'warmup' as const },
      set('newest-set', 'newest', 75),
      set('older-set', 'older', 80),
      set('active-set', 'active', 80),
    ];

    expect(
      getConsecutiveSameWeightWorkoutCount('ex_squat', 'active', sessions, sets)
    ).toBe(1);
  });

  it('does not count sessions without completed working sets or an incomplete active set', () => {
    const sessions = [
      session('past', '2026-01-01T00:00:00.000Z'),
      session('active', '2026-01-02T00:00:00.000Z', 'in_progress'),
    ];
    const warmup: LoggedSet = { ...set('warmup', 'past', 80), type: 'warmup' };

    expect(getConsecutiveSameWeightWorkoutCount('ex_squat', 'active', sessions, [
      warmup,
      set('active-set', 'active', 80),
    ])).toBe(1);
    expect(getConsecutiveSameWeightWorkoutCount('ex_squat', 'active', sessions, [
      warmup,
      set('active-set', 'active', 80, false),
    ])).toBe(0);
  });

  it('ignores completed failure and dropset rows when counting working-weight plateaus', () => {
    const sessions = [
      session('past', '2026-01-01T00:00:00.000Z'),
      session('active', '2026-01-02T00:00:00.000Z', 'in_progress'),
    ];
    expect(
      getConsecutiveSameWeightWorkoutCount('ex_squat', 'active', sessions, [
        { ...set('past-failure', 'past', 80), type: 'failure' },
        { ...set('active-dropset', 'active', 80), type: 'dropset' },
      ]),
    ).toBe(0);
  });
});

describe('getExerciseWeightDrop', () => {
  it('reports a lower current top set than the latest completed workout', () => {
    const previous = session('previous', '2026-01-01T00:00:00.000Z');
    const active = session('active', '2026-01-02T00:00:00.000Z', 'in_progress');
    expect(
      getExerciseWeightDrop('ex_squat', 'active', [previous, active], [
        set('previous-set', 'previous', 50),
        set('active-set', 'active', 45),
      ])
    ).toEqual({ previousWeightKg: 50, currentWeightKg: 45 });
  });

  it('does not report a drop when the current weight matches or exceeds history', () => {
    const previous = session('previous', '2026-01-01T00:00:00.000Z');
    const active = session('active', '2026-01-02T00:00:00.000Z', 'in_progress');
    for (const weightKg of [50, 55]) {
      expect(
        getExerciseWeightDrop('ex_squat', 'active', [previous, active], [
          set('previous-set', 'previous', 50),
          set('active-set', 'active', weightKg),
        ])
      ).toBeNull();
    }
  });
});
