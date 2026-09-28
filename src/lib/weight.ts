import { shiftDateKey, toLocalDateKey } from './dates';

export interface WeightPoint {
  date: string; // YYYY-MM-DD
  weightKg: number;
}

/**
 * Expand sparse daily points into a continuous series from the first point
 * through `throughDate` (default today), carrying the last known weight
 * forward. Days the user skips render flat instead of vanishing, and nothing
 * is ever invented before the first logged point.
 */
export function fillWeightSeries(
  points: WeightPoint[],
  throughDate?: string
): { date: string; value: number }[] {
  const sorted = [...points]
    .filter((p) => p && p.date && p.weightKg > 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (sorted.length === 0) return [];

  const end = throughDate || toLocalDateKey();
  const byDate = new Map<string, number>();
  for (const p of sorted) byDate.set(p.date, p.weightKg);

  const out: { date: string; value: number }[] = [];
  let cursor = sorted[0].date;
  let last = sorted[0].weightKg;
  // Guard against inverted ranges (throughDate before first point).
  let guard = 0;
  while (cursor <= end && guard < 3660) {
    if (byDate.has(cursor)) last = byDate.get(cursor)!;
    out.push({ date: cursor, value: last });
    cursor = shiftDateKey(cursor, 1);
    guard++;
  }
  return out;
}
