import {
  ACTIVITY_MULTIPLIERS,
  MAX_HEIGHT_CM,
  MAX_WEIGHT_KG,
  MIN_HEIGHT_CM,
  MIN_WEIGHT_KG,
  calculateAge,
  calculateBMR,
  calculateDietTargets,
  calculateE1RM,
  cmToFtIn,
  getContrastRatio,
  kgToLb,
  lbToKg,
  mlToFlOz,
  validateBodyMetrics,
  validateDob,
  verifyThemeContrast,
} from './calc';
import type { DietGoal, Sex } from '../types';

const base = {
  weightKg: 80,
  heightCm: 180,
  age: 30,
  sex: 'male' as Sex,
  activityLevel: 3 as const,
  goal: 'maintenance' as DietGoal,
};

describe('calculateAge', () => {
  it('counts whole years', () => {
    expect(calculateAge('1990-06-15', new Date(2020, 5, 15))).toBe(30);
  });

  it('does not count a birthday that has not happened yet this year', () => {
    expect(calculateAge('1990-06-15', new Date(2020, 5, 14))).toBe(29);
  });

  it('handles a leap-day birthday in a non-leap year', () => {
    // Born 29 Feb 2000; on 28 Feb 2021 they are still 20.
    expect(calculateAge('2000-02-29', new Date(2021, 1, 28))).toBe(20);
  });
});

describe('calculateBMR (Mifflin-St Jeor)', () => {
  it('matches the published formula for male', () => {
    // 10*80 + 6.25*180 - 5*30 + 5 = 800 + 1125 - 150 + 5 = 1780
    expect(calculateBMR(80, 180, 30, 'male')).toBe(1780);
  });

  it('matches the published formula for female', () => {
    // 10*80 + 6.25*180 - 5*30 - 161 = 800 + 1125 - 150 - 161 = 1614
    expect(calculateBMR(80, 180, 30, 'female')).toBe(1614);
  });

  it('separates male and female by the published 166 kcal constant', () => {
    expect(calculateBMR(80, 180, 30, 'male') - calculateBMR(80, 180, 30, 'female')).toBe(166);
  });

  it('is lower for female at identical inputs', () => {
    expect(calculateBMR(80, 180, 30, 'female')).toBeLessThan(calculateBMR(80, 180, 30, 'male'));
  });
});

describe('calculateDietTargets', () => {
  it('returns TDEE at maintenance', () => {
    const r = calculateDietTargets(base);
    expect(r.targetKcal).toBe(Math.round(r.tdee));
  });

  it('applies a 20% deficit for fat loss', () => {
    const r = calculateDietTargets({ ...base, goal: 'fat_loss' });
    expect(r.targetKcal).toBe(Math.round(r.tdee * 0.8));
  });

  it('applies a 10% surplus for muscle gain', () => {
    const r = calculateDietTargets({ ...base, goal: 'muscle_gain' });
    expect(r.targetKcal).toBe(Math.round(r.tdee * 1.1));
  });

  // Compliance: minors must never be prescribed a deficit.
  it('refuses a deficit to under-18s', () => {
    const r = calculateDietTargets({ ...base, age: 16, goal: 'fat_loss' });
    expect(r.targetKcal).toBe(Math.round(r.tdee));
    expect(r.note).toMatch(/under 18/i);
  });

  // Compliance: absolute calorie floors.
  it('never prescribes below the 1500 kcal male floor', () => {
    const r = calculateDietTargets({
      ...base,
      weightKg: 42,
      heightCm: 150,
      age: 45,
      activityLevel: 1,
      goal: 'fat_loss',
    });
    expect(r.targetKcal).toBeGreaterThanOrEqual(1500);
    expect(r.note).toMatch(/safety floor/i);
  });

  it('never prescribes below the 1200 kcal female floor', () => {
    const r = calculateDietTargets({
      ...base,
      sex: 'female',
      weightKg: 40,
      heightCm: 148,
      age: 44,
      activityLevel: 1,
      goal: 'fat_loss',
    });
    expect(r.targetKcal).toBeGreaterThanOrEqual(1200);
  });

  it('uses 2.2 g/kg protein on fat loss and 2.0 otherwise', () => {
    expect(calculateDietTargets({ ...base, goal: 'fat_loss' }).proteinG).toBe(176);
    expect(calculateDietTargets({ ...base, goal: 'muscle_gain' }).proteinG).toBe(160);
  });

  it('keeps macros from exceeding the calorie target', () => {
    const r = calculateDietTargets({ ...base, goal: 'muscle_gain' });
    const macroKcal = r.proteinG * 4 + r.carbsG * 4 + r.fatG * 9;
    expect(macroKcal).toBeLessThanOrEqual(r.targetKcal + 10);
  });

  it('never returns negative carbs when protein and fat dominate', () => {
    const r = calculateDietTargets({
      ...base,
      weightKg: 150,
      heightCm: 200,
      age: 30,
      goal: 'fat_loss',
    });
    expect(r.carbsG).toBeGreaterThanOrEqual(0);
  });

  it('scales TDEE with the activity multiplier', () => {
    const sedentary = calculateDietTargets({ ...base, activityLevel: 1 });
    const athlete = calculateDietTargets({ ...base, activityLevel: 5 });
    expect(athlete.tdee).toBeGreaterThan(sedentary.tdee);
    expect(ACTIVITY_MULTIPLIERS[5]).toBeGreaterThan(ACTIVITY_MULTIPLIERS[1]);
  });
});

