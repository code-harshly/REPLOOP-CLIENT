import type { ActivityLevel, DietGoal, FitnessLevel } from '../../types';

export type { FitnessLevel };
export type PrimaryGoal = 'weight_loss' | 'muscle_gain' | 'maintenance';
export type OnboardingActivityLabel =
  | 'Sedentary'
  | 'Lightly Active'
  | 'Moderately Active'
  | 'Very Active';

export interface OnboardingPayload {
  fitnessLevel: FitnessLevel;
  heightCm: number;
  weightKg: number;
  heightUnit: 'cm' | 'ft-in';
  weightUnit: 'kg' | 'lbs';
  primaryGoal: PrimaryGoal;
  /** 1=Sedentary … 5=Very Active, matches User.activityLevel */
  activityLevel: ActivityLevel;
  /** Resolved from signup dob, not asked again */
  age: number;
}

export type OnboardingDraft = Partial<OnboardingPayload>;

export const ONBOARDING_FLAG_KEY = 'reploop_has_completed_onboarding_v1';
export const ONBOARDING_DRAFT_KEY = 'reploop_onboarding_draft_v1';

export const ACTIVITY_LABEL_TO_LEVEL: Record<OnboardingActivityLabel, ActivityLevel> = {
  Sedentary: 1,
  'Lightly Active': 2,
  'Moderately Active': 3,
  'Very Active': 5,
};

export const PRIMARY_GOAL_TO_DIET_GOAL: Record<PrimaryGoal, DietGoal> = {
  weight_loss: 'fat_loss',
  muscle_gain: 'muscle_gain',
  maintenance: 'maintenance',
};

export const PRIMARY_GOAL_TO_FITNESS_GOAL: Record<PrimaryGoal, 'fat_loss' | 'muscle_gain' | 'maintenance'> = {
  weight_loss: 'fat_loss',
  muscle_gain: 'muscle_gain',
  maintenance: 'maintenance',
};
