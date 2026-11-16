export interface OrbGeometry {
  r0: number;
  r1: number;
  orbY0: number;
  orbY1: number;
  dragDistance: number;
}

export function clamp(val: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, val));
}

export function computeOrbGeometry(width: number, height: number): OrbGeometry {
  'worklet';
  const safeW = Math.max(320, width);
  const safeH = Math.max(480, height);
  const r0 = clamp(safeW * 0.62, 210, 275);
  const r1 = clamp(safeW * 0.115, 44, 54);
  const orbY0 = safeH + r0 * 0.24;
  const orbY1 = safeH * 0.36;
  const dragDistance = clamp(safeH * 0.42, 220, 380);

  return { r0, r1, orbY0, orbY1, dragDistance };
}

/**
 * Decides whether a vertical swipe release completes onboarding (1) or springs back (0).
 */
export function resolveSwipeDecision(
  progress: number,
  velocityProgressPerSec: number,
): 0 | 1 {
  'worklet';
  if (velocityProgressPerSec > 0.65 && progress > 0.08) {
    return 1;
  }
  if (velocityProgressPerSec < -0.75 && progress < 0.85) {
    return 0;
  }
  return progress >= 0.34 ? 1 : 0;
}
