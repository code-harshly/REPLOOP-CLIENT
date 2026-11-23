export type BillingCycle = 'annual' | 'monthly';
export type CurrencyCode = 'USD' | 'INR';

export interface CurrencyConfig {
  code: CurrencyCode;
  label: string;
  symbol: string;
  annualAmount: number;
  monthlyAmount: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  USD: {
    code: 'USD',
    label: 'USD ($)',
    symbol: '$',
    annualAmount: 29.99,
    monthlyAmount: 2.99,
  },
  INR: {
    code: 'INR',
    label: 'INR (₹)',
    symbol: '₹',
    annualAmount: 2000,
    monthlyAmount: 200,
  },
};

const VALID_PROMO_CODES: Record<string, { code: string; trialDays: number }> = {
  HARSH: { code: 'HARSH', trialDays: 7 },
};

export interface PromoValidationResult {
  valid: boolean;
  normalizedCode: string;
  trialDays: number;
  error?: string;
}

export function validatePromoCode(rawCode: string): PromoValidationResult {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return {
      valid: false,
      normalizedCode: '',
      trialDays: 0,
      error: 'Please enter a promo code.',
    };
  }

  const match = VALID_PROMO_CODES[normalized];
  if (!match) {
    return {
      valid: false,
      normalizedCode: normalized,
      trialDays: 0,
      error: 'Invalid promo code.',
    };
  }

  return {
    valid: true,
    normalizedCode: match.code,
    trialDays: match.trialDays,
  };
}

export interface PlanPricing {
  billingCycle: BillingCycle;
  currency: CurrencyCode;
  formattedPrice: string;
  unitLabel: '/Year' | '/Month';
  formattedAnnualPrice: string;
  formattedMonthlyPrice: string;
  savingsPercent: number;
  hasFreeTrial: boolean;
  trialDays: number;
  appliedPromoCode: string | null;
  ctaLabel: string;
}

export function detectDefaultCurrency(locale?: string, timeZone?: string): CurrencyCode {
  const resolvedLocale =
    locale ??
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().locale : 'en-US');
  const resolvedTimeZone =
    timeZone ??
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '');

  if (
    /[-_]IN\b/i.test(resolvedLocale) ||
    resolvedTimeZone === 'Asia/Kolkata' ||
    resolvedTimeZone === 'Asia/Calcutta'
  ) {
    return 'INR';
  }
  return 'USD';
}

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  if (currency === 'INR') {
    const formatted = new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 0,
    }).format(amount);
    return `₹${formatted}`;
  }
  return `$${amount.toFixed(2)}`;
}

export function getPlanPricing(
  billingCycle: BillingCycle,
  currency: CurrencyCode,
  appliedPromoCode?: string | null,
): PlanPricing {
  const cfg = CURRENCIES[currency];
  const isAnnual = billingCycle === 'annual';
  const formattedAnnualPrice = formatCurrencyAmount(cfg.annualAmount, currency);
  const formattedMonthlyPrice = formatCurrencyAmount(cfg.monthlyAmount, currency);
  const formattedPrice = isAnnual ? formattedAnnualPrice : formattedMonthlyPrice;
  const unitLabel = isAnnual ? '/Year' : '/Month';

  const promoResult = appliedPromoCode ? validatePromoCode(appliedPromoCode) : null;
  const hasFreeTrial = Boolean(promoResult?.valid);
  const trialDays = hasFreeTrial ? (promoResult?.trialDays ?? 7) : 0;

  return {
    billingCycle,
    currency,
    formattedPrice,
    unitLabel,
    formattedAnnualPrice,
    formattedMonthlyPrice,
    savingsPercent: 17,
    hasFreeTrial,
    trialDays,
    appliedPromoCode: hasFreeTrial ? promoResult!.normalizedCode : null,
    ctaLabel: hasFreeTrial ? `Start ${trialDays}-day free trial` : `Subscribe · ${formattedPrice}${unitLabel}`,
  };
}

export interface TrialMilestone {
  dayLabel: string;
  title: string;
  detail: string;
}

export function getTrialMilestones(
  billingCycle: BillingCycle,
  currency: CurrencyCode,
  referenceDate: Date = new Date('2026-11-17T12:00:00Z'),
  appliedPromoCode?: string | null,
): TrialMilestone[] {
  const pricing = getPlanPricing(billingCycle, currency, appliedPromoCode);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

  if (!pricing.hasFreeTrial) {
    const nextRenewal = new Date(
      referenceDate.getTime() + (billingCycle === 'annual' ? 365 : 30) * 24 * 60 * 60 * 1000,
    );
    return [
      {
        dayLabel: 'Today',
        title: 'Immediate subscription',
        detail: `${pricing.formattedPrice}${pricing.unitLabel} billed today. No free trial without a promo code.`,
      },
      {
        dayLabel: fmt(nextRenewal),
        title: 'Next renewal',
        detail: 'Automatically renews unless canceled beforehand.',
      },
    ];
  }

  const reminderDate = new Date(referenceDate.getTime() + 6 * 24 * 60 * 60 * 1000);
  const chargeDate = new Date(referenceDate.getTime() + 7 * 24 * 60 * 60 * 1000);

  const chargeDetail =
    billingCycle === 'annual'
      ? `${pricing.formattedAnnualPrice} billed yearly. Cancel anytime before renewal.`
      : `${pricing.formattedMonthlyPrice} billed monthly. Cancel anytime before renewal.`;

  return [
    {
      dayLabel: 'Today',
      title: 'Instant full access',
      detail: 'Unlock AI workout diagnostics, macro tracking, and overload analytics for free.',
    },
    {
      dayLabel: fmt(reminderDate),
      title: 'Trial reminder',
      detail: 'Receive a notification 24 hours before your 7-day trial ends.',
    },
    {
      dayLabel: fmt(chargeDate),
      title: 'Subscription begins',
      detail: chargeDetail,
    },
  ];
}
