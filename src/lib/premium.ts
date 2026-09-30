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
