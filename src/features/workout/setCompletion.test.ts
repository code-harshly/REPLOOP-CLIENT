import { isSetReadyToComplete } from './setCompletion';

describe('isSetReadyToComplete', () => {
  it.each([
    [{ weightKg: 0, reps: 8 }],
    [{ weightKg: 60, reps: 0 }],
    [{ weightKg: -1, reps: 8 }],
    [{ weightKg: 60, reps: -1 }],
  ])('rejects an incomplete set: %o', (set) => {
    expect(isSetReadyToComplete(set)).toBe(false);
  });

  it('accepts a set with a positive weight and rep count', () => {
    expect(isSetReadyToComplete({ weightKg: 60, reps: 8 })).toBe(true);
  });
});
