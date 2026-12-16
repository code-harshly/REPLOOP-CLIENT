import React, { useState } from 'react';
import {
  Platform,
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  CheckCircle2,
  Dumbbell,
  Flame,
  Star,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react-native';
import { BillingCycle, CurrencyCode, getPlanPricing } from './pricing';
import { ActiveModalType, PaywallModals } from './PaywallModals';
import { getPaywallPalette, PaywallTheme } from './theme';

interface PaywallScreenProps {
  theme: PaywallTheme;
  billingCycle: BillingCycle;
  currency: CurrencyCode;
  appliedPromoCode: string | null;
  isSubscribed: boolean;
  canUpgradePlan: boolean;
  onToggleBillingCycle: (cycle: BillingCycle) => void;
  onApplyPromoCode: (code: string) => void;
  onRemovePromoCode: () => void;
  onDismiss: () => void;
  onActivateSubscription: () => void;
  onRestorePurchases?: () => void;
  purchaseBusy?: boolean;
  restoreBusy?: boolean;
}

const FEATURES = [
  { id: 'diagnostics', label: 'AI workout & plateau diagnostics', icon: 'dumbbell' as const },
  { id: 'overload', label: 'Progressive overload & PR analytics', icon: 'trend' as const },
  { id: 'macros', label: 'Smart macro & calorie tracking', icon: 'flame' as const },
  { id: 'splits', label: 'Creator workout splits & routines', icon: 'star' as const },
];

function FeatureIcon({ kind }: { kind: (typeof FEATURES)[number]['icon'] }) {
  if (kind === 'dumbbell') {
    return <Dumbbell size={14} color="#90e0ef" />;
  }
  if (kind === 'trend') {
    return <TrendingUp size={14} color="#90e0ef" />;
  }
  if (kind === 'flame') {
    return <Flame size={14} color="#90e0ef" />;
  }
  return <Star size={14} color="#90e0ef" fill="rgba(144,224,239,0.3)" />;
}

function AmbientBackground({
  baseColor,
  bottomColor,
}: {
  baseColor: string;
  bottomColor: string;
}) {
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      preserveAspectRatio="none"
    >
      <Defs>
        <RadialGradient id="upperLeftGlow" cx="0%" cy="0%" rx="82%" ry="70%">
          <Stop offset="0%" stopColor="#00b4d8" stopOpacity="0.34" />
          <Stop offset="38%" stopColor="#0096c7" stopOpacity="0.17" />
          <Stop offset="100%" stopColor={baseColor} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="lowerRightGlow" cx="100%" cy="100%" rx="78%" ry="72%">
          <Stop offset="0%" stopColor="#00b4d8" stopOpacity="0.28" />
          <Stop offset="42%" stopColor="#0077b6" stopOpacity="0.13" />
          <Stop offset="100%" stopColor={baseColor} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id="heroBottomFade" x1="0%" y1="78%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={baseColor} stopOpacity="0" />
          <Stop offset="100%" stopColor={bottomColor} stopOpacity="1" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={baseColor} />
      <Rect width="100%" height="100%" fill="url(#upperLeftGlow)" />
      <Rect width="100%" height="100%" fill="url(#lowerRightGlow)" />
      <Rect width="100%" height="100%" fill="url(#heroBottomFade)" />
    </Svg>
  );
}

