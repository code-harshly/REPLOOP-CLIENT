import type { LoggedSet, WorkoutSession } from '../../types';
import { getMonthlyWorkoutStats } from './monthlyWorkoutStats';

const session = (id: string, finishedAt: string, status: WorkoutSession['status'] = 'completed'): WorkoutSession => ({
  id,
  userId: 'user-1',
  name: 'Workout',
  startedAt: finishedAt,
  endedAt: finishedAt,
  durationSeconds: 0,
  status,
  createdAt: finishedAt,
  updatedAt: finishedAt,
});

const set = (id: string, sessionId: string, completed: boolean): LoggedSet => ({
  id,
  userId: 'user-1',
  sessionId,
  exerciseId: 'ex-1',
  setIndex: 1,
  weightKg: 60,
  reps: 8,
  type: 'working',
  completed,
  performedAt: '2026-02-01T09:00:00.000Z',
  createdAt: '2026-02-01T09:00:00.000Z',
  updatedAt: '2026-02-01T09:00:00.000Z',
});

describe('getMonthlyWorkoutStats', () => {
  it('returns only completed workouts and completed sets in the current month', () => {
    const result = getMonthlyWorkoutStats(
      [
        session('feb-done', '2026-02-12T09:00:00.000Z'),
        session('jan-done', '2026-01-31T09:00:00.000Z'),
        session('feb-active', '2026-02-15T09:00:00.000Z', 'in_progress'),
      ],
      [
        set('set-1', 'feb-done', true),
        set('set-2', 'feb-done', false),
        set('set-3', 'jan-done', true),
        set('set-4', 'feb-active', true),
      ],
      new Date(2026, 1, 20),
    );

    expect(result).toEqual({ completedWorkouts: 1, completedSets: 1 });
  });
});
