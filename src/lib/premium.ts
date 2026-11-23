import type { User, WorkoutTemplate } from '../types';

/** Free tier: at most this many own (non-coach-assigned) templates. */
export const FREE_TEMPLATE_LIMIT = 3;

export type PremiumPlanId = 'monthly' | 'yearly' | 'lifetime';

export interface PremiumPlan {
  id: PremiumPlanId;
  label: string;
  price: string;
  detail: string;
  /** Null = never expires. */
  months: number | null;
}

export const PREMIUM_PLANS: PremiumPlan[] = [
  { id: 'monthly', label: '1 Month', price: '₹200', detail: 'Billed every month', months: 1 },
  { id: 'yearly', label: '1 Year', price: '₹2,000', detail: 'Billed every year', months: 12 },
  { id: 'lifetime', label: 'Lifetime', price: '₹5,000', detail: 'Pay once, yours forever', months: null },
];

/** Active subscription? Lifetime never expires, dated plans need a future expiry. */
export function isPremiumUser(user: User | null | undefined, now: Date = new Date()): boolean {
  if (!user || !user.premiumPlan) return false;
  if (user.premiumPlan === 'lifetime') return true;
  if (!user.premiumExpiresAt) return false;
  return new Date(user.premiumExpiresAt).getTime() > now.getTime();
}

export type PremiumState = 'active' | 'expired' | 'free';

export interface PremiumStatus {
  state: PremiumState;
  planId: PremiumPlanId | null;
  /** Monthly / Yearly / Lifetime — kept for expired plans too, null when free. */
  planLabel: string | null;
  /** Whole days left, rounded up; null for lifetime, free, and expired. */
  daysLeft: number | null;
  expiresAt: string | null;
}

const PLAN_SHORT_LABELS: Record<PremiumPlanId, string> = {
  monthly: 'Monthly',
  yearly: 'Yearly',
  lifetime: 'Lifetime',
};

function knownPlanId(plan: string | null | undefined): PremiumPlanId | null {
  return plan === 'monthly' || plan === 'yearly' || plan === 'lifetime' ? plan : null;
}

/**
 * Single status readout for badge, menu, and sheet so the three surfaces
 * can never disagree. Unknown/missing plans read as free.
 */
export function premiumStatus(
  user: Pick<User, 'premiumPlan' | 'premiumExpiresAt'> | null | undefined,
  now: Date = new Date()
): PremiumStatus {
  const planId = knownPlanId(user?.premiumPlan ?? null);
  if (!planId) {
    return { state: 'free', planId: null, planLabel: null, daysLeft: null, expiresAt: null };
  }
  if (planId === 'lifetime') {
    return { state: 'active', planId, planLabel: PLAN_SHORT_LABELS[planId], daysLeft: null, expiresAt: null };
  }
  const expiresAt = user?.premiumExpiresAt ?? null;
  if (expiresAt && new Date(expiresAt).getTime() > now.getTime()) {
    const daysLeft = Math.max(
      1,
      Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 86400000)
    );
    return { state: 'active', planId, planLabel: PLAN_SHORT_LABELS[planId], daysLeft, expiresAt };
  }
  return { state: 'expired', planId, planLabel: PLAN_SHORT_LABELS[planId], daysLeft: null, expiresAt };
}

/**
 * Templates counting toward the free cap: own rows only. Coach-assigned
 * programs and soft-deleted rows never count (seeds do — they're yours).
 */
export function countBillableTemplates(templates: WorkoutTemplate[] | undefined | null): number {
  return (templates || []).filter((t) => !t.deletedAt && !t.assignedBy).length;
}

/** May this user add (create or import) another template right now? */
export function canCreateTemplate(
  templates: WorkoutTemplate[] | undefined | null,
  user: User | null | undefined,
  now: Date = new Date()
): boolean {
  return isPremiumUser(user, now) || countBillableTemplates(templates) < FREE_TEMPLATE_LIMIT;
}

/** Expiry ISO for a new subscription, or null for lifetime. */
export function expiryForPlan(planId: PremiumPlanId, from: Date = new Date()): string | null {
  const plan = PREMIUM_PLANS.find((p) => p.id === planId);
  if (!plan || plan.months == null) return null;
  const d = new Date(from);
  d.setMonth(d.getMonth() + plan.months);
  return d.toISOString();
}

/** Start an advance renewal when the current dated plan is still active. */
export function nextPremiumTermStart(
  user: Pick<User, 'premiumPlan' | 'premiumExpiresAt'> | null | undefined,
  from: Date = new Date()
): Date {
  const status = premiumStatus(user, from);
  if (status.state === 'active' && status.planId !== 'lifetime' && status.expiresAt) {
    return new Date(status.expiresAt);
  }
  return from;
}

