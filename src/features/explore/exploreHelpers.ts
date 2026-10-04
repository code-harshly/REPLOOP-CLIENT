import { EXERCISE_LIBRARY } from '../../data/exercises';
import type { ExplorePack, ExploreTemplate } from '../../data/exploreTemplates';
import { mealTotals, type ExploreMeal, type MealPack } from '../../data/exploreMeals';

export const WORKOUT_PACK_COLORS: Record<ExplorePack, string> = {
  home: '#22C55E',
  dumbbell: '#0EA5E9',
  gym: '#A855F7',
  premium: '',
};

export const MEAL_PACK_COLORS: Record<MealPack, string> = {
  fatloss: '#22C55E',
  bulking: '#F59E0B',
  highprotein: '#0EA5E9',
  highcarbs: '#A855F7',
  premium: '',
};

export function packColor(pack: string, tokens: { accent: string; premium?: string }): string {
  if (pack === 'all') return tokens.accent;
  if (pack === 'premium') return tokens.premium ?? tokens.accent;
  return WORKOUT_PACK_COLORS[pack as ExplorePack] ?? MEAL_PACK_COLORS[pack as MealPack] ?? tokens.accent;
}

export function packOnColor(pack: string, tokens: { onAccent: string }): string {
  if (pack === 'premium') return '#000000';
  if (pack === 'all') return tokens.onAccent;
  return '#FFFFFF';
}

export function musclesOf(t: ExploreTemplate): string[] {
  const seen: string[] = [];
  for (const it of t.exercises) {
    const m = EXERCISE_LIBRARY.find((e) => e.id === it.exerciseId)?.primaryMuscle;
    if (m && !seen.includes(m)) seen.push(m);
    if (seen.length >= 3) break;
  }
  return seen;
}

export function totalSets(t: ExploreTemplate): number {
  return t.exercises.reduce((sum, it) => sum + (it.plannedSets || 0), 0);
}

export type WorkoutSortId = 'recommended' | 'sets_desc' | 'exercises_desc' | 'name_asc';
export type MealSortId = 'recommended' | 'kcal_desc' | 'kcal_asc' | 'protein_desc';

export const WORKOUT_SORTS: { id: WorkoutSortId; label: string }[] = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'sets_desc', label: 'Most sets' },
  { id: 'exercises_desc', label: 'Most exercises' },
  { id: 'name_asc', label: 'A–Z' },
];

export const MEAL_SORTS: { id: MealSortId; label: string }[] = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'protein_desc', label: 'Most protein' },
  { id: 'kcal_desc', label: 'Most kcal' },
  { id: 'kcal_asc', label: 'Least kcal' },
];

export function filterWorkouts(
  all: ExploreTemplate[],
  pack: ExplorePack | 'all',
  query: string,
): ExploreTemplate[] {
  const q = query.trim().toLowerCase();
  return all.filter((t) => {
    if (pack !== 'all' && t.pack !== pack) return false;
    if (!q) return true;
    const muscles = musclesOf(t).join(' ').toLowerCase();
    return (
      t.name.toLowerCase().includes(q) ||
      (t.notes ?? '').toLowerCase().includes(q) ||
      (t.goal ?? '').toLowerCase().includes(q) ||
      (t.level ?? '').toLowerCase().includes(q) ||
      muscles.includes(q)
    );
  });
}

export function sortWorkouts(list: ExploreTemplate[], sort: WorkoutSortId): ExploreTemplate[] {
  const arr = [...list];
  switch (sort) {
    case 'sets_desc':
      return arr.sort((a, b) => totalSets(b) - totalSets(a));
    case 'exercises_desc':
      return arr.sort((a, b) => b.exercises.length - a.exercises.length);
    case 'name_asc':
      return arr.sort((a, b) => a.name.localeCompare(b.name));
    default:
      return arr;
  }
}

export function filterMeals(
  all: ExploreMeal[],
  pack: MealPack | 'all',
  query: string,
): ExploreMeal[] {
  const q = query.trim().toLowerCase();
  return all.filter((m) => {
    if (pack !== 'all' && m.pack !== pack) return false;
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.notes.toLowerCase().includes(q) ||
      (m.tag ?? '').toLowerCase().includes(q) ||
      m.items.some((it) => it.foodName.toLowerCase().includes(q))
    );
  });
}

export function sortMeals(list: ExploreMeal[], sort: MealSortId): ExploreMeal[] {
  const arr = [...list];
  switch (sort) {
    case 'protein_desc':
      return arr.sort((a, b) => mealTotals(b).totalProteinG - mealTotals(a).totalProteinG);
    case 'kcal_desc':
      return arr.sort((a, b) => mealTotals(b).totalKcal - mealTotals(a).totalKcal);
    case 'kcal_asc':
      return arr.sort((a, b) => mealTotals(a).totalKcal - mealTotals(b).totalKcal);
    default:
      return arr;
  }
}

export function workoutMetaLine(t: ExploreTemplate): string {
  const parts: string[] = [
    `${t.exercises.length} ex`,
    `${totalSets(t)} sets`,
  ];
  if (t.minutes) parts.push(`~${t.minutes} min`);
  if (t.level) parts.push(t.level);
  return parts.join(' • ');
}

export function mealMetaLine(m: ExploreMeal): string {
  const totals = mealTotals(m);
  const parts = [`${totals.totalKcal} kcal`, `P ${totals.totalProteinG}g`];
  if (m.minutes) parts.push(`${m.minutes} min`);
  if (m.tag) parts.push(m.tag);
  return parts.join(' • ');
}
