import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Card } from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { localDb } from '../../db/localDb';
import { Crown, Check, Dumbbell, UtensilsCrossed, Quote, Infinity as InfinityIcon } from 'lucide-react-native';
import {
  FREE_TEMPLATE_LIMIT,
  PREMIUM_PLANS,
  expiryForPlan,
  premiumStatus,
  type PremiumPlanId,
} from '../../lib/premium';

interface PremiumSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Paywall (stub billing): shows the three INR plans and activates the
 * chosen one locally. Real Play Billing plugs in later behind the same
 * onChoose boundary without touching gating logic.
 */
export const PremiumSheet: React.FC<PremiumSheetProps> = ({ isOpen, onClose }) => {
  const { tokens } = useTheme();
  const [busyId, setBusyId] = useState<PremiumPlanId | null>(null);
  const user = localDb.getUser();
  const status = premiumStatus(user);
  const active = status.state === 'active';

  const statusLine =
    status.state !== 'active'
      ? null
      : status.daysLeft == null || !status.expiresAt
        ? `${status.planLabel} plan · never expires`
        : `${status.planLabel} plan · ${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'} left · expires ${new Date(status.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;

  const handleChoose = (planId: PremiumPlanId) => {
    if (!user || busyId) return;
    setBusyId(planId);
    try {
      const now = new Date().toISOString();
      // setUser enqueues the mutation — it syncs on the next background
      // trigger, so no immediate sync call is needed here.
      localDb.setUser({
        ...user,
        premiumPlan: planId,
        premiumExpiresAt: expiryForPlan(planId),
        updatedAt: now,
      });
    } finally {
      setBusyId(null);
      onClose();
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Go Premium"
      size="md"
    >
      <View style={styles.content}>
        {status.state === 'expired' ? (
          <View style={[styles.expiredBanner, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive }]}>
            <Text style={[styles.expiredText, { color: tokens.destructive }]}>
              Your {status.planLabel} plan expired — pick a plan below to renew.
            </Text>
          </View>
        ) : null}
        <View style={[styles.hero, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
          <View style={[styles.crownWrap, { backgroundColor: `${tokens.premium ?? tokens.accent}1A`, borderColor: `${tokens.premium ?? tokens.accent}44` }]}>
            <Crown size={28} color={tokens.premium ?? tokens.accent} />
          </View>
          <Text style={[styles.heroTitle, { color: tokens.textPrimary }]}>
            {active ? 'Premium active' : 'Unlock the full Explore shelf'}
          </Text>
          <Text style={[styles.heroSubtitle, { color: tokens.textSecondary }]}>
            {active && statusLine
              ? statusLine
              : active
                ? 'Unlimited templates, all premium workouts and meals.'
                : `Free holds ${FREE_TEMPLATE_LIMIT} templates. Premium unlocks Golden Era, Pro meals, quote library packs + unlimited saves.`}
          </Text>
          {!active && (
            <View style={styles.benefits}>
              {[
                { icon: <Dumbbell size={13} color={tokens.premium ?? tokens.accent} />, label: 'Golden Era Arnold Split + all future packs' },
                { icon: <UtensilsCrossed size={13} color={tokens.premium ?? tokens.accent} />, label: 'Premium programs: workout bundles + full-day meal plans' },
                { icon: <Quote size={13} color={tokens.premium ?? tokens.accent} />, label: 'Quote library: Gita, Bible + Stoic packs in your rotation' },
                { icon: <InfinityIcon size={13} color={tokens.premium ?? tokens.accent} />, label: 'Unlimited templates & meal saves' },
              ].map((b) => (
                <View key={b.label} style={styles.benefitRow}>
                  {b.icon}
                  <Text style={[styles.benefitText, { color: tokens.textPrimary }]}>{b.label}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {PREMIUM_PLANS.map((plan) => {
          const isCurrent = user?.premiumPlan === plan.id && active;
          const popular = plan.id === 'yearly' && !active;
          return (
            <View key={plan.id} style={{ gap: 0 }}>
              {popular && (
                <View style={[styles.popularTag, { backgroundColor: tokens.premium ?? tokens.accent }]}>
                  <Text style={styles.popularText}>MOST POPULAR</Text>
                </View>
              )}
              <Card style={[styles.planCard, popular ? { borderColor: tokens.premium ?? tokens.accent, borderWidth: 1.5 } : null]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.planLabel, { color: tokens.textPrimary }]}>
                    {plan.label}
                  </Text>
                  <Text style={[styles.planDetail, { color: tokens.textSecondary }]}>
                    {plan.detail}
                  </Text>
                </View>
                <Text style={[styles.planPrice, { color: tokens.textPrimary }]}>
                  {plan.price}
                </Text>
                <Button
                  size="sm"
                  variant={isCurrent ? 'secondary' : 'primary'}
                  disabled={!!busyId || isCurrent}
                  onPress={() => handleChoose(plan.id)}
                  icon={isCurrent ? <Check size={14} color={tokens.textPrimary} /> : undefined}
                >
                  {isCurrent ? 'Active' : busyId === plan.id ? '…' : 'Choose'}
                </Button>
              </Card>
            </View>
          );
        })}

        <Pressable onPress={onClose} accessibilityLabel="Close premium">
          <Text style={[styles.testNote, { color: tokens.textSecondary }]}>
            Test mode — choosing a plan activates it instantly. Real billing coming soon.
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  hero: {
    alignItems: 'center',
    padding: SPACING.xl,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  crownWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefits: {
    gap: 8,
    marginTop: 4,
    alignSelf: 'stretch',
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  benefitText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  popularTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    marginLeft: 8,
    marginBottom: -2,
  },
  popularText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#000000',
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  planLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  planDetail: {
    fontSize: 11,
    marginTop: 2,
  },
  planPrice: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  testNote: {
    fontSize: 11,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: SPACING.sm,
  },
  expiredBanner: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  expiredText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    textAlign: 'center',
  },
});
