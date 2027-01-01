import { calculateAge, calculateDietTargets } from '../../lib/calc';
import { localDb } from '../../db/localDb';
import type { User } from '../../types';
import {
  PRIMARY_GOAL_TO_DIET_GOAL,
  type OnboardingPayload,
} from '../onboarding/types';
import { submitOnboarding } from '../onboarding/onboardingService';
import {
  getSuggestedTargetWeight,
  type ActivityLevelId,
  type GoalType,
  type OnboardingProfile,
} from '../onboardingDemo/utils/fitness';
import type { OnboardingAnswers } from './utils/rhythm';

const GOAL_TO_PROFILE: Record<OnboardingAnswers['goal'], GoalType> = {
  'lose-fat': 'cut',
  'build-muscle': 'bulk',
  'get-stronger': 'maintain',
  recomp: 'recomp',
};

const FREQUENCY_TO_ACTIVITY: Record<OnboardingAnswers['frequency'], ActivityLevelId> = {
  '2-3': 'light',
  '4-5': 'moderate',
  '6+': 'very_active',
};

export function toOnboardingProfile(answers: OnboardingAnswers): OnboardingProfile {
  const goalType = GOAL_TO_PROFILE[answers.goal];
  return {
    heightCm: answers.heightCm,
    heightUnit: answers.heightUnit,
    weightKg: answers.weightKg,
    weightUnit: answers.weightUnit,
    activityLevel: FREQUENCY_TO_ACTIVITY[answers.frequency],
    goalType,
    targetWeightKg: getSuggestedTargetWeight(
      goalType,
      answers.weightKg,
      answers.weightKg,
    ),
    lossPace: 'balanced',
    autoAdjustCalories: true,
    leaderboardMode: 'gym',
    gymId: null,
    gymName: '',
    gymLocation: '',
    leaderboardOptIn: false,
  };
}

function calculateMacroTargets(
  answers: OnboardingAnswers,
  user: User,
  payload: OnboardingPayload,
  age: number,
) {
  const calculated = calculateDietTargets({
    weightKg: answers.weightKg,
    heightCm: answers.heightCm,
    age,
    sex: user.sex,
    activityLevel: payload.activityLevel,
    goal: PRIMARY_GOAL_TO_DIET_GOAL[payload.primaryGoal],
  });

  let proteinG = calculated.proteinG;
  let carbsG = calculated.carbsG;
  let fatG = calculated.fatG;

  if (answers.diet === 'high-protein') {
    proteinG = Math.round(answers.weightKg * 2.2);
    carbsG = Math.max(
      0,
      Math.round((calculated.targetKcal - proteinG * 4 - fatG * 9) / 4),
    );
  } else if (answers.diet === 'low-carb') {
    carbsG = Math.round((calculated.targetKcal * 0.2) / 4);
    fatG = Math.max(
      0,
      Math.round((calculated.targetKcal - proteinG * 4 - carbsG * 4) / 9),
    );
  }

  return {
    age,
    dietTargets: {
      calorieTarget: calculated.targetKcal,
      proteinG,
      carbsG,
      fatG,
    },
  };
}

export async function submitWelcomeOnboarding(
  answers: OnboardingAnswers,
): Promise<User> {
  const storedUser = localDb.getUser();
  if (!storedUser) {
    throw new Error('Your account could not be found. Please sign in again.');
  }
  if (!answers.sex) {
    throw new Error('Choose Male or Female before calculating your targets.');
  }
  const user: User = { ...storedUser, sex: answers.sex, sexSet: true };
  localDb.setUser(user);

  const profile = toOnboardingProfile(answers);
  const payload: OnboardingPayload = {
    fitnessLevel: user.fitnessLevel ?? 'beginner',
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    heightUnit: profile.heightUnit === 'ft' ? 'ft-in' : 'cm',
    weightUnit: profile.weightUnit,
    primaryGoal:
      profile.goalType === 'cut'
        ? 'weight_loss'
        : profile.goalType === 'bulk'
          ? 'muscle_gain'
          : 'maintenance',
    activityLevel:
      profile.activityLevel === 'sedentary'
        ? 1
        : profile.activityLevel === 'light'
          ? 2
          : profile.activityLevel === 'moderate'
            ? 3
            : profile.activityLevel === 'very_active'
              ? 4
              : 5,
    age: user.dob ? calculateAge(user.dob) : answers.age,
    leaderboardCohort: 'gym',
    leaderboardGymId: null,
    leaderboardGymName: '',
    leaderboardGymCity: '',
    leaderboardOptIn: false,
    planDetails: {
      goalType: profile.goalType,
      targetWeightKg: profile.targetWeightKg,
      lossPace: profile.lossPace,
      autoAdjustCalories: profile.autoAdjustCalories,
    },
  };
  payload.dietTargets = calculateMacroTargets(
    answers,
    user,
    payload,
    payload.age,
  ).dietTargets;

  const updated = await submitOnboarding(payload);
  if (!updated) {
    throw new Error('Your onboarding details could not be saved.');
  }
  return updated;
}
