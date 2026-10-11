/**
 * Explore Programs: premium bundles of existing blueprints.
 *
 * Programs reference explore templates/meals by id — no duplicated content.
 * Unlocking is all-or-nothing (premium), and adding copies each member
 * through the normal builders so source-stamping and duplicate detection
 * keep working per member. Validated by explorePrograms.test.ts.
 */

import {
  EXPLORE_TEMPLATES,
  type ExploreTemplate,
} from './exploreTemplates';
import {
  EXPLORE_MEALS,
  mealTotals,
  type ExploreMeal,
  type MealTotals,
} from './exploreMeals';

export interface ExploreWorkoutProgram {
  id: string;
  name: string;
  notes?: string;
  goal?: string;
  /** 3–4 explore template ids. */
  templateIds: string[];
  premium: true;
}

export type DietSlot = 'Breakfast' | 'Lunch' | 'Dinner';

export interface ExploreDietProgramMeal {
  mealId: string;
  slot: DietSlot;
}

export interface ExploreDietProgram {
  id: string;
  name: string;
  notes?: string;
  tag?: string;
  /** Exactly one meal per slot: breakfast, lunch, dinner. */
  meals: ExploreDietProgramMeal[];
  premium: true;
}

export const WORKOUT_PROGRAMS: ExploreWorkoutProgram[] = [
  {
    id: 'program_golden_era_split',
    name: 'Golden Era Arnold Split',
    notes: 'Three-day classic split — chest & back, shoulders & arms, legs. Train hard, eat big, sleep bigger.',
    goal: 'Hypertrophy',
    templateIds: [
      'explore_premium_golden_chest_back',
      'explore_premium_golden_shoulders_arms',
      'explore_premium_golden_legs',
    ],
    premium: true,
  },
  {
    id: 'program_gym_strength_foundations',
    name: 'Gym Strength Foundations',
    notes: 'Upper power, arm day, and leg strength — one week of structured gym training in a single bundle.',
    goal: 'Strength',
    templateIds: [
      'explore_gym_upper_power',
      'explore_gym_arm_day',
      'explore_gym_legs_strength',
    ],
    premium: true,
  },
];

export const DIET_PROGRAMS: ExploreDietProgram[] = [
  {
    id: 'program_pro_cut_full_day',
    name: 'Pro Cut Full Day',
    notes: 'High-protein, calorie-controlled full day of eating for a clean cut.',
    tag: 'Cut',
    meals: [
      { mealId: 'explore_meal_veggie_omelette', slot: 'Breakfast' },
      { mealId: 'explore_meal_40g_under_500', slot: 'Lunch' },
      { mealId: 'explore_meal_shredder_bowl', slot: 'Dinner' },
    ],
    premium: true,
  },
  {
    id: 'program_mass_builder_full_day',
    name: 'Mass Builder Full Day',
    notes: 'Calorie-dense full day of eating to fuel serious size.',
    tag: 'Mass',
    meals: [
      { mealId: 'explore_meal_mass_shake', slot: 'Breakfast' },
      { mealId: 'explore_meal_mass_bowl', slot: 'Lunch' },
      { mealId: 'explore_meal_chicken_plate', slot: 'Dinner' },
    ],
    premium: true,
  },
];

/** Member templates in bundle order; unknown ids are dropped. */
export function programTemplates(program: ExploreWorkoutProgram): ExploreTemplate[] {
  return program.templateIds.flatMap((id) => {
    const found = EXPLORE_TEMPLATES.find((t) => t.id === id);
    return found ? [found] : [];
  });
}

export interface WorkoutProgramTotals {
  templates: number;
  exercises: number;
  sets: number;
  minutes: number;
}

export function workoutProgramTotals(program: ExploreWorkoutProgram): WorkoutProgramTotals {
  const members = programTemplates(program);
  return {
    templates: members.length,
    exercises: members.reduce((s, t) => s + t.exercises.length, 0),
    sets: members.reduce(
      (s, t) => s + t.exercises.reduce((a, e) => a + (e.plannedSets || 0), 0),
      0
    ),
    minutes: members.reduce((s, t) => s + (t.minutes ?? 0), 0),
  };
}

/** Member meals in slot order (breakfast, lunch, dinner); unknown ids dropped. */
export function programMeals(program: ExploreDietProgram): { slot: DietSlot; meal: ExploreMeal }[] {
  return program.meals.flatMap(({ mealId, slot }) => {
    const found = EXPLORE_MEALS.find((m) => m.id === mealId);
    return found ? [{ slot, meal: found }] : [];
  });
}

export interface DietProgramTotals extends MealTotals {
  meals: number;
}

/** Day totals = sum of member meal totals (same rounding as mealTotals). */
export function dietProgramTotals(program: ExploreDietProgram): DietProgramTotals {
  const members = programMeals(program);
  const sum: DietProgramTotals = {
    meals: members.length,
    totalGrams: 0,
    totalKcal: 0,
    totalProteinG: 0,
    totalCarbsG: 0,
    totalFatG: 0,
  };
  for (const { meal } of members) {
    const t = mealTotals(meal);
    sum.totalGrams += t.totalGrams;
    sum.totalKcal += t.totalKcal;
    sum.totalProteinG += t.totalProteinG;
    sum.totalCarbsG += t.totalCarbsG;
    sum.totalFatG += t.totalFatG;
  }
  sum.totalGrams = Math.round(sum.totalGrams);
  sum.totalKcal = Math.round(sum.totalKcal);
  sum.totalProteinG = Math.round(sum.totalProteinG * 10) / 10;
  sum.totalCarbsG = Math.round(sum.totalCarbsG * 10) / 10;
  sum.totalFatG = Math.round(sum.totalFatG * 10) / 10;
  return sum;
}
