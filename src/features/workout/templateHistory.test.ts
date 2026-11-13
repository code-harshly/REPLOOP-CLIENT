import {
  getBestSetForExercise,
  getBestSetsByIndex,
  getPreviousSetsForExercise,
  getRecentSetsForExercise,
  getTemplateExerciseHistory,
  formatSetPair,
} from './templateHistory';
import type { LoggedSet, WorkoutSession, WorkoutTemplate } from '../../types';

const now = new Date().toISOString();

function session(id: string, startedAt: string, status: 'completed' | 'in_progress' = 'completed'): WorkoutSession {
  return {
    id, userId: 'u1', name: 'S', startedAt,
    durationSeconds: 60, status, createdAt: now, updatedAt: now,
  };
}

function set(id: string, sessionId: string, exerciseId: string, setIndex: number, weightKg: number, reps: number): LoggedSet {
  return {
    id, userId: 'u1', sessionId, exerciseId, setIndex,
    weightKg, reps, type: 'working',
    performedAt: now, createdAt: now, updatedAt: now,
  };
}

function template(): WorkoutTemplate {
  return {
    id: 't1', userId: 'u1', name: 'T', sortOrder: 0,
    exercises: [
      { id: 'te1', templateId: 't1', exerciseId: 'ex_a', plannedSets: 2, sortOrder: 0 },
      { id: 'te2', templateId: 't1', exerciseId: 'ex_b', plannedSets: 3, sortOrder: 1 },
    ],
    createdAt: now, updatedAt: now,
  };
}

describe('templateHistory', () => {
  it('returns the most-recent completed session sets per exercise', () => {
    const sessions = [session('old', '2026-01-01T00:00:00.000Z'), session('new', '2026-02-01T00:00:00.000Z')];
    const sets = [
      set('s1', 'old', 'ex_a', 1, 20, 8),
      set('s2', 'new', 'ex_a', 1, 22.5, 8),
      set('s3', 'new', 'ex_a', 2, 22.5, 6),
    ];
    const recent = getRecentSetsForExercise('ex_a', sessions, sets);
    expect(recent?.session.id).toBe('new');
    expect(recent?.sets.map((s) => s.id)).toEqual(['s2', 's3']);
  });

  it('skips in-progress and deleted sessions/sets', () => {
    const sessions = [
      session('wip', '2026-03-01T00:00:00.000Z', 'in_progress'),
      session('done', '2026-01-01T00:00:00.000Z'),
    ];
    const sets = [set('s1', 'wip', 'ex_a', 1, 100, 10)];
    expect(getRecentSetsForExercise('ex_a', sessions, sets)).toBeNull();
    expect(getBestSetForExercise('ex_a', sessions, sets)).toBeNull();
  });

  it('picks the heaviest set as best, breaking ties by reps', () => {
    const sessions = [session('s', '2026-01-01T00:00:00.000Z')];
    const sets = [
      set('a', 's', 'ex_a', 1, 20, 8),
      set('b', 's', 'ex_a', 2, 20, 10),
      set('c', 's', 'ex_a', 3, 17.5, 12),
    ];
    expect(getBestSetForExercise('ex_a', sessions, sets)?.id).toBe('b');
  });

  it('keeps unperformed exercises empty', () => {
    const history = getTemplateExerciseHistory(template(), [], []);
    expect(history.get('ex_a')).toEqual({ recent: [], recentSession: null, previous: [], best: null, bestByIndex: [] });
    expect(history.get('ex_b')?.recent).toEqual([]);
    expect(formatSetPair(null)).toBeNull();
    expect(formatSetPair({ weightKg: 0, reps: 0 })).toBeNull();
  });

  it('returns best set per index across sessions', () => {
    const sessions = [session('old', '2026-01-01T00:00:00.000Z'), session('new', '2026-02-01T00:00:00.000Z')];
    const sets = [
      set('s1', 'old', 'ex_a', 1, 20, 8),
      set('s2', 'new', 'ex_a', 1, 17.5, 10),
      set('s3', 'old', 'ex_a', 2, 15, 10),
      set('s4', 'new', 'ex_a', 2, 22.5, 6),
    ];
    const best = getBestSetsByIndex('ex_a', sessions, sets);
    expect(best.map((s) => s.id)).toEqual(['s1', 's4']);
  });

  it('returns the second-most-recent completed performance for comparison', () => {
    const sessions = [
      session('old', '2026-01-01T00:00:00.000Z'),
      session('middle', '2026-02-01T00:00:00.000Z'),
      session('new', '2026-03-01T00:00:00.000Z'),
    ];
    const sets = [
      set('old-set', 'old', 'ex_a', 1, 15, 8),
      set('middle-set', 'middle', 'ex_a', 1, 20, 8),
      set('new-set', 'new', 'ex_a', 1, 22.5, 8),
    ];

    expect(getPreviousSetsForExercise('ex_a', sessions, sets).map((row) => row.id))
      .toEqual(['middle-set']);
  });

  it('formats pairs like 8x20 in kg and lb', () => {
    expect(formatSetPair({ weightKg: 20, reps: 8 })).toBe('8 × 20');
    expect(formatSetPair({ weightKg: 20, reps: 8 }, 'lb')).toBe('8 × 44.1');
  });
});
