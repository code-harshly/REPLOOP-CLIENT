import { EXPLORE_MEALS, MEAL_PACKS, mealTotals } from './exploreMeals';

const packIds = new Set(MEAL_PACKS.map((p) => p.id));

describe('exploreMeals', () => {
  it('references only known packs', () => {
    for (const m of EXPLORE_MEALS) {
      expect(packIds.has(m.pack)).toBe(true);
    }
  });

  it('keeps premium flag in step with the premium pack', () => {
    for (const m of EXPLORE_MEALS) {
      expect(m.premium).toBe(m.pack === 'premium');
    }
  });

  it('uses unique meal ids', () => {
    const ids = EXPLORE_MEALS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every meal a catchy note and at least 2 ingredients', () => {
    for (const m of EXPLORE_MEALS) {
      expect(m.notes.trim().length).toBeGreaterThan(0);
      expect(m.items.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('computes sane totals from items', () => {
    for (const m of EXPLORE_MEALS) {
      const t = mealTotals(m);
      expect(t.totalKcal).toBeGreaterThan(0);
      expect(t.totalProteinG).toBeGreaterThan(0);
      expect(t.totalGrams).toBeGreaterThan(0);
    }
  });

  it('ships tag and prep-time metadata for cards', () => {
    for (const m of EXPLORE_MEALS) {
      expect(m.tag?.trim().length).toBeGreaterThan(0);
      expect(m.minutes).toBeGreaterThan(0);
    }
  });

  it('hits the promised demo numbers', () => {
    const byId = Object.fromEntries(EXPLORE_MEALS.map((m) => [m.id, mealTotals(m)]));
    // 40g protein under 500 kcal.
    expect(byId.explore_meal_40g_under_500.totalProteinG).toBeGreaterThanOrEqual(40);
    expect(byId.explore_meal_40g_under_500.totalKcal).toBeLessThan(500);
    // 60g protein chicken plate.
    expect(byId.explore_meal_chicken_plate.totalProteinG).toBeGreaterThanOrEqual(55);
    // Mass bowl clears 800 kcal.
    expect(byId.explore_meal_mass_bowl.totalKcal).toBeGreaterThan(800);
    // Post-workout clears 40g protein.
    expect(byId.explore_meal_postworkout.totalProteinG).toBeGreaterThanOrEqual(40);
  });
});