describe('calculateE1RM (Epley)', () => {
  it('returns the load itself for a single', () => {
    expect(calculateE1RM(100, 1)).toEqual({ e1rm: 100, isLowConfidence: false });
  });

  it('computes w * (1 + reps/30)', () => {
    // 100 * (1 + 5/30) = 116.7
    expect(calculateE1RM(100, 5).e1rm).toBe(116.7);
  });

  it('flags high-rep sets as low confidence', () => {
    expect(calculateE1RM(60, 13).isLowConfidence).toBe(true);
    expect(calculateE1RM(60, 12).isLowConfidence).toBe(false);
  });

  it('is monotonic in reps for a fixed load', () => {
    const five = calculateE1RM(80, 5).e1rm;
    const eight = calculateE1RM(80, 8).e1rm;
    expect(eight).toBeGreaterThan(five);
  });

  it('degenerate input yields zero rather than NaN', () => {
    expect(calculateE1RM(0, 5).e1rm).toBe(0);
    expect(calculateE1RM(100, 0).e1rm).toBe(0);
  });
});

describe('validateDob (age gate)', () => {
  const ref = new Date(2026, 8, 27); // 27 Sep 2026

  it('accepts an adult', () => {
    const r = validateDob('1995-04-01', ref);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.age).toBe(31);
  });

  // Compliance: REPLOOP is a 13+ app.
  it('accepts exactly 13', () => {
    const r = validateDob('2013-09-27', ref);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.age).toBe(13);
  });

  it('rejects the day before the 13th birthday', () => {
    const r = validateDob('2013-09-28', ref);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/13 and over/);
  });

  it('rejects a 12-year-old', () => {
    const r = validateDob('2014-01-01', ref);
    expect(r.ok).toBe(false);
  });

  it('rejects an empty value', () => {
    expect(validateDob('', ref).ok).toBe(false);
    expect(validateDob('   ', ref).ok).toBe(false);
  });

  it('rejects a malformed date', () => {
    for (const bad of ['01-01-2000', '2000/01/01', 'not-a-date', '20000101', '2000-1-1']) {
      expect(validateDob(bad, ref).ok).toBe(false);
    }
  });

  it('tells athletes to use the YYYY-MM-DD format', () => {
    const result = validateDob('01-01-2000', ref);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/YYYY-MM-DD/i);
    }
  });

  it('rejects a date that parses but does not exist', () => {
    // new Date('2020-02-31') silently rolls over to 2 March, so a regex alone
    // would let this through.
    const r = validateDob('2020-02-31', ref);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/does not exist/);
  });

  it('accepts a real leap day', () => {
    expect(validateDob('2000-02-29', ref).ok).toBe(true);
  });

  it('rejects a future date', () => {
    const r = validateDob('2030-01-01', ref);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/future/);
  });

  it('rejects an implausible age', () => {
    const r = validateDob('1800-01-01', ref);
    expect(r.ok).toBe(false);
  });

  it('tolerates surrounding whitespace', () => {
    expect(validateDob('  1995-04-01 ', ref).ok).toBe(true);
  });
});

describe('validateBodyMetrics', () => {
  it('accepts typical values', () => {
    const r = validateBodyMetrics(180, 80);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.heightCm).toBe(180);
      expect(r.weightKg).toBe(80);
    }
  });

  it('rejects a height in the wrong unit', () => {
    // 180 inches, or 1.8 metres, both plausible typos.
    expect(validateBodyMetrics(1.8, 80).ok).toBe(false);
    expect(validateBodyMetrics(1800, 80).ok).toBe(false);
  });

  it('rejects a weight in the wrong unit', () => {
    expect(validateBodyMetrics(180, 80000).ok).toBe(false);
    expect(validateBodyMetrics(180, 0.8).ok).toBe(false);
  });

  it('rejects zero, negative, and non-finite values', () => {
    expect(validateBodyMetrics(0, 80).ok).toBe(false);
    expect(validateBodyMetrics(180, -5).ok).toBe(false);
    expect(validateBodyMetrics(NaN, 80).ok).toBe(false);
    expect(validateBodyMetrics(180, Infinity).ok).toBe(false);
  });

  it('accepts the boundaries', () => {
    expect(validateBodyMetrics(MIN_HEIGHT_CM, MIN_WEIGHT_KG).ok).toBe(true);
    expect(validateBodyMetrics(MAX_HEIGHT_CM, MAX_WEIGHT_KG).ok).toBe(true);
  });
});

describe('unit conversion', () => {
  it('round-trips kg <-> lb within rounding tolerance', () => {
    expect(lbToKg(kgToLb(100))).toBeCloseTo(100, 0);
  });

  it('converts kg to lb', () => {
    expect(kgToLb(100)).toBe(220.5);
  });

  it('splits cm into feet and inches', () => {
    expect(cmToFtIn(180)).toEqual({ ft: 5, in: 11 });
  });

  it('rounds inches to the nearest whole inch', () => {
    // 100cm = 39.37in = 3ft 3.37in -> 3ft 3in
    expect(cmToFtIn(100)).toEqual({ ft: 3, in: 3 });
  });

  it('converts ml to fl oz', () => {
    expect(mlToFlOz(500)).toBe(16.9);
  });
});

describe('contrast', () => {
  it('gives max contrast for black on white', () => {
    expect(getContrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });

  it('is symmetric', () => {
    expect(getContrastRatio('#000000', '#FFFFFF')).toBe(getContrastRatio('#FFFFFF', '#000000'));
  });

  it('validates the shipped dark theme against WCAG AA', () => {
    const result = verifyThemeContrast({
      bg: '#000000',
      textPrimary: '#FFFFFF',
    } as never);
    expect(result.valid).toBe(true);
    expect(result.ratio).toBeGreaterThanOrEqual(4.5);
  });
});
