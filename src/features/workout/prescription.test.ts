import {
  buildPlannedSets,
  carryWeightToFollowingSets,
  countTemplateSets,
  estimateTemplateVolume,
  formatPrescription,
} from './prescription';
import type { LoggedSet, TemplateExercise, WorkoutTemplate } from '../../types';

const te = (over: Partial<TemplateExercise> = {}): TemplateExercise => ({
  id: 'te_1',
  templateId: 'tmpl_1',
  exerciseId: 'ex_bb_bench',
  plannedSets: 4,
  sortOrder: 0,
  ...over,
});

describe('formatPrescription', () => {
  it('formats sets only when nothing else is set', () => {
    expect(formatPrescription(te())).toBe('4 sets');
  });

  it('adds reps and weight when prescribed', () => {
    expect(formatPrescription(te({ plannedReps: 8, plannedWeightKg: 60 }))).toBe('4 sets × 8 @ 60 kg');
  });

  it('omits missing pieces without undefined leaking through', () => {
    expect(formatPrescription(te({ plannedWeightKg: 60 }))).toBe('4 sets @ 60 kg');
    expect(formatPrescription(te({ plannedReps: 10 }))).toBe('4 sets × 10');
  });

  it('falls back to 3 sets when unset', () => {
    expect(formatPrescription(te({ plannedSets: 0 } as Partial<TemplateExercise>))).toBe('3 sets');
  });
});

describe('countTemplateSets', () => {
  it('sums planned sets, ignoring blanks', () => {
    expect(countTemplateSets([
      te({ plannedSets: 3 }),
      te({ plannedSets: 4 }),
    ])).toBe(7);
  });

  it('returns 0 for empty or missing input', () => {
    expect(countTemplateSets([])).toBe(0);
    expect(countTemplateSets(null)).toBe(0);
    expect(countTemplateSets(undefined)).toBe(0);
  });
});

describe('estimateTemplateVolume', () => {
  it('sums sets × reps × weight across exercises', () => {
    expect(estimateTemplateVolume([
      te({ plannedSets: 3, plannedReps: 8, plannedWeightKg: 60 }),
      te({ plannedSets: 4, plannedReps: 10, plannedWeightKg: 40 }),
    ])).toBe(3 * 8 * 60 + 4 * 10 * 40);
  });

  it('treats unprescribed pieces as zero', () => {
    expect(estimateTemplateVolume([
      te({ plannedSets: 3 }),
      te({ plannedSets: 3, plannedReps: 8, plannedWeightKg: 0 }),
    ])).toBe(0);
  });

  it('returns 0 for empty or missing input', () => {
    expect(estimateTemplateVolume([])).toBe(0);
    expect(estimateTemplateVolume(null)).toBe(0);
  });
});

describe('buildPlannedSets', () => {
  const now = '2026-09-28T10:00:00.000Z';
  let n = 0;
  const makeId = () => `test_${n++}`;
  const tmpl = (exercises: TemplateExercise[]): WorkoutTemplate => ({
    id: 'tmpl_1',
    userId: 'u1',
    name: 'Push',
    sortOrder: 0,
    exercises,
    createdAt: now,
    updatedAt: now,
  });

  it('expands each template exercise into its planned sets, pre-filled', () => {
    const sets = buildPlannedSets(
      tmpl([
        { id: 'te_1', templateId: 'tmpl_1', exerciseId: 'ex_a', plannedSets: 2, plannedReps: 8, plannedWeightKg: 60, sortOrder: 0 },
        { id: 'te_2', templateId: 'tmpl_1', exerciseId: 'ex_b', plannedSets: 1, sortOrder: 1 },
      ]),
      'u1',
      's1',
      now,
      makeId
    );
    expect(sets).toHaveLength(3);
    expect(sets[0]).toMatchObject({ sessionId: 's1', exerciseId: 'ex_a', setIndex: 1, weightKg: 60, reps: 8, type: 'working', completed: false });
    expect(sets[1]).toMatchObject({ exerciseId: 'ex_a', setIndex: 2, weightKg: 60, reps: 8 });
    // Unprescribed reps/weight stay 0 (rendered as empty fields).
    expect(sets[2]).toMatchObject({ exerciseId: 'ex_b', setIndex: 1, weightKg: 0, reps: 0 });
    expect(new Set(sets.map((s) => s.id)).size).toBe(3);
  });

  it('returns empty for a template with no exercises', () => {
    expect(buildPlannedSets(tmpl([]), 'u1', 's1', now, makeId)).toEqual([]);
  });

  it('expands performed exercises with last count and previous values', () => {
    const old = (id: string, setIndex: number, weightKg: number, reps: number): LoggedSet => ({
      id, userId: 'u1', sessionId: 's0', exerciseId: 'ex_a', setIndex,
      weightKg, reps, type: 'working', completed: true,
      performedAt: now, createdAt: now, updatedAt: now,
    });
    const history = new Map<string, LoggedSet[]>([
      ['ex_a', [old('old_1', 1, 70, 6), old('old_2', 2, 70, 5)]],
    ]);
    const sets = buildPlannedSets(
      tmpl([
        { id: 'te_1', templateId: 'tmpl_1', exerciseId: 'ex_a', plannedSets: 4, plannedReps: 8, plannedWeightKg: 60, sortOrder: 0 },
      ]),
      'u1',
      's1',
      now,
      makeId,
      history
    );
    // Last performance wins over prescription: 2 sets, not 4.
    expect(sets).toHaveLength(2);
    expect(sets[0]).toMatchObject({ exerciseId: 'ex_a', setIndex: 1, weightKg: 70, reps: 6, completed: false });
    expect(sets[1]).toMatchObject({ exerciseId: 'ex_a', setIndex: 2, weightKg: 70, reps: 5, completed: false });
    expect(sets[0].id).not.toBe('old_1');
  });

  it('falls back to prescription for exercises without history', () => {
    const old = (id: string): LoggedSet => ({
      id, userId: 'u1', sessionId: 's0', exerciseId: 'ex_a', setIndex: 1,
      weightKg: 70, reps: 6, type: 'working', completed: true,
      performedAt: now, createdAt: now, updatedAt: now,
    });
    const history = new Map<string, LoggedSet[]>([['ex_a', [old('old_1')]]]);
    const sets = buildPlannedSets(
      tmpl([
        { id: 'te_1', templateId: 'tmpl_1', exerciseId: 'ex_a', plannedSets: 4, plannedReps: 8, plannedWeightKg: 60, sortOrder: 0 },
        { id: 'te_2', templateId: 'tmpl_1', exerciseId: 'ex_b', plannedSets: 2, plannedReps: 10, plannedWeightKg: 40, sortOrder: 1 },
      ]),
      'u1',
      's1',
      now,
      makeId,
      history
    );
    expect(sets.filter((s) => s.exerciseId === 'ex_a')).toHaveLength(1);
    const fresh = sets.filter((s) => s.exerciseId === 'ex_b');
    expect(fresh).toHaveLength(2);
    expect(fresh[0]).toMatchObject({ weightKg: 40, reps: 10 });
  });
});

