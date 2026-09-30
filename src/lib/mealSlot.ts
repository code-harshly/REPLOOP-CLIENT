import type { MealSlot } from '../types';

/**
 * Default meal slot from the hour of day (0-23, device local time).
 *
 * Boundaries are start-inclusive:
 * - 04:00–11:59 → breakfast
 * - 12:00–17:59 → lunch
 * - 18:00–03:59 → dinner (spans midnight)
 *
 * `snack` is never an auto-default — it is only set by an explicit tap.
 */
export function defaultMealSlotForHour(hour: number): MealSlot {
  if (hour >= 4 && hour < 12) return 'breakfast';
  if (hour >= 12 && hour < 18) return 'lunch';
  return 'dinner';
}

/** Default meal slot for "now" (device local time). */
export function defaultMealSlot(now: Date = new Date()): MealSlot {
  return defaultMealSlotForHour(now.getHours());
}
