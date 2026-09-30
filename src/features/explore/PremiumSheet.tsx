import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Card } from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { localDb } from '../../db/localDb';
import { Crown, Check } from 'lucide-react-native';
import {
  FREE_TEMPLATE_LIMIT,
  PREMIUM_PLANS,
  expiryForPlan,
  isPremiumUser,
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
  const active = isPremiumUser(user);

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
        <View style={[styles.hero, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
          <Crown size={28} color={tokens.premium ?? tokens.accent} />
          <Text style={[styles.heroTitle, { color: tokens.textPrimary }]}>
            {active ? 'Premium active' : 'Unlock unlimited templates'}
          </Text>
          <Text style={[styles.heroSubtitle, { color: tokens.textSecondary }]}>
            {active
              ? 'You can create as many templates as you like.'
              : `Free plans hold ${FREE_TEMPLATE_LIMIT} templates. Premium removes the limit plus unlocks premium workout packs.`}
          </Text>
        </View>

        {PREMIUM_PLANS.map((plan) => {
          const isCurrent = user?.premiumPlan === plan.id && active;
          return (
            <Card key={plan.id} style={styles.planCard}>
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
});
