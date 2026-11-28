import type {
  ActivityLevel,
  DietGoal,
  DietProfile,
  FitnessLevel,
  User,
} from '../../types';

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
  leaderboardCohort: 'gym';
  leaderboardGymId: string | null;
  leaderboardGymName?: string;
  leaderboardGymCity?: string;
  leaderboardOptIn: boolean;
  planDetails?: NonNullable<User['onboardingPlan']>;
  dietTargets?: Pick<
    DietProfile,
    'calorieTarget' | 'proteinG' | 'carbsG' | 'fatG'
  >;
}

export type OnboardingDraft = Partial<OnboardingPayload> & {
  leaderboardGymName?: string;
  leaderboardGymCity?: string;
};

export const ONBOARDING_FLAG_KEY = 'reploop_has_completed_onboarding_v1';
export const ONBOARDING_DRAFT_KEY = 'reploop_onboarding_draft_v1';
export const ONBOARDING_REQUIRED_KEY = 'reploop_onboarding_required_v1';

/**
 * Device-global safeStorage holds these keys, but onboarding state belongs
 * to an account, not the device: a stale 'true' from account A must never
 * suppress the first-run flow (or pre-fill metrics) for account B on the
 * same phone. All readers/writers use the per-user variants below.
 */
export const onboardingFlagKey = (userId: string): string => `${ONBOARDING_FLAG_KEY}:${userId}`;
export const onboardingDraftKey = (userId: string): string => `${ONBOARDING_DRAFT_KEY}:${userId}`;
export const onboardingRequiredKey = (userId: string): string => `${ONBOARDING_REQUIRED_KEY}:${userId}`;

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
