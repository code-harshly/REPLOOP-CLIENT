import {
  FREE_TEMPLATE_LIMIT,
  PREMIUM_PLANS,
  canCreateTemplate,
  countBillableTemplates,
  expiryForPlan,
  isPremiumUser,
  nextPremiumTermStart,
  premiumStatus,
  type PremiumPlanId,
} from './premium';
import type { User, WorkoutTemplate } from '../types';

const user = (over: Partial<User> = {}): User => {
  const now = new Date().toISOString();
  return {
    id: 'u1',
    email: 'u1@example.com',
    name: 'Alex',
    dob: '1995-04-01',
    sex: 'male',
    heightCm: 180,
    weightKg: 80,
    unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
    createdAt: now,
    updatedAt: now,
    ...over,
  };
};

const tmpl = (id: string, over: Partial<WorkoutTemplate> = {}): WorkoutTemplate => {
  const now = new Date().toISOString();
  return {
    id,
    userId: 'u1',
    name: id,
    sortOrder: 0,
    exercises: [],
    createdAt: now,
    updatedAt: now,
    ...over,
  };
};

describe('isPremiumUser', () => {
  it('is false without any plan', () => {
    expect(isPremiumUser(null)).toBe(false);
    expect(isPremiumUser(undefined)).toBe(false);
    expect(isPremiumUser(user())).toBe(false);
  });

  it('honours dated expiries', () => {
    const now = new Date('2026-09-30T00:00:00.000Z');
    expect(
      isPremiumUser(user({ premiumPlan: 'monthly', premiumExpiresAt: '2026-10-30T00:00:00.000Z' }), now)
    ).toBe(true);
    expect(
      isPremiumUser(user({ premiumPlan: 'yearly', premiumExpiresAt: '2026-09-01T00:00:00.000Z' }), now)
    ).toBe(false);
    expect(isPremiumUser(user({ premiumPlan: 'monthly' }), now)).toBe(false);
  });

  it('keeps lifetime premium active without an expiry date', () => {
    expect(isPremiumUser(user({ premiumPlan: 'lifetime', premiumExpiresAt: null }))).toBe(true);
  });

  it('honours the expiry of a dated promotional Pro grant', () => {
    const now = new Date('2027-01-01T00:00:00.000Z');
    const grantedUser = user({
      premiumPlan: 'promotional',
      premiumExpiresAt: '2126-01-01T00:00:00.000Z',
    });

    expect(isPremiumUser(grantedUser, now)).toBe(true);
    expect(premiumStatus(grantedUser, now)).toMatchObject({
      state: 'active',
      planId: 'promotional',
      planLabel: 'Pro',
    });
  });
});

describe('countBillableTemplates', () => {
  it('counts own rows, skipping coach-assigned and deleted', () => {
    expect(
      countBillableTemplates([
        tmpl('a'),
        tmpl('b'),
        tmpl('c', { assignedBy: 'coach-9' }),
        tmpl('d', { deletedAt: '2026-01-01T00:00:00.000Z' }),
      ])
    ).toBe(2);
  });

  it('handles empty input', () => {
    expect(countBillableTemplates([])).toBe(0);
    expect(countBillableTemplates(null)).toBe(0);
  });
});

describe('canCreateTemplate', () => {
  it(`allows under the free limit of ${FREE_TEMPLATE_LIMIT}`, () => {
    expect(canCreateTemplate([tmpl('a'), tmpl('b')], user())).toBe(true);
  });

  it('blocks at the cap for free users', () => {
    expect(canCreateTemplate([tmpl('a'), tmpl('b'), tmpl('c')], user())).toBe(false);
  });

  it('always allows premium users', () => {
    const premium = user({
      premiumPlan: 'monthly',
      premiumExpiresAt: '2999-01-01T00:00:00.000Z',
    });
    expect(canCreateTemplate([tmpl('a'), tmpl('b'), tmpl('c'), tmpl('d')], premium)).toBe(true);
  });
});

