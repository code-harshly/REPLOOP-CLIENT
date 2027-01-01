import type { Sex } from '../../../types';

export type OnboardingStepId = 'weight' | 'height' | 'age' | 'goal';

export type GlowTheme = 'warm' | 'emerald' | 'emerald-deep' | 'crimson' | 'cobalt' | 'amber';

export type WeightUnit = 'kg' | 'lbs';
export type HeightUnit = 'cm' | 'ft';
export type FrequencyId = '2-3' | '4-5' | '6+';
export type GoalId = 'lose-fat' | 'build-muscle' | 'get-stronger' | 'recomp';
export type DietId = 'high-protein' | 'balanced' | 'low-carb' | 'flexible';

export interface OnboardingStepMeta {
  id: OnboardingStepId;
  index: number;
  glow: GlowTheme;
  buttonLabel: string;
}

export interface OnboardingAnswers {
  sex: Sex | null;
  weightKg: number;
  weightUnit: WeightUnit;
  heightCm: number;
  heightUnit: HeightUnit;
  age: number;
  frequency: FrequencyId;
  goal: GoalId;
  diet: DietId;
}

export interface OptionItem<T extends string | number> {
  value: T;
  label: string;
  sublabel?: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStepMeta[] = [
  { id: 'weight', index: 0, glow: 'warm', buttonLabel: 'Next' },
  { id: 'height', index: 1, glow: 'emerald', buttonLabel: 'Next' },
  { id: 'age', index: 2, glow: 'emerald-deep', buttonLabel: 'Next' },
  { id: 'goal', index: 3, glow: 'crimson', buttonLabel: 'Lock In' },
] as const;

export const DEFAULT_ANSWERS: OnboardingAnswers = {
  sex: 'male',
  weightKg: 72,
  weightUnit: 'kg',
  heightCm: 175,
  heightUnit: 'cm',
  age: 26,
  frequency: '4-5',
  goal: 'build-muscle',
  diet: 'high-protein',
};

export const WEIGHT_PRESETS_KG: readonly number[] = [55, 65, 72, 80, 90, 102];
export const WEIGHT_PRESETS_LBS: readonly number[] = [120, 145, 160, 175, 200, 225];

export const HEIGHT_PRESETS_CM: readonly number[] = [160, 168, 175, 180, 186, 193];
export const HEIGHT_PRESETS_IN: readonly number[] = [63, 66, 69, 71, 73, 76];

export const AGE_PRESETS: readonly OptionItem<number>[] = [
  { value: 21, label: '18–24' },
  { value: 26, label: '25–30' },
  { value: 34, label: '31–38' },
  { value: 43, label: '39–48' },
  { value: 52, label: '49+' },
];

export const FREQUENCY_OPTIONS: readonly OptionItem<FrequencyId>[] = [
  { value: '2-3', label: '2–3× / wk', sublabel: 'Starter' },
  { value: '4-5', label: '4–5× / wk', sublabel: 'Consistent' },
  { value: '6+', label: '6+ / wk', sublabel: 'Dedicated' },
];

export const GOAL_OPTIONS: readonly OptionItem<GoalId>[] = [
  { value: 'build-muscle', label: 'Build Muscle' },
  { value: 'lose-fat', label: 'Lose Fat' },
  { value: 'get-stronger', label: 'Get Stronger' },
  { value: 'recomp', label: 'Body Recomp' },
];

export const DIET_OPTIONS: readonly OptionItem<DietId>[] = [
  { value: 'high-protein', label: 'High Protein' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'low-carb', label: 'Low Carb' },
  { value: 'flexible', label: 'Flexible' },
];

export function getNextStepIndex(currentIndex: number): number {
  return Math.min(currentIndex + 1, ONBOARDING_STEPS.length - 1);
}

export function getPrevStepIndex(currentIndex: number): number {
  return Math.max(currentIndex - 1, 0);
}

export function isFinalOnboardingStep(currentIndex: number): boolean {
  return currentIndex >= ONBOARDING_STEPS.length - 1;
}

export function canAdvanceOnboardingStep(
  _currentIndex: number,
  answers: OnboardingAnswers,
): boolean {
  return answers.sex !== null;
}

export function advanceOrLoopStepIndex(currentIndex: number): number {
  if (isFinalOnboardingStep(currentIndex)) {
    return 0;
  }
  return getNextStepIndex(currentIndex);
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function kgToLbs(kg: number): number {
  return Math.round(kg * 2.20462);
}

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / 2.20462) * 10) / 10;
}

