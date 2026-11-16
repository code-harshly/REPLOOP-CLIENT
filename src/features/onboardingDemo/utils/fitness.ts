export type HeightUnit = 'cm' | 'ft';
export type WeightUnit = 'kg' | 'lbs';
export type GoalType = 'cut' | 'maintain' | 'recomp' | 'bulk';

export type ActivityLevelId =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'very_active'
  | 'athlete';

export type LossPaceId = 'steady' | 'balanced' | 'focused';
export type LeaderboardMode = 'home' | 'gym';

export interface ActivityOption {
  id: ActivityLevelId;
  label: string;
  shortLabel: string;
  sessionsText: string;
  multiplier: number;
}

export interface GoalOption {
  id: GoalType;
  label: string;
  blueprintTitle: string;
  summary: string;
}

export interface LossPaceOption {
  id: LossPaceId;
  label: string;
  bulkLabel: string;
  weeklyKg: number;
  dailyDeficit: number;
  dailySurplus: number;
  summary: string;
  bulkSummary: string;
}

export interface OnboardingProfile {
  heightCm: number;
  heightUnit: HeightUnit;
  weightKg: number;
  weightUnit: WeightUnit;
  activityLevel: ActivityLevelId;
  goalType: GoalType;
  targetWeightKg: number;
  lossPace: LossPaceId;
  autoAdjustCalories: boolean;
  leaderboardMode: LeaderboardMode;
  gymId: string | null;
  gymName: string;
  gymLocation: string;
  leaderboardOptIn: boolean;
}

export interface ValidationErrors {
  heightCm?: string;
  weightKg?: string;
  targetWeightKg?: string;
  gymName?: string;
}

export interface FitnessPlan {
  bmi: number;
  bmiCategory: 'Underweight' | 'Healthy' | 'Overweight' | 'Elevated';
  bmr: number;
  tdee: number;
  dailyCalories: number;
  dailyDelta: number;
  weightDeltaKg: number;
  estimatedWeeks: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
}

export const HEIGHT_BOUNDS_CM = { min: 120, max: 230 } as const;
export const WEIGHT_BOUNDS_KG = { min: 40, max: 220 } as const;
export const MIN_TARGET_WEIGHT_KG = 38;
export const SAFE_CALORIE_FLOOR = 1200;

export const GOAL_OPTIONS: readonly GoalOption[] = [
  {
    id: 'cut',
    label: 'Cut',
    blueprintTitle: 'Cut · Lose weight',
    summary: 'Calorie deficit for steady fat loss',
  },
  {
    id: 'maintain',
    label: 'Maintain',
    blueprintTitle: 'Maintain weight',
    summary: 'Eat at maintenance to hold weight',
  },
  {
    id: 'recomp',
    label: 'Recomp',
    blueprintTitle: 'Body recomp',
    summary: 'Build muscle & shed fat near current weight',
  },
  {
    id: 'bulk',
    label: 'Bulk',
    blueprintTitle: 'Bulk · Gain weight',
    summary: 'Controlled surplus for muscle & weight gain',
  },
] as const;

export const ACTIVITY_OPTIONS: readonly ActivityOption[] = [
  {
    id: 'sedentary',
    label: 'Sedentary',
    shortLabel: 'Sedentary',
    sessionsText: 'Desk job · < 2 days/wk',
    multiplier: 1.2,
  },
  {
    id: 'light',
    label: 'Lightly Active',
    shortLabel: 'Light',
    sessionsText: '1–2 workouts/wk',
    multiplier: 1.375,
  },
  {
    id: 'moderate',
    label: 'Moderately Active',
    shortLabel: 'Moderate',
    sessionsText: '3–4 workouts/wk',
    multiplier: 1.55,
  },
  {
    id: 'very_active',
    label: 'Very Active',
    shortLabel: 'Very Active',
    sessionsText: '5–6 workouts/wk',
    multiplier: 1.725,
  },
  {
    id: 'athlete',
    label: 'Athlete',
    shortLabel: 'Athlete',
    sessionsText: 'Daily intense training',
    multiplier: 1.9,
  },
] as const;

export const LOSS_PACE_OPTIONS: readonly LossPaceOption[] = [
  {
    id: 'steady',
    label: 'Steady',
    bulkLabel: 'Lean',
    weeklyKg: 0.25,
    dailyDeficit: 275,
    dailySurplus: 250,
    summary: '-0.25 kg/wk · Gentle cut',
    bulkSummary: '+0.25 kg/wk · Lean gain',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    bulkLabel: 'Steady',
    weeklyKg: 0.5,
    dailyDeficit: 550,
    dailySurplus: 400,
    summary: '-0.50 kg/wk · Recommended',
    bulkSummary: '+0.40 kg/wk · Classic bulk',
  },
  {
    id: 'focused',
    label: 'Focused',
    bulkLabel: 'Push',
    weeklyKg: 0.75,
    dailyDeficit: 825,
    dailySurplus: 550,
    summary: '-0.75 kg/wk · High discipline',
    bulkSummary: '+0.55 kg/wk · Aggressive gain',
  },
] as const;

