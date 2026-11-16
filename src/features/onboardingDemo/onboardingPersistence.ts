import { localDb } from '../../db/localDb';
import { calculateAge } from '../../lib/calc';
import type { ActivityLevel, User } from '../../types';
import { submitOnboarding } from '../onboarding/onboardingService';
import type { OnboardingPayload } from '../onboarding/types';
import {
  calculateFitnessPlan,
  DEFAULT_ONBOARDING_PROFILE,
  getSuggestedTargetWeight,
} from './utils/fitness';
import type { OnboardingProfile } from './utils/fitness';

const ACTIVITY_TO_LEVEL: Record<OnboardingProfile['activityLevel'], ActivityLevel> = {
  sedentary: 1,
  light: 2,
  moderate: 3,
  very_active: 4,
  athlete: 5,
};

const LEVEL_TO_ACTIVITY: Record<ActivityLevel, OnboardingProfile['activityLevel']> = {
  1: 'sedentary',
  2: 'light',
  3: 'moderate',
  4: 'very_active',
  5: 'athlete',
};

function goalFromUser(user: User): OnboardingProfile['goalType'] {
  if (user.onboardingPlan) return user.onboardingPlan.goalType;
  switch (user.fitnessGoal) {
    case 'fat_loss':
      return 'cut';
    case 'muscle_gain':
    case 'strength':
      return 'bulk';
    case 'maintenance':
    default:
      return 'maintain';
  }
}

export function getInitialOnboardingProfile(
  user: User | null
): OnboardingProfile {
  if (!user) return { ...DEFAULT_ONBOARDING_PROFILE };

  const goalType = goalFromUser(user);
  const currentWeight = user.weightKg || DEFAULT_ONBOARDING_PROFILE.weightKg;
  return {
    ...DEFAULT_ONBOARDING_PROFILE,
    heightCm: user.heightCm || DEFAULT_ONBOARDING_PROFILE.heightCm,
    heightUnit: user.unitPrefs?.height === 'ft' ? 'ft' : 'cm',
    weightKg: currentWeight,
    weightUnit: user.unitPrefs?.weight === 'lb' ? 'lbs' : 'kg',
    activityLevel: LEVEL_TO_ACTIVITY[user.activityLevel ?? 3],
    goalType,
    targetWeightKg:
      user.onboardingPlan?.targetWeightKg ??
      getSuggestedTargetWeight(goalType, currentWeight, currentWeight),
    lossPace: user.onboardingPlan?.lossPace ?? 'balanced',
    autoAdjustCalories: user.onboardingPlan?.autoAdjustCalories ?? true,
    leaderboardMode: user.leaderboardCohort ?? 'home',
    gymId: user.leaderboardGymId ?? null,
    gymName: user.leaderboardGymName ?? '',
    gymLocation: user.leaderboardGymCity ?? '',
    leaderboardOptIn: user.leaderboardOptIn ?? false,
  };
}

export function toOnboardingPayload(
  profile: OnboardingProfile,
  user: User
): OnboardingPayload {
  const plan = calculateFitnessPlan(profile);
  const primaryGoal: OnboardingPayload['primaryGoal'] =
    profile.goalType === 'cut'
      ? 'weight_loss'
      : profile.goalType === 'bulk'
        ? 'muscle_gain'
        : 'maintenance';

  return {
    fitnessLevel: user.fitnessLevel ?? 'beginner',
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    heightUnit: profile.heightUnit === 'ft' ? 'ft-in' : 'cm',
    weightUnit: profile.weightUnit,
    primaryGoal,
    activityLevel: ACTIVITY_TO_LEVEL[profile.activityLevel],
    age: user.dob ? calculateAge(user.dob) : 25,
    leaderboardCohort: profile.leaderboardMode,
    leaderboardGymId:
      profile.leaderboardMode === 'gym' ? profile.gymId : null,
    leaderboardGymName:
      profile.leaderboardMode === 'gym' ? profile.gymName : '',
    leaderboardGymCity:
      profile.leaderboardMode === 'gym' ? profile.gymLocation : '',
    leaderboardOptIn: profile.leaderboardOptIn,
    planDetails: {
      goalType: profile.goalType,
      targetWeightKg: profile.targetWeightKg,
      lossPace: profile.lossPace,
      autoAdjustCalories: profile.autoAdjustCalories,
    },
    dietTargets: {
      calorieTarget: plan.dailyCalories,
      proteinG: plan.proteinGrams,
      carbsG: plan.carbsGrams,
      fatG: plan.fatGrams,
    },
  };
}

export async function submitNewOnboarding(
  profile: OnboardingProfile
): Promise<User> {
  const user = localDb.getUser();
  if (!user) throw new Error('Your account could not be found. Please sign in again.');

  const updated = await submitOnboarding(toOnboardingPayload(profile, user));
  if (!updated) throw new Error('Your onboarding details could not be saved.');
  return updated;
}
