import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING } from '../../theme/spacing';
import { Button } from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { localDb } from '../../db/localDb';
import { Crown, Check, Dumbbell, Quote, Infinity as InfinityIcon, Sparkles, Zap } from 'lucide-react-native';
import {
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
      size="lg"
      sideMargin={12}
    >
      <View style={styles.content}>
        {status.state === 'expired' ? (
          <View style={[styles.expiredBanner, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive }]}>
            <View style={[styles.expiredIcon, { backgroundColor: `${tokens.destructive}18` }]}>
              <Crown size={16} color={tokens.destructive} />
            </View>
            <Text style={[styles.expiredText, { color: tokens.destructive }]}>
              Your {status.planLabel} plan expired — pick a plan below to renew.
            </Text>
          </View>
        ) : null}
        <View style={styles.hero}>
          <View style={styles.heroArtOne} />
          <View style={styles.heroArtTwo} />
          <View style={styles.heroTopline}>
            <View style={styles.brandPill}>
              <Zap size={11} color="#151515" fill="#151515" />
              <Text style={styles.brandText}>PREMIUM MODE</Text>
            </View>
            <View style={styles.crownWrap}>
              <Crown size={23} color="#D7FF3F" />
            </View>
          </View>
          <Text style={styles.heroTitle}>
            {active ? 'YOU’RE IN.' : 'GO BEYOND\nTHE BASIC.'}
          </Text>
          <Text style={styles.heroSubtitle}>
            {active && statusLine
              ? statusLine
              : active
                ? 'Your premium toolkit is ready whenever you are.'
                : 'Big goals deserve the full toolkit.'}
          </Text>
        </View>

        {!active && (
          <View style={styles.benefitStrip}>
            {[
              { icon: <Dumbbell size={15} color="#D7FF3F" />, label: 'PRO\nPROGRAMS' },
              { icon: <Quote size={15} color="#D7FF3F" />, label: 'FRESH\nINSPIRATION' },
              { icon: <InfinityIcon size={17} color="#D7FF3F" />, label: 'NO SAVE\nLIMITS' },
            ].map((b) => (
              <View key={b.label} style={[styles.benefitTile, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                {b.icon}
                <Text style={[styles.benefitText, { color: tokens.textPrimary }]}>{b.label}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>PICK YOUR POWER-UP</Text>
          <Text style={[styles.sectionHint, { color: tokens.textSecondary }]}>One tap to unlock</Text>
        </View>
        {PREMIUM_PLANS.map((plan) => {
          const isCurrent = user?.premiumPlan === plan.id && active;
          const popular = plan.id === 'yearly' && !active;
          return (
            <View key={plan.id} style={{ gap: 0 }}>
              {popular && (
                <View style={styles.popularTag}>
                  <Sparkles size={10} color="#151515" />
                  <Text style={styles.popularText}>BEST VALUE · SAVE 17%</Text>
                </View>
              )}
              <View
                style={[
                  styles.planCard,
                  {
                    backgroundColor: popular ? '#D7FF3F' : tokens.surfaceElevated,
                    borderColor: popular ? '#D7FF3F' : tokens.border,
                  },
                  isCurrent && { borderColor: tokens.success, backgroundColor: tokens.surfaceElevated },
                ]}
              >
                <View style={styles.planInfo}>
                  <Text style={[styles.planLabel, { color: popular ? '#151515' : tokens.textPrimary }]}>{plan.label}</Text>
                  <Text style={[styles.planDetail, { color: popular ? '#424A20' : tokens.textSecondary }]}>{plan.detail}</Text>
                </View>
                <Text style={[styles.planPrice, { color: popular ? '#151515' : tokens.textPrimary }]}>{plan.price}</Text>
                <Button
                  size="sm"
                  variant={isCurrent ? 'secondary' : 'primary'}
                  style={popular && !isCurrent ? styles.featuredButton : undefined}
                  textColor={popular && !isCurrent ? '#D7FF3F' : undefined}
                  disabled={!!busyId || isCurrent}
                  onPress={() => handleChoose(plan.id)}
                  icon={isCurrent ? <Check size={14} color={tokens.textPrimary} /> : undefined}
                >
                  {isCurrent ? 'Active' : busyId === plan.id ? '…' : 'UNLOCK'}
                </Button>
              </View>
            </View>
          );
        })}

        <Pressable onPress={onClose} accessibilityLabel="Close premium">
          <View style={[styles.testNote, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
            <Text style={[styles.testNoteTitle, { color: tokens.textPrimary }]}>Preview pricing</Text>
            <Text style={[styles.testNoteText, { color: tokens.textSecondary }]}>
              Test mode — choosing a plan activates it instantly. Real billing coming soon.
            </Text>
          </View>
        </Pressable>
      </View>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: 11,
    paddingHorizontal: 4,
    paddingBottom: SPACING.md,
  },
  hero: {
    backgroundColor: '#101114',
    padding: 18,
    minHeight: 188,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#34363A',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  heroArtOne: {
    position: 'absolute',
    width: 156,
    height: 156,
    borderRadius: 78,
    right: -42,
    top: 48,
    borderWidth: 1,
    borderColor: '#D7FF3F55',
    backgroundColor: '#D7FF3F12',
  },
  heroArtTwo: {
    position: 'absolute',
    width: 106,
    height: 106,
    borderRadius: 53,
    right: -16,
    top: 73,
    borderWidth: 1,
    borderColor: '#D7FF3F88',
    backgroundColor: '#D7FF3F0A',
  },
  heroTopline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#D7FF3F',
  },
  brandText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
    color: '#151515',
  },
  crownWrap: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D7FF3F1A',
    borderWidth: 1,
    borderColor: '#D7FF3F66',
  },
  benefitStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  benefitTile: {
    flex: 1,
    minHeight: 70,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  benefitText: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.7,
    textAlign: 'center',
    lineHeight: 11,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 3,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  sectionHint: {
    fontSize: 10,
  },
  popularTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    marginLeft: 14,
    marginBottom: -1,
    backgroundColor: '#D7FF3F',
  },
  popularText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: '#151515',
  },
  heroTitle: {
    fontSize: 31,
    fontWeight: '900',
    letterSpacing: -0.9,
    lineHeight: 32,
    maxWidth: '78%',
    color: '#F7F7F5',
  },
  heroSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    color: '#B8BAC0',
    maxWidth: '75%',
    marginTop: 2,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    minHeight: 68,
  },
  featuredButton: {
    backgroundColor: '#151515',
    borderColor: '#151515',
  },
  planInfo: {
    flex: 1,
  },
  planLabel: {
    fontSize: 14,
    fontWeight: '900',
  },
  planDetail: {
    fontSize: 10,
    marginTop: 4,
  },
  planPrice: {
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  testNote: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlign: 'center',
  },
  testNoteTitle: {
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 3,
  },
  testNoteText: {
    fontSize: 10,
    lineHeight: 15,
  },
  expiredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  expiredIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expiredText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    flex: 1,
  },
});