export const DEFAULT_ONBOARDING_PROFILE: OnboardingProfile = {
  heightCm: 175,
  heightUnit: 'cm',
  weightKg: 78,
  weightUnit: 'kg',
  activityLevel: 'moderate',
  goalType: 'cut',
  targetWeightKg: 70,
  lossPace: 'balanced',
  autoAdjustCalories: true,
  leaderboardMode: 'home',
  gymId: null,
  gymName: '',
  gymLocation: '',
  leaderboardOptIn: false,
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function cmToFtIn(cm: number): { feet: number; inches: number } {
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return { feet, inches };
}

export function ftInToCm(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * 2.54);
}

export function kgToLbs(kg: number): number {
  return Math.round(kg * 2.20462);
}

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / 2.20462) * 10) / 10;
}

export function formatHeightDisplay(cm: number, unit: HeightUnit): {
  primary: string;
  unitLabel: string;
} {
  if (unit === 'cm') {
    return { primary: `${Math.round(cm)}`, unitLabel: 'cm' };
  }
  const { feet, inches } = cmToFtIn(cm);
  return { primary: `${feet}'${inches}"`, unitLabel: 'ft · in' };
}

export function formatWeightDisplay(kg: number, unit: WeightUnit): {
  primary: string;
  unitLabel: string;
} {
  if (unit === 'kg') {
    const formatted = Number.isInteger(kg) ? `${kg}` : kg.toFixed(1);
    return { primary: formatted, unitLabel: 'kg' };
  }
  return { primary: `${kgToLbs(kg)}`, unitLabel: 'lbs' };
}

export function getActivityOption(id: ActivityLevelId): ActivityOption {
  return (
    ACTIVITY_OPTIONS.find((option) => option.id === id) ?? ACTIVITY_OPTIONS[2]
  );
}

export function getGoalOption(id: GoalType): GoalOption {
  return GOAL_OPTIONS.find((option) => option.id === id) ?? GOAL_OPTIONS[0];
}

export function getLossPaceOption(id: LossPaceId): LossPaceOption {
  return (
    LOSS_PACE_OPTIONS.find((option) => option.id === id) ?? LOSS_PACE_OPTIONS[1]
  );
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  streakDays: number;
  points: number;
  isUser?: boolean;
}

export function getLeaderboardPreview(
  profile: OnboardingProfile
): LeaderboardEntry[] {
  const isGym = profile.leaderboardMode === 'gym';
  const seed = isGym ? profile.gymName.trim().length : 4;
  const topScore = 2480 + (seed % 7) * 65;

  return [
    {
      rank: 1,
      name: isGym ? 'Maya R.' : 'Jordan K.',
      streakDays: 24 + (seed % 5),
      points: topScore,
    },
    {
      rank: 2,
      name: isGym ? 'Devon T.' : 'Samira P.',
      streakDays: 19 + (seed % 4),
      points: topScore - 210,
    },
    {
      rank: 3,
      name: 'You',
      streakDays: 1,
      points: 1200,
      isUser: true,
    },
  ];
}

export function getSuggestedTargetWeight(
  goalType: GoalType,
  currentWeightKg: number,
  currentTargetKg: number
): number {
  if (goalType === 'maintain') {
    return currentWeightKg;
  }
  if (goalType === 'recomp') {
    if (Math.abs(currentTargetKg - currentWeightKg) <= 4) {
      return currentTargetKg;
    }
    return clamp(
      Math.round((currentWeightKg - 1) * 10) / 10,
      MIN_TARGET_WEIGHT_KG,
      WEIGHT_BOUNDS_KG.max
    );
  }
  if (goalType === 'cut') {
    if (currentTargetKg < currentWeightKg) return currentTargetKg;
    return clamp(
      Math.round((currentWeightKg - 6) * 10) / 10,
      MIN_TARGET_WEIGHT_KG,
      WEIGHT_BOUNDS_KG.max
    );
  }
  // bulk
  if (currentTargetKg > currentWeightKg) return currentTargetKg;
  return clamp(
    Math.round((currentWeightKg + 6) * 10) / 10,
    MIN_TARGET_WEIGHT_KG,
    WEIGHT_BOUNDS_KG.max
  );
}