// ── Coach membership tiers (client seats) ──────────────────────
// Free: up to 3 active clients. Standard (4–5 clients): ₹2,000/month or
// ₹20,000/year. Pro (6+ clients): ₹5,000/month or ₹50,000/year.

/** Free tier: at most this many active clients without paying. */
export const COACH_FREE_CLIENT_LIMIT = 3;
/** Standard tier ceiling: past this many active clients Pro is required. */
export const COACH_STANDARD_CLIENT_LIMIT = 5;

export type CoachPlanId = 'standard_monthly' | 'standard_yearly' | 'pro_monthly' | 'pro_yearly';

export type CoachTier = 'free' | 'standard' | 'pro';

export interface CoachPlan {
  id: CoachPlanId;
  tier: Exclude<CoachTier, 'free'>;
  label: string;
  price: string;
  detail: string;
  /** Plan length in months (billing stub — real Play Billing later). */
  months: number;
  /** Max active clients, or null for unlimited. */
  maxClients: number | null;
}

export const COACH_PLANS: CoachPlan[] = [
  { id: 'standard_monthly', tier: 'standard', label: 'Standard · Monthly', price: '₹2,000', detail: 'Up to 5 clients · billed every month', months: 1, maxClients: COACH_STANDARD_CLIENT_LIMIT },
  { id: 'standard_yearly', tier: 'standard', label: 'Standard · Yearly', price: '₹20,000', detail: 'Up to 5 clients · billed every year', months: 12, maxClients: COACH_STANDARD_CLIENT_LIMIT },
  { id: 'pro_monthly', tier: 'pro', label: 'Pro · Monthly', price: '₹5,000', detail: 'Unlimited clients · billed every month', months: 1, maxClients: null },
  { id: 'pro_yearly', tier: 'pro', label: 'Pro · Yearly', price: '₹50,000', detail: 'Unlimited clients · billed every year', months: 12, maxClients: null },
];

/** Tier a plan id belongs to (unknown ids count as free). */
export function coachTierForPlan(planId: string | null | undefined): CoachTier {
  const plan = COACH_PLANS.find((p) => p.id === planId);
  return plan ? plan.tier : 'free';
}

/** Unexpired plan id on the coach's profile, or null for free/expired. */
export function activeCoachPlanId(
  user: Pick<User, 'premiumPlan' | 'premiumExpiresAt'> | null | undefined,
  now: Date = new Date()
): CoachPlanId | null {
  if (!user || !user.premiumPlan) return null;
  if (!COACH_PLANS.some((p) => p.id === (user.premiumPlan as string))) return null;
  if (!user.premiumExpiresAt) return null;
  if (new Date(user.premiumExpiresAt).getTime() <= now.getTime()) return null;
  return user.premiumPlan as CoachPlanId;
}

/**
 * Max active clients the given plan allows: null plan id = free tier,
 * null maxClients = unlimited (Pro). Unknown ids fail closed to free.
 */
export function maxClientsForPlan(planId: CoachPlanId | null): number | null {
  if (!planId) return COACH_FREE_CLIENT_LIMIT;
  const plan = COACH_PLANS.find((p) => p.id === planId);
  if (!plan) return COACH_FREE_CLIENT_LIMIT;
  return plan.maxClients;
}

/**
 * May this coach take one more active client right now? Taking means the
 * resulting count (active + 1): 1–3 always free, 4–5 needs Standard, 6+
 * needs Pro. Existing clients are never revoked — only new adds are gated.
 */
export function canCoachTakeClient(
  activeCount: number,
  user: Pick<User, 'premiumPlan' | 'premiumExpiresAt'> | null | undefined,
  now: Date = new Date()
): { ok: true } | { ok: false; need: Exclude<CoachTier, 'free'> } {
  const resulting = Math.max(0, activeCount) + 1;
  const allowed = maxClientsForPlan(activeCoachPlanId(user, now));
  if (allowed === null || resulting <= allowed) return { ok: true };
  return { ok: false, need: resulting <= COACH_STANDARD_CLIENT_LIMIT ? 'standard' : 'pro' };
}

/** Expiry ISO for a new coach plan. */
export function expiryForCoachPlan(planId: CoachPlanId, from: Date = new Date()): string | null {
  const plan = COACH_PLANS.find((p) => p.id === planId);
  if (!plan) return null;
  const d = new Date(from);
  d.setMonth(d.getMonth() + plan.months);
  return d.toISOString();
}
