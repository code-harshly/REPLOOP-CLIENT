import { DietGoal, ActivityLevel, Sex, ThemeTokens } from '../types';

/**
 * Parse a calendar-date string in local time without the UTC ambiguity of
 * `new Date('YYYY-MM-DD')`.
 */
function parseLocalDateOnly(value: string): Date | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return null;
  }

  return birth;
}

/**
 * Computes exact age in years from DOB string YYYY-MM-DD while preserving the
 * local calendar day. This avoids UTC rollover bugs around midnight. */
export function calculateAge(dobString: string, referenceDate: Date = new Date()): number {
  const birth = parseLocalDateOnly(dobString);
  if (!birth) return 0;

  let age = referenceDate.getFullYear() - birth.getFullYear();
  const monthDiff = referenceDate.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

/** REPLOOP is a 13+ app: Google Play's Families Policy and the calorie-safety
 *  floors both assume the athlete is at least a teenager. */
export const MINIMUM_APP_AGE = 13;

/** Plausible bounds for a self-reported body, used to catch typos (cm/kg). */
export const MIN_HEIGHT_CM = 100;
export const MAX_HEIGHT_CM = 250;
export const MIN_WEIGHT_KG = 25;
export const MAX_WEIGHT_KG = 300;

const DOB_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate a self-reported date of birth.
 *
 * Returns a user-facing message, or null when the value is acceptable. Kept
 * pure so the age gate is testable without mounting the auth modal.
 */
export function validateDob(
  dob: string,
  referenceDate: Date = new Date()
): { ok: true; age: number } | { ok: false; error: string } {
  const value = dob.trim();
  if (!value) {
    return { ok: false, error: 'Please enter your date of birth.' };
  }
  if (!DOB_PATTERN.test(value)) {
    return { ok: false, error: 'Please enter your date of birth as YYYY-MM-DD.' };
  }
  const [y, m, d] = value.split('-').map(Number);
  const birth = new Date(y, m - 1, d);
  // Reject dates that parse but do not exist, e.g. 2020-02-31 -> Mar 2.
  if (birth.getFullYear() !== y || birth.getMonth() !== m - 1 || birth.getDate() !== d) {
    return { ok: false, error: 'That date does not exist. Please check and re-enter it.' };
  }
  if (birth.getTime() > referenceDate.getTime()) {
    return { ok: false, error: 'Date of birth cannot be in the future.' };
  }
  const age = calculateAge(value, referenceDate);
  if (age < MINIMUM_APP_AGE) {
    return {
      ok: false,
      error: `REPLOOP is for athletes aged ${MINIMUM_APP_AGE} and over.`,
    };
  }
  if (age > 120) {
    return { ok: false, error: 'Please check the year in your date of birth.' };
  }
  return { ok: true, age };
}

export type BodyMetricsResult =
  | { ok: true; heightCm: number; weightKg: number }
  | { ok: false; error: string };

/** Validate self-reported height and weight, which drive BMR and macro splits. */
export function validateBodyMetrics(
  heightCmRaw: number,
  weightKgRaw: number
): BodyMetricsResult {
  if (!Number.isFinite(heightCmRaw) || heightCmRaw < MIN_HEIGHT_CM || heightCmRaw > MAX_HEIGHT_CM) {
    return { ok: false, error: `Please enter a height between ${MIN_HEIGHT_CM} and ${MAX_HEIGHT_CM} cm.` };
  }
  if (!Number.isFinite(weightKgRaw) || weightKgRaw < MIN_WEIGHT_KG || weightKgRaw > MAX_WEIGHT_KG) {
    return { ok: false, error: `Please enter a weight between ${MIN_WEIGHT_KG} and ${MAX_WEIGHT_KG} kg.` };
  }
  return { ok: true, heightCm: heightCmRaw, weightKg: weightKgRaw };
}


/**
 * Mifflin-St Jeor BMR calculation
 */
export function calculateBMR(weightKg: number, heightCm: number, age: number, sex: Sex): number {
  if (sex === 'male') {
    return 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  } else {
    return 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
  }
}

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  1: 1.2,    // Sedentary
  2: 1.375,  // Light exercise (1-3 days/week)
  3: 1.55,   // Moderate exercise (3-5 days/week)
  4: 1.725,  // Heavy exercise (6-7 days/week)
  5: 1.9,    // Very heavy / athlete
};

