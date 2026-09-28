/** Full recovery period: ring hits 100% this many ms after workout end. */
export const RECOVERY_FULL_MS = 24 * 3600 * 1000;

/**
 * Muscle-recovery progress from a completed workout's end timestamp.
 * Returns 0..1 (1 at 24h+), or null when there is nothing to recover from.
 * Future timestamps (clock skew) clamp to 0 — never negative, never >1.
 */
export function recoveryProgress(
  endedAtIso: string | null | undefined,
  nowMs: number = Date.now()
): number | null {
  if (!endedAtIso) return null;
  const end = new Date(endedAtIso).getTime();
  if (isNaN(end)) return null;
  const elapsed = nowMs - end;
  if (elapsed <= 0) return 0;
  return Math.min(elapsed / RECOVERY_FULL_MS, 1);
}

/** Display floor: the ring scale runs 10→100, never 0 after a workout. */
export const RECOVERY_BASE = 0.1;

/** Map raw time progress (0..1) onto the 10→100 display scale. */
export function recoveryDisplay(timeProgress: number | null): number | null {
  if (timeProgress == null) return null;
  return RECOVERY_BASE + timeProgress * (1 - RECOVERY_BASE);
}

/** Zone color for a display-scale progress value. */
export function recoveryColor(displayProgress: number): string {
  if (displayProgress >= 1) return '#22C55E'; // complete green
  if (displayProgress >= 0.75) return '#84CC16'; // lime
  if (displayProgress >= 0.5) return '#EAB308'; // yellow
  if (displayProgress >= 0.25) return '#F97316'; // orange
  return '#EF4444'; // red
}