export const PaywallScreen: React.FC<PaywallScreenProps> = ({
  theme,
  billingCycle,
  currency,
  appliedPromoCode,
  isSubscribed,
  canUpgradePlan,
  onToggleBillingCycle,
  onApplyPromoCode,
  onRemovePromoCode,
  onDismiss,
  onActivateSubscription,
  onRestorePurchases,
  purchaseBusy = false,
  restoreBusy = false,
}) => {
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [showUpgradeOptions, setShowUpgradeOptions] = useState(false);
  const isAnnual = billingCycle === 'annual';
  const pricing = getPlanPricing(billingCycle, currency, appliedPromoCode);
  const palette = getPaywallPalette(theme);

  if (isSubscribed && !showUpgradeOptions) {
    const successBg = palette.sheetBg;
    const successText = theme === 'dark' ? '#FFFFFF' : '#0F172A';
    const successMuted = theme === 'dark' ? '#CBD5E1' : '#475569';
    return (
      <View style={[styles.stateRoot, { backgroundColor: successBg }]}>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        <AmbientBackground baseColor={successBg} bottomColor={successBg} />
        <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.stateSafeArea}>
          <View style={styles.stateContent}>
            <View style={styles.successCircle}>
              <CheckCircle2 size={32} color={palette.primary} />
            </View>
            <View
              style={[
                styles.brandBadge,
                { backgroundColor: palette.badgeBg, borderColor: palette.badgeBorder },
              ]}
            >
              <Text style={[styles.brandBold, { color: palette.badgeText }]}>REPLOOP PRO</Text>
            </View>
            <Text style={[styles.stateTitle, { color: successText }]}>
              REPLOOP PRO is active
            </Text>
            <Text style={[styles.stateSub, { color: successMuted }]}>
              Your membership is active. Ready to log your next session.
            </Text>
            <Pressable
              onPress={onDismiss}
              accessibilityRole="button"
              style={({ pressed }) => [styles.ctaButton, styles.stateBtn, pressed && styles.pressed]}
            >
              <Text style={styles.ctaText}>Continue</Text>
            </Pressable>
            {canUpgradePlan ? (
              <Pressable
                onPress={() => setShowUpgradeOptions(true)}
                accessibilityRole="button"
                accessibilityLabel="Extend or upgrade plan"
                style={({ pressed }) => [
                  styles.upgradeButton,
                  { borderColor: theme === 'dark' ? 'rgba(255,255,255,0.28)' : '#CBD5E1' },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.upgradeButtonText, { color: successText }]}>
                  Extend / Upgrade Plan
                </Text>
              </Pressable>
            ) : null}
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.sheetBg }]}>
      <StatusBar style="light" />
      <View style={styles.heroArea}>
        <AmbientBackground baseColor={palette.heroBg} bottomColor={palette.sheetBg} />
        {/* Upper Dark Hero Section */}
        <SafeAreaView edges={['top']} style={styles.heroContent}>
          <View style={styles.topBar}>
            <View />
            <Pressable
              onPress={onDismiss}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close paywall"
              style={({ pressed }) => [styles.iconCircleButton, pressed && styles.pressed]}
            >
              <X size={16} color="rgba(255,255,255,0.8)" />
            </Pressable>
          </View>

          <View style={styles.heroCenter}>
            <View
              style={[
                styles.brandBadge,
                { backgroundColor: palette.badgeBg, borderColor: palette.badgeBorder },
              ]}
            >
              <Image
                source={require('../../../assets/icon.png')}
                style={styles.brandLogo}
                resizeMode="contain"
                accessibilityLabel="REPLOOP logo"
              />
              <Text style={[styles.brandBold, { color: palette.badgeText }]}>REPLOOP PRO</Text>
            </View>

            <Text style={styles.headline}>{'Track Smarter.\nLift Stronger.'}</Text>

            <Text style={styles.subheadline}>
              Unlock AI workout diagnostics, advanced macro tracking, and progressive overload
              analytics.
            </Text>

            <View style={styles.featuresStack}>
              {FEATURES.map((feat) => (
                <View key={feat.id} style={styles.featurePill}>
                  <FeatureIcon kind={feat.icon} />
                  <Text style={styles.featureText}>{feat.label}</Text>
                </View>
              ))}
            </View>
          </View>
        </SafeAreaView>
      </View>

      {/* Bottom Sheet */}
      <SafeAreaView
        edges={['bottom']}
        style={[
          styles.bottomSheet,
          {
            backgroundColor: palette.sheetBg,
            borderTopWidth: theme === 'dark' ? 1 : 0,
            borderTopColor: palette.sheetBorderTop,
          },
        ]}
      >
        {/* Straddling Annual Plan Floating Pill */}
        <View style={styles.floatingBarWrapper}>
          <View
            style={[
              styles.floatingBar,
              {
                backgroundColor: palette.floatingBarBg,
                borderColor: palette.floatingBarBorder,
              },
            ]}
          >
            <View style={styles.floatingLeft}>
              <Text style={[styles.annualLabel, { color: palette.toggleLabel }]}>
                {isAnnual ? 'Annual plan' : 'Monthly plan'}
              </Text>
              {isAnnual && (
                <View style={[styles.saveBadge, styles.saveBadgeActive]}>
                  <Text style={[styles.saveBadgeText, styles.saveBadgeTextActive]}>
                    Save {pricing.savingsPercent}%
                  </Text>
                </View>
              )}
              {!isAnnual && (
                <View
                  style={[
                    styles.saveBadge,
                    styles.standardBadge,
                    { backgroundColor: palette.standardBadgeBg },
                  ]}
                >
                  <Text style={[styles.saveBadgeText, { color: palette.standardBadgeText }]}>
                    Standard
                  </Text>
                </View>
              )}
            </View>
            <Switch
              value={isAnnual}
              onValueChange={(next) => onToggleBillingCycle(next ? 'annual' : 'monthly')}
              trackColor={{ false: palette.switchTrackOff, true: palette.primary }}
              thumbColor="#ffffff"
              ios_backgroundColor="rgba(255,255,255,0.25)"
              accessibilityLabel="Toggle annual plan"
            />
          </View>
        </View>

        {/* Price Row */}
        <View style={styles.priceRow}>
          <Text style={[styles.priceValue, { color: palette.priceText }]}>
            {pricing.formattedPrice}
          </Text>
          <Text style={[styles.priceUnit, { color: palette.priceUnit }]}>{pricing.unitLabel}</Text>
        </View>

        {/* Promo Code Row (Required for 7-day Free Trial) */}
        <View style={styles.promoRow}>
          {pricing.hasFreeTrial ? (
            <View style={styles.appliedPromoRow}>
              <View style={styles.appliedPromoPill}>
                <Tag size={12} color={theme === 'dark' ? '#48cae4' : '#0077b6'} />
                <Text
                  style={[
                    styles.appliedPromoText,
                    { color: theme === 'dark' ? '#48cae4' : '#0077b6' },
                  ]}
                >
                  7-day free trial unlocked
                </Text>
              </View>
              <Pressable onPress={onRemovePromoCode} accessibilityRole="button">
                <Text style={[styles.removeText, { color: palette.priceUnit }]}>Remove</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setActiveModal('promo')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.promoTriggerBtn, pressed && styles.pressed]}
            >
              <Tag size={12} color={theme === 'dark' ? '#48cae4' : '#0077b6'} />
              <Text
                style={[
                  styles.promoTriggerText,
                  { color: theme === 'dark' ? '#48cae4' : '#0077b6' },
                ]}
              >
                Have a promo code? Unlock 7-day free trial
              </Text>
            </Pressable>
          )}
        </View>

        {/* Primary CTA */}
        <Pressable
          onPress={() => setActiveModal('trial')}
          disabled={purchaseBusy}
          accessibilityRole="button"
          style={({ pressed }) => [styles.ctaButton, pressed && styles.ctaPressed]}
        >
          <Text style={styles.ctaText}>
            {purchaseBusy ? 'Processing purchase...' : pricing.ctaLabel}
          </Text>
        </Pressable>
        <Text style={[styles.testModeNote, { color: palette.priceUnit }]}>
          Secure in-app purchase powered by RevenueCat
        </Text>

        {/* Footer Legal Buttons */}
        <View style={styles.footerRow}>
          <Pressable
            onPress={() => setActiveModal('restore')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.footerPill,
              {
                backgroundColor: palette.footerPillBg,
                borderColor: palette.footerPillBorder,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.footerPillText, { color: palette.footerPillText }]}>
              Restore Purchases
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveModal('terms')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.footerPill,
              {
                backgroundColor: palette.footerPillBg,
                borderColor: palette.footerPillBorder,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.footerPillText, { color: palette.footerPillText }]}>
              Terms of Use
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>

      <PaywallModals
        activeModal={activeModal}
        theme={theme}
        billingCycle={billingCycle}
        currency={currency}
        appliedPromoCode={appliedPromoCode}
        onClose={() => setActiveModal(null)}
        onConfirmTrial={() => {
          setActiveModal(null);
          onActivateSubscription();
        }}
        onApplyPromoCode={onApplyPromoCode}
        onRemovePromoCode={onRemovePromoCode}
        onSwitchToPromoModal={() => setActiveModal('promo')}
        onRestorePurchases={onRestorePurchases ?? (() => undefined)}
        restoreBusy={restoreBusy}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  heroArea: {
    flex: 1,
    position: 'relative',
  },
  heroContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 56,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
  },
  iconCircleButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCenter: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 14,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#00b4d8',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.65,
        shadowRadius: 14,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  brandLogo: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  brandBold: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  headline: {
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.9,
    color: '#ffffff',
    textAlign: 'center',
    marginBottom: 12,
  },
  subheadline: {
    fontSize: 14.5,
    lineHeight: 21,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: 20,
  },
  featuresStack: {
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
  featurePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  featureText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.92)',
  },
  bottomSheet: {
    paddingHorizontal: 24,
    paddingTop: 42,
    paddingBottom: 20,
    alignItems: 'center',
    position: 'relative',
  },
  floatingBarWrapper: {
    position: 'absolute',
    top: -27,
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 20,
  },
  floatingBar: {
    width: '100%',
    maxWidth: 360,
    minHeight: 64,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Platform.select({
      ios: {
        shadowColor: '#02141c',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.35,
        shadowRadius: 18,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  floatingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  annualLabel: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  saveBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  saveBadgeActive: {
    backgroundColor: '#00b4d8',
  },
  standardBadge: {
    borderWidth: 1,
  },
  saveBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  saveBadgeTextActive: {
    color: '#021820',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  promoRow: {
    marginBottom: 12,
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  promoTriggerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  appliedPromoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  appliedPromoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 180, 216, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(0, 180, 216, 0.35)',
  },
  appliedPromoText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  removeText: {
    fontSize: 11.5,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  priceValue: {
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  priceUnit: {
    fontSize: 15,
    fontWeight: '500',
  },
  ctaButton: {
    width: '100%',
    minHeight: 54,
    borderRadius: 999,
    backgroundColor: '#00b4d8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#00b4d8',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 16,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  ctaPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  ctaText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#021820',
  },
  testModeNote: {
    marginTop: -4,
    fontSize: 11,
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: 14,
  },
  footerPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  footerPillText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.75,
  },
  stateRoot: {
    flex: 1,
    overflow: 'hidden',
  },
  stateSafeArea: {
    flex: 1,
    justifyContent: 'center',
    padding: 28,
  },
  stateContent: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
    alignItems: 'center',
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(0, 180, 216, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(0, 180, 216, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  stateTitle: {
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  stateSub: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 22,
  },
  upgradeButton: {
    width: '100%',
    minHeight: 48,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingHorizontal: 20,
  },
  upgradeButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  stateBtn: {
    paddingHorizontal: 24,
  },
});