export function cmToInches(cm: number): number {
  return Math.round(cm / 2.54);
}

export function inchesToCm(inches: number): number {
  return Math.round(inches * 2.54);
}

export function formatWeight(weightKg: number, unit: WeightUnit): string {
  if (unit === 'lbs') {
    return `${kgToLbs(weightKg)} lbs`;
  }
  const rounded = Number.isInteger(weightKg) ? weightKg : Math.round(weightKg);
  return `${rounded} kg`;
}

export function formatHeightInches(totalInches: number): string {
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}"`;
}

export function formatHeight(heightCm: number, unit: HeightUnit): string {
  if (unit === 'ft') {
    return formatHeightInches(cmToInches(heightCm));
  }
  return `${Math.round(heightCm)} cm`;
}

export function getGoalLabel(goal: GoalId): string {
  return GOAL_OPTIONS.find((item) => item.value === goal)?.label ?? 'Build Muscle';
}

export function getDietLabel(diet: DietId): string {
  return DIET_OPTIONS.find((item) => item.value === diet)?.label ?? 'High Protein';
}

export function getFrequencyLabel(frequency: FrequencyId): string {
  return FREQUENCY_OPTIONS.find((item) => item.value === frequency)?.label ?? '4–5× / wk';
}

export interface CoachSummary {
  calories: number | null;
  proteinGrams: number | null;
  splitLabel: string;
}

export function buildCoachSummary(answers: OnboardingAnswers): CoachSummary {
  const splitLabel =
    answers.frequency === '6+'
      ? 'Push / Pull / Legs'
      : answers.frequency === '4-5'
        ? 'Upper / Lower'
        : 'Full Body';

  if (!answers.sex) {
    return {
      calories: null,
      proteinGrams: null,
      splitLabel,
    };
  }

  const sexOffset = answers.sex === 'female' ? -161 : 5;
  const bmr =
    10 * answers.weightKg + 6.25 * answers.heightCm - 5 * answers.age + sexOffset;
  const activityFactor =
    answers.frequency === '6+' ? 1.65 : answers.frequency === '4-5' ? 1.5 : 1.35;
  const maintenance = bmr * activityFactor;

  const goalDelta =
    answers.goal === 'lose-fat'
      ? -400
      : answers.goal === 'build-muscle'
        ? 250
        : answers.goal === 'get-stronger'
          ? 200
          : -100;

  const rawCalories = maintenance + goalDelta;
  const calories = Math.round(clampNumber(rawCalories, 1400, 4200) / 10) * 10;

  const proteinMultiplier =
    answers.diet === 'high-protein'
      ? 2.1
      : answers.diet === 'low-carb'
        ? 2.0
        : answers.goal === 'lose-fat' || answers.goal === 'recomp'
          ? 2.0
          : 1.75;

  const proteinGrams = Math.round(clampNumber(answers.weightKg * proteinMultiplier, 80, 260) / 5) * 5;

  return {
    calories,
    proteinGrams,
    splitLabel,
  };
}

export function ratioFromValue(value: number, min: number, max: number): number {
  if (max <= min) {
    return 0;
  }
  return clampNumber((value - min) / (max - min), 0, 1);
}

export function valueFromTrackRatio(
  ratio: number,
  min: number,
  max: number,
  step = 1,
): number {
  const clamped = clampNumber(ratio, 0, 1);
  const raw = min + clamped * (max - min);
  const snapped = Math.round(raw / step) * step;
  return clampNumber(snapped, min, max);
}

export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

