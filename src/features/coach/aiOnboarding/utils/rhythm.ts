export type OnboardingStepId = 'sets' | 'rhythm' | 'overload' | 'unlock';

export type GlowTheme = 'warm' | 'emerald' | 'emerald-deep' | 'crimson';

export interface OnboardingStepMeta {
  id: OnboardingStepId;
  index: number;
  glow: GlowTheme;
  buttonLabel: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStepMeta[] = [
  { id: 'sets', index: 0, glow: 'warm', buttonLabel: 'Next' },
  { id: 'rhythm', index: 1, glow: 'emerald', buttonLabel: 'Next' },
  { id: 'overload', index: 2, glow: 'emerald-deep', buttonLabel: 'Next' },
  { id: 'unlock', index: 3, glow: 'crimson', buttonLabel: 'Unlock' },
] as const;

export function getNextStepIndex(currentIndex: number): number {
  return Math.min(currentIndex + 1, ONBOARDING_STEPS.length - 1);
}

export function getPrevStepIndex(currentIndex: number): number {
  return Math.max(currentIndex - 1, 0);
}

export function isFinalOnboardingStep(currentIndex: number): boolean {
  return currentIndex >= ONBOARDING_STEPS.length - 1;
}

export function advanceOrLoopStepIndex(currentIndex: number): number {
  if (isFinalOnboardingStep(currentIndex)) {
    return 0;
  }
  return getNextStepIndex(currentIndex);
}
