import { EXERCISE_LIBRARY } from '../../data/exercises';
import type { LoggedSet, WorkoutSession } from '../../types';
import { getWorkoutCompletionSummary } from './workoutCompletion';

function makeSession(
  id: string,
  status: WorkoutSession['status'],
  startedAt: string,
): WorkoutSession {
  return {
    id,
    userId: 'u1',
    templateId: 'push-day',
    name: 'Push Day',
    startedAt,
    durationSeconds: 1800,
    status,
    createdAt: startedAt,
    updatedAt: startedAt,
  };
}

function makeSet(
  id: string,
  sessionId: string,
  exerciseId: string,
  weightKg: number,
  reps: number,
): LoggedSet {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id,
    userId: 'u1',
    sessionId,
    exerciseId,
    setIndex: 1,
    weightKg,
    reps,
    type: 'working',
    completed: true,
    performedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

describe('getWorkoutCompletionSummary', () => {
  it('reports actual volume, exercises per hour, load PRs, and matching-session change', () => {
    const previous = makeSession('previous', 'completed', '2026-01-01T00:00:00.000Z');
    const current = makeSession('current', 'completed', '2026-01-02T00:00:00.000Z');
    const firstExercise = EXERCISE_LIBRARY[0];
    const secondExercise = EXERCISE_LIBRARY[1];
    const sets = [
      makeSet('old-1', 'previous', firstExercise.id, 60, 5),
      makeSet('old-2', 'previous', secondExercise.id, 20, 8),
      makeSet('new-1', 'current', firstExercise.id, 50, 5),
      makeSet('new-2', 'current', secondExercise.id, 25, 8),
    ];

    const result = getWorkoutCompletionSummary(
      current,
      [previous, current],
      sets,
      [firstExercise, secondExercise],
    );

    expect(result.totalVolumeKg).toBe(450);
    expect(result.intensityPerHour).toBe(4);
    expect(result.volumeBySetKg).toEqual([250, 200]);
    expect(result.loadPrs).toEqual([
      { exerciseId: secondExercise.id, exerciseName: secondExercise.name, weightKg: 25 },
    ]);
    expect(result.volumeComparison).toEqual({
      previousVolumeKg: 460,
      differenceKg: -10,
      differencePercent: expect.closeTo(-100 / 46),
    });
  });

  it('does not invent a comparison or intensity when history and duration are missing', () => {
    const current = makeSession('current', 'completed', '2026-01-02T00:00:00.000Z');
    current.durationSeconds = 0;
    const result = getWorkoutCompletionSummary(current, [current], [], EXERCISE_LIBRARY);

    expect(result.volumeComparison).toBeNull();
    expect(result.intensityPerHour).toBeNull();
    expect(result.totalVolumeKg).toBe(0);
    expect(result.loadPrs).toEqual([]);
  });
});