describe('carryWeightToFollowingSets', () => {
  const makeSet = (
    id: string,
    exerciseId: string,
    setIndex: number,
    weightKg: number,
    completed = false
  ): LoggedSet => ({
    id,
    userId: 'u1',
    sessionId: 's1',
    exerciseId,
    setIndex,
    weightKg,
    reps: 8,
    type: 'working',
    completed,
    performedAt: '2026-10-25T10:00:00.000Z',
    createdAt: '2026-10-25T10:00:00.000Z',
    updatedAt: '2026-10-25T10:00:00.000Z',
  });

  it('fills following empty sets for the same exercise', () => {
    const sets = [
      makeSet('set-3', 'ex-a', 3, 0),
      makeSet('other-set', 'ex-b', 2, 0),
      makeSet('set-1', 'ex-a', 1, 0),
      makeSet('set-2', 'ex-a', 2, 0),
    ];

    expect(carryWeightToFollowingSets(sets, 'set-1', 50, 'updated')).toEqual([
      { ...sets[3], weightKg: 50, updatedAt: 'updated' },
      { ...sets[0], weightKg: 50, updatedAt: 'updated' },
    ]);
  });

  it('does not overwrite a set with an entered weight or a completed set', () => {
    const sets = [
      makeSet('set-1', 'ex-a', 1, 0),
      makeSet('set-2', 'ex-a', 2, 35),
      makeSet('set-3', 'ex-a', 3, 0),
    ];
    expect(carryWeightToFollowingSets(sets, 'set-1', 50, 'updated')).toEqual([]);

    const completed = [sets[0], makeSet('set-2', 'ex-a', 2, 0, true), sets[2]];
    expect(carryWeightToFollowingSets(completed, 'set-1', 50, 'updated')).toEqual([]);
  });

  it('updates auto-filled following sets as the source weight is still being typed', () => {
    const initial = [
      makeSet('set-1', 'ex-a', 1, 0),
      makeSet('set-2', 'ex-a', 2, 0),
      makeSet('set-3', 'ex-a', 3, 0),
    ];
    const firstDigit = carryWeightToFollowingSets(initial, 'set-1', 6, 'first');
    const afterFirstDigit = initial.map((set) =>
      set.id === 'set-1'
        ? { ...set, weightKg: 6 }
        : firstDigit.find((carried) => carried.id === set.id) ?? set
    );
    const autoFilled = new Set(firstDigit.map((set) => set.id));

    expect(carryWeightToFollowingSets(afterFirstDigit, 'set-1', 60, 'second', autoFilled))
      .toEqual([
        { ...afterFirstDigit[1], weightKg: 60, updatedAt: 'second' },
        { ...afterFirstDigit[2], weightKg: 60, updatedAt: 'second' },
      ]);
  });
});