describe('expiryForPlan', () => {
  describe('nextPremiumTermStart', () => {
    const now = new Date('2026-09-30T00:00:00.000Z');

    it('starts an advance renewal at the current plan expiry', () => {
      expect(
        nextPremiumTermStart(
          user({ premiumPlan: 'monthly', premiumExpiresAt: '2026-10-23T12:00:00.000Z' }),
          now
        )
      ).toEqual(new Date('2026-10-23T12:00:00.000Z'));
    });

    it('starts now for expired or free plans', () => {
      expect(
        nextPremiumTermStart(
          user({ premiumPlan: 'monthly', premiumExpiresAt: '2026-09-01T00:00:00.000Z' }),
          now
        )
      ).toEqual(now);
      expect(nextPremiumTermStart(user(), now)).toEqual(now);
    });
  });

  it('adds a month / year from the start date', () => {
    const from = new Date('2026-09-30T00:00:00.000Z');
    expect(expiryForPlan('monthly', from)).toBe('2026-10-30T00:00:00.000Z');
    expect(expiryForPlan('yearly', from)).toBe('2027-09-30T00:00:00.000Z');
  });
});

describe('PREMIUM_PLANS', () => {
  it('lists the two INR plans', () => {
    expect(PREMIUM_PLANS.map((p) => p.id)).toEqual(['monthly', 'yearly']);
    const prices = Object.fromEntries(PREMIUM_PLANS.map((p) => [p.id, p.price]));
    expect(prices).toMatchObject({ monthly: '₹200', yearly: '₹2,000' });
  });

  it('keeps lifetime access separate from recurring subscription plans', () => {
    const lifetimePlan: PremiumPlanId = 'lifetime';
    expect(lifetimePlan).toBe('lifetime');
    expect(PREMIUM_PLANS.map((p) => p.id)).toEqual(['monthly', 'yearly']);
  });
});

describe('premiumStatus', () => {
  const now = new Date('2026-09-30T00:00:00.000Z');

  it('reads free with no plan', () => {
    expect(premiumStatus(null, now)).toEqual({
      state: 'free', planId: null, planLabel: null, daysLeft: null, expiresAt: null,
    });
    expect(premiumStatus(user(), now).state).toBe('free');
  });

  it('reads active monthly with rounded-up days left', () => {
    const s = premiumStatus(
      user({ premiumPlan: 'monthly', premiumExpiresAt: '2026-10-23T12:00:00.000Z' }),
      now
    );
    expect(s.state).toBe('active');
    expect(s.planLabel).toBe('Monthly');
    expect(s.daysLeft).toBe(24);
    expect(s.expiresAt).toBe('2026-10-23T12:00:00.000Z');
  });

  it('reads lifetime access as active without an expiry date', () => {
    expect(premiumStatus(user({ premiumPlan: 'lifetime', premiumExpiresAt: null }), now)).toEqual({
      state: 'active',
      planId: 'lifetime',
      planLabel: 'Lifetime',
      daysLeft: null,
      expiresAt: null,
    });
  });

  it('reads past expiry as expired, keeping the old plan label', () => {
    const s = premiumStatus(
      user({ premiumPlan: 'yearly', premiumExpiresAt: '2026-09-01T00:00:00.000Z' }),
      now
    );
    expect(s).toEqual({
      state: 'expired', planId: 'yearly', planLabel: 'Yearly', daysLeft: null,
      expiresAt: '2026-09-01T00:00:00.000Z',
    });
  });

  it('treats expiry exactly now as expired', () => {
    const s = premiumStatus(
      user({ premiumPlan: 'monthly', premiumExpiresAt: '2026-09-30T00:00:00.000Z' }),
      now
    );
    expect(s.state).toBe('expired');
  });

  it('fails closed on unknown plan ids', () => {
    expect(premiumStatus(user({ premiumPlan: 'trial' as any }), now).state).toBe('free');
  });
});
