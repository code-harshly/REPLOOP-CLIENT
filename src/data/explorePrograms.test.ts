import {
  WORKOUT_PROGRAMS,
  DIET_PROGRAMS,
  programTemplates,
  workoutProgramTotals,
  programMeals,
  dietProgramTotals,
} from './explorePrograms';
import { mealTotals } from './exploreMeals';

describe('explorePrograms', () => {
  it('bundles 3–4 known workout templates each', () => {
    expect(WORKOUT_PROGRAMS.length).toBeGreaterThan(0);
    for (const p of WORKOUT_PROGRAMS) {
      expect(p.templateIds.length).toBeGreaterThanOrEqual(3);
      expect(p.templateIds.length).toBeLessThanOrEqual(4);
      expect(p.premium).toBe(true);
      expect(new Set(p.templateIds).size).toBe(p.templateIds.length);
      expect(programTemplates(p)).toHaveLength(p.templateIds.length);
    }
  });

  it('gives every diet program exactly one meal per slot', () => {
    expect(DIET_PROGRAMS.length).toBeGreaterThan(0);
    for (const p of DIET_PROGRAMS) {
      expect(p.premium).toBe(true);
      const slots = p.meals.map((m) => m.slot).sort();
      expect(slots).toEqual(['Breakfast', 'Dinner', 'Lunch']);
      expect(programMeals(p)).toHaveLength(3);
    }
  });

  it('aggregates workout totals from members', () => {
    for (const p of WORKOUT_PROGRAMS) {
      const totals = workoutProgramTotals(p);
      const members = programTemplates(p);
      expect(totals.templates).toBe(members.length);
      expect(totals.exercises).toBeGreaterThan(0);
      expect(totals.sets).toBeGreaterThan(0);
    }
  });

  it('sums day totals from member meals', () => {
    for (const p of DIET_PROGRAMS) {
      const totals = dietProgramTotals(p);
      const members = programMeals(p);
      expect(totals.meals).toBe(3);
      const expected = members.reduce((s, { meal }) => s + mealTotals(meal).totalKcal, 0);
      expect(totals.totalKcal).toBe(Math.round(expected));
      expect(totals.totalProteinG).toBeGreaterThan(0);
    }
  });
});
