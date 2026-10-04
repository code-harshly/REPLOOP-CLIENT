/**
 * Explore-page diet blueprints. Macros are real per-100g rows (sourced from
 * USDA_CACHED_FOODS values); totals are always computed from items, so demo
 * numbers can never drift out of sync.
 */

export type MealPack = 'fatloss' | 'bulking' | 'highprotein' | 'highcarbs' | 'premium';

export interface MealPackMeta {
  id: MealPack | 'all';
  label: string;
  locked?: boolean;
}

export const MEAL_PACKS: MealPackMeta[] = [
  { id: 'all', label: 'All' },
  { id: 'fatloss', label: 'Fat Loss' },
  { id: 'bulking', label: 'Bulking' },
  { id: 'highprotein', label: 'High Protein' },
  { id: 'highcarbs', label: 'High Carbs' },
  { id: 'premium', label: 'Premium', locked: true },
];

export interface ExploreMealItem {
  foodName: string;
  grams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

export interface ExploreMeal {
  id: string;
  pack: MealPack;
  premium: boolean;
  name: string;
  /** Catchy one-liner shown on the card. */
  notes: string;
  items: ExploreMealItem[];
  /** Short goal tag shown as a chip (Cut / Mass / Protein / Fuel / Pro). */
  tag?: string;
  /** Estimated prep time in minutes. */
  minutes?: number;
}

const item = (
  foodName: string,
  grams: number,
  kcalPer100g: number,
  proteinPer100g: number,
  carbsPer100g: number,
  fatPer100g: number
): ExploreMealItem => ({ foodName, grams, kcalPer100g, proteinPer100g, carbsPer100g, fatPer100g });

export interface MealTotals {
  totalGrams: number;
  totalKcal: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
}

/** Same rounding as the meal builder's totals. */
export function mealTotals(meal: Pick<ExploreMeal, 'items'>): MealTotals {
  let grams = 0;
  let kcal = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  for (const it of meal.items) {
    grams += it.grams;
    const f = it.grams / 100;
    kcal += it.kcalPer100g * f;
    protein += it.proteinPer100g * f;
    carbs += it.carbsPer100g * f;
    fat += it.fatPer100g * f;
  }
  return {
    totalGrams: Math.round(grams),
    totalKcal: Math.round(kcal),
    totalProteinG: Math.round(protein * 10) / 10,
    totalCarbsG: Math.round(carbs * 10) / 10,
    totalFatG: Math.round(fat * 10) / 10,
  };
}

export const EXPLORE_MEALS: ExploreMeal[] = [
  // ── FAT LOSS ────────────────────────────────────────────────────────
  {
    id: 'explore_meal_40g_under_500',
    pack: 'fatloss',
    premium: false,
    name: '40g Protein Under 500 kcal',
    tag: 'Cut',
    minutes: 15,
    notes: '40g+ protein that cuts hunger, not muscle.',
    items: [
      item('Chicken Breast, cooked, grilled', 130, 165, 31.0, 0, 3.6),
      item('Broccoli, raw florets', 150, 34, 2.8, 6.6, 0.4),
      item('Spinach, baby, raw', 50, 23, 2.9, 3.6, 0.4),
    ],
  },
  {
    id: 'explore_meal_veggie_omelette',
    pack: 'fatloss',
    premium: false,
    name: '300-Calorie Veggie Omelette',
    tag: 'Cut',
    minutes: 10,
    notes: 'Diner-style breakfast, cut-friendly macros.',
    items: [
      item('Omelette, 2-egg with oil', 120, 180, 12.0, 2.0, 14.0),
      item('Egg Whites, liquid or raw', 100, 52, 10.9, 0.7, 0.2),
      item('Spinach, baby, raw', 50, 23, 2.9, 3.6, 0.4),
    ],
  },
  // ── BULKING ─────────────────────────────────────────────────────────
  {
    id: 'explore_meal_mass_bowl',
    pack: 'bulking',
    premium: false,
    name: '900 kcal Mass Bowl',
    tag: 'Mass',
    minutes: 20,
    notes: '900+ kcal that goes down easy on rest days.',
    items: [
      item('White Rice, cooked', 300, 130, 2.7, 28.2, 0.3),
      item('Chicken Thigh, cooked, grilled', 200, 170, 26.5, 0, 6.5),
      item('Peanuts, roasted', 30, 585, 26.0, 17.0, 49.0),
    ],
  },
  {
    id: 'explore_meal_mass_shake',
    pack: 'bulking',
    premium: false,
    name: 'Peanut Butter Mass Shake',
    tag: 'Mass',
    minutes: 5,
    notes: 'Liquid calories that never fill you up.',
    items: [
      item('Milk, whole (3.25% milkfat)', 300, 61, 3.2, 4.8, 3.3),
      item('Peanut Butter, smooth, natural', 32, 588, 25.1, 20.0, 50.4),
      item('Banana, fresh, raw', 120, 89, 1.1, 22.8, 0.3),
      item('Honey', 21, 304, 0.3, 82.0, 0),
    ],
  },
  // ── HIGH PROTEIN ────────────────────────────────────────────────────
  {
    id: 'explore_meal_chicken_plate',
    pack: 'highprotein',
    premium: false,
    name: '60g Protein Chicken Plate',
    tag: 'Protein',
    minutes: 20,
    notes: '60g protein · the meal-prep classic.',
    items: [
      item('Chicken Breast, cooked, grilled', 150, 165, 31.0, 0, 3.6),
      item('Whole Egg, boiled', 100, 155, 13.0, 1.1, 11.0),
      item('Broccoli, raw florets', 100, 34, 2.8, 6.6, 0.4),
    ],
  },
  {
    id: 'explore_meal_veg_thali',
    pack: 'highprotein',
    premium: false,
    name: '50g Veg Protein Thali',
    tag: 'Protein',
    minutes: 25,
    notes: '50g veg protein — no chicken needed.',
    items: [
      item('Paneer, whole milk', 100, 265, 18.0, 3.6, 20.0),
      item('Greek Yogurt, plain, nonfat (0%)', 200, 59, 10.2, 3.6, 0.4),
      item('Moong Dal, plain cooked, no tadka', 150, 100, 7.5, 16.0, 0.8),
    ],
  },
  // ── HIGH CARBS ──────────────────────────────────────────────────────
  {
    id: 'explore_meal_preworkout',
    pack: 'highcarbs',
    premium: false,
    name: 'Best Pre-Workout Meal',
    tag: 'Fuel',
    minutes: 10,
    notes: 'Eat 90–120 min before training · fast + slow carbs.',
    items: [
      item('Rolled Oats / Oatmeal, dry', 60, 389, 16.9, 66.3, 6.9),
      item('Banana, fresh, raw', 120, 89, 1.1, 22.8, 0.3),
      item('Honey', 21, 304, 0.3, 82.0, 0),
    ],
  },
  {
    id: 'explore_meal_postworkout',
    pack: 'highcarbs',
    premium: false,
    name: 'High-Protein Post-Workout Meal',
    tag: 'Fuel',
    minutes: 5,
    notes: '42g protein to close the anabolic window.',
    items: [
      item('Whey Protein Powder, unflavored isolate', 30, 375, 90.0, 2.0, 1.0),
      item('Milk, nonfat / skim', 250, 34, 3.4, 5.0, 0.1),
      item('Rolled Oats / Oatmeal, dry', 40, 389, 16.9, 66.3, 6.9),
    ],
  },
  // ── PREMIUM (locked) ────────────────────────────────────────────────
  {
    id: 'explore_meal_shredder_bowl',
    pack: 'premium',
    premium: true,
    name: 'Shredder Pro Cut Bowl',
    tag: 'Pro Cut',
    minutes: 20,
    notes: 'Contest-prep staple · high volume, low cal.',
    items: [
      item('Tandoori Chicken', 150, 150, 25.0, 2.0, 5.0),
      item('Jeera Rice (with oil)', 150, 148, 3.0, 28.0, 2.5),
      item('Broccoli, raw florets', 100, 34, 2.8, 6.6, 0.4),
    ],
  },
  {
    id: 'explore_meal_midnight_gainer',
    pack: 'premium',
    premium: true,
    name: 'Midnight Mass Gainer',
    tag: 'Pro Mass',
    minutes: 8,
    notes: 'Drink before bed, wake up heavier.',
    items: [
      item('Milk, whole (3.25% milkfat)', 250, 61, 3.2, 4.8, 3.3),
      item('Peanut Butter, smooth, natural', 32, 588, 25.1, 20.0, 50.4),
      item('Rolled Oats / Oatmeal, dry', 50, 389, 16.9, 66.3, 6.9),
      item('Banana, fresh, raw', 120, 89, 1.1, 22.8, 0.3),
    ],
  },
];