export interface CalculatedTargets {
  bmr: number;
  tdee: number;
  targetKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  note?: string;
}

/**
 * Calculates complete nutrition targets based on Mifflin-St Jeor and guidelines
 */
export function calculateDietTargets(params: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  activityLevel: ActivityLevel;
  goal: DietGoal;
}): CalculatedTargets {
  const { weightKg, heightCm, age, sex, activityLevel, goal } = params;
  const bmr = calculateBMR(weightKg, heightCm, age, sex);
  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel] || 1.2;
  const tdee = bmr * multiplier;

  let targetKcal = tdee;
  let note: string | undefined;

  // Under-18 rule: users aged 13-17 do not receive a caloric deficit
  if (age < 18 && goal === 'fat_loss') {
    targetKcal = tdee;
    note = 'Users under 18 do not receive a deficit. Set to maintenance.';
  } else if (goal === 'fat_loss') {
    targetKcal = tdee * 0.80;
  } else if (goal === 'muscle_gain') {
    targetKcal = tdee * 1.10;
  } else {
    targetKcal = tdee;
  }

  // Safety floor check
  const floor = sex === 'female' ? 1200 : 1500;
  if (targetKcal < floor) {
    targetKcal = floor;
    note = (note ? note + ' ' : '') + `Adjusted to minimum safety floor of ${floor} kcal.`;
  }

  targetKcal = Math.round(targetKcal);

  // Protein: 2.0 g/kg (2.2 g/kg on fat loss)
  const proteinMultiplier = goal === 'fat_loss' ? 2.2 : 2.0;
  const proteinG = Math.round(weightKg * proteinMultiplier);
  const proteinKcal = proteinG * 4;

  // Fat: max(25% of kcal, 0.6 g/kg)
  const fatByPercent = (targetKcal * 0.25) / 9;
  const fatByWeight = 0.6 * weightKg;
  const fatG = Math.round(Math.max(fatByPercent, fatByWeight));
  const fatKcal = fatG * 9;

  // Carbs: remaining kcal / 4
  const remainingKcal = Math.max(0, targetKcal - proteinKcal - fatKcal);
  const carbsG = Math.round(remainingKcal / 4);

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    targetKcal,
    proteinG,
    carbsG,
    fatG,
    note,
  };
}

/**
 * Epley 1RM formula: w * (1 + reps / 30)
 * Excludes reps > 12 from e1RM PR (flagged as low confidence)
 */
export function calculateE1RM(weightKg: number, reps: number): { e1rm: number; isLowConfidence: boolean } {
  if (reps <= 0 || weightKg <= 0) return { e1rm: 0, isLowConfidence: false };
  if (reps === 1) return { e1rm: weightKg, isLowConfidence: false };
  const isLowConfidence = reps > 12;
  const e1rm = Math.round(weightKg * (1 + reps / 30) * 10) / 10;
  return { e1rm, isLowConfidence };
}

// Unit conversions
export function kgToLb(kg: number): number {
  return Math.round(kg * 2.20462 * 10) / 10;
}

export function lbToKg(lb: number): number {
  return Math.round((lb / 2.20462) * 10) / 10;
}

export function cmToFtIn(cm: number): { ft: number; in: number } {
  const totalInches = cm / 2.54;
  const ft = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  return { ft, in: inches };
}

export function mlToFlOz(ml: number): number {
  return Math.round((ml / 29.5735) * 10) / 10;
}

/**
 * Computes contrast ratio between two hex colors to verify WCAG AA compliance
 */
export function getLuminance(hex: string): number {
  const cleanHex = hex.replace('#', '');
  if (cleanHex.length < 6) return 0;
  const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
  const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
  const b = parseInt(cleanHex.substring(4, 6), 16) / 255;

  const a = [r, g, b].map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}

export function getContrastRatio(hex1: string, hex2: string): number {
  const lum1 = getLuminance(hex1);
  const lum2 = getLuminance(hex2);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
}

export function verifyThemeContrast(tokens: ThemeTokens): { valid: boolean; ratio: number } {
  const ratio = getContrastRatio(tokens.bg, tokens.textPrimary);
  return {
    valid: ratio >= 4.5,
    ratio: Math.round(ratio * 100) / 100,
  };
}