export function validateOnboardingProfile(
  profile: OnboardingProfile
): ValidationErrors {
  const errors: ValidationErrors = {};

  if (
    !Number.isFinite(profile.heightCm) ||
    profile.heightCm < HEIGHT_BOUNDS_CM.min ||
    profile.heightCm > HEIGHT_BOUNDS_CM.max
  ) {
    errors.heightCm = `Height must be between ${HEIGHT_BOUNDS_CM.min} and ${HEIGHT_BOUNDS_CM.max} cm.`;
  }

  if (
    !Number.isFinite(profile.weightKg) ||
    profile.weightKg < WEIGHT_BOUNDS_KG.min ||
    profile.weightKg > WEIGHT_BOUNDS_KG.max
  ) {
    errors.weightKg = `Weight must be between ${WEIGHT_BOUNDS_KG.min} and ${WEIGHT_BOUNDS_KG.max} kg.`;
  }

  if (
    !Number.isFinite(profile.targetWeightKg) ||
    profile.targetWeightKg < MIN_TARGET_WEIGHT_KG ||
    profile.targetWeightKg > WEIGHT_BOUNDS_KG.max
  ) {
    errors.targetWeightKg = `Target weight must be between ${MIN_TARGET_WEIGHT_KG} and ${WEIGHT_BOUNDS_KG.max} kg.`;
  } else if (
    profile.goalType === 'cut' &&
    profile.targetWeightKg >= profile.weightKg
  ) {
    errors.targetWeightKg =
      'Target weight must be lower than your current weight for a Cut.';
  } else if (
    profile.goalType === 'bulk' &&
    profile.targetWeightKg <= profile.weightKg
  ) {
    errors.targetWeightKg =
      'Target weight must be higher than your current weight for a Bulk.';
  } else if (
    profile.goalType === 'recomp' &&
    Math.abs(profile.targetWeightKg - profile.weightKg) > 6
  ) {
    errors.targetWeightKg =
      'Body recomp works best within ±6 kg of your current weight.';
  }

  if (
    profile.leaderboardMode === 'gym' &&
    (!profile.gymId || profile.gymName.trim().length === 0)
  ) {
    errors.gymName = 'Select a gym from the results, or switch to Home.';
  }

  return errors;
}

export function hasValidationErrors(errors: ValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function calculateBmi(weightKg: number, heightCm: number): number {
  const heightMeters = heightCm / 100;
  if (heightMeters <= 0) return 0;
  return Math.round((weightKg / (heightMeters * heightMeters)) * 10) / 10;
}

export function getBmiCategory(
  bmi: number
): 'Underweight' | 'Healthy' | 'Overweight' | 'Elevated' {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Healthy';
  if (bmi < 30) return 'Overweight';
  return 'Elevated';
}

export function calculateFitnessPlan(profile: OnboardingProfile): FitnessPlan {
  const bmi = calculateBmi(profile.weightKg, profile.heightCm);
  const bmiCategory = getBmiCategory(bmi);

  // Neutral baseline Mifflin-St Jeor estimate (assuming reference age 28)
  const bmr = Math.round(
    10 * profile.weightKg + 6.25 * profile.heightCm - 5 * 28 - 78
  );

  const activity = getActivityOption(profile.activityLevel);
  const tdee = Math.round(bmr * activity.multiplier);
  const pace = getLossPaceOption(profile.lossPace);

  let rawCalories = tdee;
  if (profile.goalType === 'cut') {
    rawCalories = tdee - pace.dailyDeficit;
  } else if (profile.goalType === 'bulk') {
    rawCalories = tdee + pace.dailySurplus;
  } else if (profile.goalType === 'recomp') {
    rawCalories = tdee - 150;
  } else {
    rawCalories = tdee;
  }

  const dailyCalories = Math.max(SAFE_CALORIE_FLOOR, rawCalories);
  const dailyDelta = dailyCalories - tdee;

  const effectiveTargetKg =
    profile.goalType === 'maintain' ? profile.weightKg : profile.targetWeightKg;
  const weightDeltaKg =
    Math.round((effectiveTargetKg - profile.weightKg) * 10) / 10;

  let estimatedWeeks = 0;
  if (profile.goalType === 'cut' && weightDeltaKg < 0) {
    const weeklyLoss =
      dailyDelta < 0 ? (Math.abs(dailyDelta) * 7) / 7700 : pace.weeklyKg;
    estimatedWeeks = Math.max(1, Math.ceil(Math.abs(weightDeltaKg) / weeklyLoss));
  } else if (profile.goalType === 'bulk' && weightDeltaKg > 0) {
    const weeklyGain =
      dailyDelta > 0 ? (dailyDelta * 7) / 7700 : pace.weeklyKg * 0.7;
    estimatedWeeks = Math.max(1, Math.ceil(weightDeltaKg / weeklyGain));
  } else if (profile.goalType === 'recomp') {
    estimatedWeeks = 12;
  }

  const proteinMultiplier =
    profile.goalType === 'recomp'
      ? 2.2
      : profile.goalType === 'cut'
        ? 2.0
        : 1.85;
  const proteinBaseWeight =
    profile.goalType === 'maintain' ? profile.weightKg : effectiveTargetKg;
  const proteinGrams = Math.round(
    clamp(proteinBaseWeight * proteinMultiplier, 95, 240)
  );
  const fatGrams = Math.round((dailyCalories * 0.26) / 9);
  const remainingCalories = Math.max(
    0,
    dailyCalories - proteinGrams * 4 - fatGrams * 9
  );
  const carbsGrams = Math.round(remainingCalories / 4);

  return {
    bmi,
    bmiCategory,
    bmr,
    tdee,
    dailyCalories,
    dailyDelta,
    weightDeltaKg,
    estimatedWeeks,
    proteinGrams,
    carbsGrams,
    fatGrams,
  };
}
