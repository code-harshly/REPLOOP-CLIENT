import { getPlanPricing, validatePromoCode } from './pricing';

describe('paywall promo codes', () => {
  it('accepts only the secret code without exposing it in the validation result text', () => {
    expect(validatePromoCode('harsh')).toEqual({
      valid: true,
      normalizedCode: 'HARSH',
      trialDays: 7,
    });

    const invalidCode = validatePromoCode('OTHER');
    expect(invalidCode.valid).toBe(false);
    expect(invalidCode.error).toBe('Invalid promo code.');
  });

  it('unlocks a 7-day trial only when the valid code is applied', () => {
    expect(getPlanPricing('annual', 'INR', 'harsh').hasFreeTrial).toBe(true);
    expect(getPlanPricing('annual', 'INR', 'OTHER').hasFreeTrial).toBe(false);
  });
});
