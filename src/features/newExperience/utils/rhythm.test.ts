import {
  buildCoachSummary,
  canAdvanceOnboardingStep,
  DEFAULT_ANSWERS,
} from './rhythm';

describe('onboarding sex selection', () => {
  it('defaults to Male and allows advancing from the weight step', () => {
    expect(DEFAULT_ANSWERS.sex).toBe('male');
    expect(canAdvanceOnboardingStep(0, DEFAULT_ANSWERS)).toBe(true);
    expect(canAdvanceOnboardingStep(0, { ...DEFAULT_ANSWERS, sex: 'male' })).toBe(true);
    expect(canAdvanceOnboardingStep(0, { ...DEFAULT_ANSWERS, sex: 'female' })).toBe(true);
    expect(canAdvanceOnboardingStep(1, DEFAULT_ANSWERS)).toBe(false);
  });

  it('does not preview calorie targets when sex is explicitly unset', () => {
    expect(buildCoachSummary({ ...DEFAULT_ANSWERS, sex: null })).toMatchObject({
      calories: null,
      proteinGrams: null,
    });
  });

  it('uses the selected sex in the Mifflin-St Jeor preview', () => {
    const male = buildCoachSummary({ ...DEFAULT_ANSWERS, sex: 'male' });
    const female = buildCoachSummary({ ...DEFAULT_ANSWERS, sex: 'female' });

    expect(male.calories).not.toBeNull();
    expect(female.calories).not.toBeNull();
    expect(male.calories! - female.calories!).toBe(250);
  });
});
