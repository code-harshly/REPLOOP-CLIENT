import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { Check, X } from 'lucide-react-native';
import {
  BillingCycle,
  CurrencyCode,
  CURRENCIES,
  formatCurrencyAmount,
  getPlanPricing,
} from './pricing';
import { ActiveModalType, PaywallModals } from './PaywallModals';
import { PaywallTheme } from './theme';
import { ReferralCodeModal } from './ReferralCodeModal';
import { AtmosphericGlow } from '../newExperience/components/AtmosphericGlow';
import { BrandLogo } from '../newExperience/components/BrandLogo';
import type { GlowTheme } from '../newExperience/utils/rhythm';

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

const MONO_FAMILY = Platform.select({
  web: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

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

const FUTURE_FEATURES = [
  { index: '01', title: 'AI Readiness Diagnostic', detail: 'Fatigue & plateau risk before you lift' },
  { index: '02', title: 'Predictive Overload', detail: 'Exact weight & rep targets every set' },
  { index: '03', title: 'Dynamic Macro Engine', detail: 'Auto-tuned calories & protein weekly' },
  { index: '04', title: 'Live 24/7 AI Coach', detail: 'Instant swaps, form & deload cues' },
] as const;

const PAYWALL_ACCENTS: Record<GlowTheme, { accent: string; onAccent: string; bubbleBg: string; bubbleBorder: string }> = {
  warm: { accent: '#F5E8D8', onAccent: '#11100E', bubbleBg: 'rgba(245,232,216,0.14)', bubbleBorder: 'rgba(245,232,216,0.28)' },
  emerald: { accent: '#A7E86E', onAccent: '#0B1206', bubbleBg: 'rgba(134,214,72,0.15)', bubbleBorder: 'rgba(167,232,110,0.32)' },
  'emerald-deep': { accent: '#C6DE64', onAccent: '#0D1206', bubbleBg: 'rgba(156,198,62,0.15)', bubbleBorder: 'rgba(198,222,100,0.32)' },
  crimson: { accent: '#FF8D5E', onAccent: '#180A06', bubbleBg: 'rgba(235,86,56,0.18)', bubbleBorder: 'rgba(255,141,94,0.34)' },
  cobalt: { accent: '#8EC5FF', onAccent: '#07111E', bubbleBg: 'rgba(78,152,240,0.17)', bubbleBorder: 'rgba(142,197,255,0.34)' },
  amber: { accent: '#FFD479', onAccent: '#161005', bubbleBg: 'rgba(232,174,62,0.16)', bubbleBorder: 'rgba(255,212,121,0.34)' },
};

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
  const { width, height } = useWindowDimensions();
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [showUpgradeOptions, setShowUpgradeOptions] = useState(false);
  const pricing = getPlanPricing(billingCycle, currency, appliedPromoCode);
  const isWide = width >= 640;
  const isCompact = width < 375;
  const isShort = height < 720;
  const unlocked = isSubscribed && !showUpgradeOptions;
  const activeTheme: GlowTheme = unlocked ? 'emerald' : billingCycle === 'annual' ? 'cobalt' : 'warm';
  const themeAccent = PAYWALL_ACCENTS[activeTheme];
  const annualMonthlyPrice = formatCurrencyAmount(CURRENCIES[currency].annualAmount / 12, currency);

  return (
    <View style={[styles.root, { backgroundColor: '#000000', overflow: 'hidden' }]}>
      <ExpoStatusBar style="light" />
      <AtmosphericGlow theme={activeTheme} />
      {!isShort && <BrandLogo size={isWide ? 210 : 168} variant="watermark" style={styles.watermarkLayer} />}
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1 }}>
        <View
          style={[
            styles.shell,
            isWide ? styles.shellWide : isCompact ? styles.shellCompact : styles.shellMobile,
            isShort && styles.shellShort,
          ]}
        >
          <View style={styles.header}>
            <Pressable
              onPress={onDismiss}
              accessibilityRole="button"
              accessibilityLabel="Close paywall"
              hitSlop={10}
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressedFade]}
            >
              <X size={18} color="rgba(255,255,255,0.74)" />
            </Pressable>
            <Pressable
              onPress={() => setActiveModal('restore')}
              accessibilityRole="button"
              accessibilityLabel="Restore purchases"
              hitSlop={10}
              style={({ pressed }) => [styles.restoreBtn, pressed && styles.pressedFade]}
            >
              <Text style={styles.restoreText}>{restoreBusy ? 'Restoring…' : 'Restore'}</Text>
            </Pressable>
          </View>

          {unlocked ? (
            <View style={styles.unlockedBody}>
              <View style={[styles.unlockedCheck, { backgroundColor: themeAccent.accent }]}>
                <Check size={18} color={themeAccent.onAccent} />
              </View>
              <Text accessibilityRole="header" style={styles.headline}>REPLOOP PRO is active</Text>
              <Text style={styles.subtitle}>Your membership is active. Ready to log your next session.</Text>
            </View>
          ) : (
            <View style={[styles.body, isShort && styles.bodyShort]}>
              <View style={styles.heroGroup}>
                <View style={styles.senderRow}>
                  <BrandLogo size={17} variant="inline" />
                  <Text style={[styles.senderMeta, { color: themeAccent.accent }]} numberOfLines={1}>
                    REPLOOP AI · Diagnostic &amp; Coach
                  </Text>
                </View>
                <Text
                  accessibilityRole="header"
                  style={[styles.headline, isWide && styles.headlineWide, (isCompact || isShort) && styles.headlineCompact]}
                >
                  A coach that sees ahead.
                </Text>
                <Text style={[styles.subtitle, isShort && styles.subtitleCompact]} numberOfLines={2}>
                  Tracking stays free. Unlock live AI diagnostics tuned to your biology.
                </Text>
              </View>

              <View style={styles.featureList}>
                {FUTURE_FEATURES.map((feature, index) => (
                  <View
                    key={feature.index}
                    style={[
                      styles.featureRow,
                      isShort && styles.featureRowShort,
                      index > 0 && styles.featureRowDivider,
                    ]}
                  >
                    <Text style={[styles.featureIndex, { color: themeAccent.accent }]}>{feature.index}</Text>
                    <View style={styles.featureTextCol}>
                      <Text style={[styles.featureTitle, isShort && styles.featureTitleShort]} numberOfLines={1}>
                        {feature.title}
                      </Text>
                      <Text style={[styles.featureDetail, isShort && styles.featureDetailShort]} numberOfLines={1}>
                        {feature.detail}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.planSection}>
                <View style={styles.planRow}>
                  {(['annual', 'monthly'] as const).map((cycle) => {
                    const active = cycle === billingCycle;
                    const plan = getPlanPricing(cycle, currency, appliedPromoCode);
                    return (
                      <Pressable
                        key={cycle}
                        onPress={() => onToggleBillingCycle(cycle)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        accessibilityLabel={`${cycle === 'annual' ? 'Annual' : 'Monthly'} plan ${plan.formattedPrice} ${plan.unitLabel}`}
                        android_ripple={{ color: 'rgba(255,255,255,0.14)', borderless: false }}
                        style={({ pressed }) => [
                          styles.planTile,
                          isShort && styles.planTileShort,
                          active && { backgroundColor: themeAccent.bubbleBg, borderColor: themeAccent.bubbleBorder },
                          pressed && styles.cardPressed,
                        ]}
                      >
                        <View style={styles.planTileTop}>
                          <Text style={[styles.planTitle, active && styles.planTitleActive]} numberOfLines={1}>
                            {cycle === 'annual' ? 'Annual' : 'Monthly'}
                          </Text>
                          {cycle === 'annual' ? (
                            <Text style={[styles.planBadgeText, active && { color: themeAccent.accent }]} numberOfLines={1}>
                              Save {plan.savingsPercent}%
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.planPriceRow}>
                          <Text style={[styles.planPrice, isCompact && styles.planPriceCompact]} numberOfLines={1}>
                            {plan.formattedPrice}
                          </Text>
                          <Text style={styles.planCadence}>{plan.unitLabel}</Text>
                        </View>
                        <Text style={styles.planDetail} numberOfLines={1}>
                          {cycle === 'annual' ? `${annualMonthlyPrice} / mo` : 'Flexible · Cancel anytime'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() => setActiveModal('promo')}
                  accessibilityRole="button"
                  accessibilityLabel={
                    pricing.hasFreeTrial
                      ? `Promo code ${pricing.appliedPromoCode} applied`
                      : 'Have a referral code? Get 7 days free'
                  }
                  hitSlop={8}
                  style={({ pressed }) => [styles.referralRow, pressed && styles.pressedFade]}
                >
                  {pricing.hasFreeTrial ? (
                    <Text style={styles.referralAppliedText} numberOfLines={1}>
                      {pricing.appliedPromoCode} applied · {pricing.trialDays}-day free trial
                    </Text>
                  ) : (
                    <Text style={styles.referralText} numberOfLines={1}>
                      Have a referral? <Text style={styles.referralHintText}>Get 7 days free</Text>
                    </Text>
                  )}
                </Pressable>
                {pricing.hasFreeTrial ? (
                  <Pressable onPress={onRemovePromoCode} accessibilityRole="button" style={styles.removePromoBtn}>
                    <Text style={[styles.removeText, { color: 'rgba(255,255,255,0.58)' }]}>Remove code</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          )}

          <View style={styles.footer}>
            <Pressable
              onPress={unlocked ? onDismiss : () => setActiveModal('trial')}
              disabled={!unlocked && purchaseBusy}
              accessibilityRole="button"
              accessibilityLabel={unlocked ? 'Continue' : pricing.ctaLabel}
              android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: false }}
              style={({ pressed, hovered }) => [
                styles.primaryBtn,
                isShort && styles.primaryBtnShort,
                !unlocked && { backgroundColor: themeAccent.accent, borderColor: themeAccent.accent },
                purchaseBusy && styles.ctaDisabled,
                hovered && !unlocked && styles.primaryBtnHovered,
                pressed && styles.cardPressed,
              ]}
            >
              <Text style={[styles.primaryBtnText, !unlocked && { color: themeAccent.onAccent }]}>
                {unlocked ? 'Continue' : purchaseBusy ? 'Processing purchase…' : pricing.ctaLabel}
              </Text>
            </Pressable>
            {!unlocked ? (
              <>
                <Text style={styles.legalHint} numberOfLines={1}>
                  {pricing.hasFreeTrial
                    ? `${pricing.trialDays} days free, then ${billingCycle === 'annual' ? `${pricing.formattedAnnualPrice}/year` : `${pricing.formattedMonthlyPrice}/month`} · Cancel anytime`
                    : `Billed ${billingCycle === 'annual' ? 'yearly' : 'monthly'} · Cancel anytime`}
                </Text>
                <Pressable onPress={() => setActiveModal('terms')} accessibilityRole="button" accessibilityLabel="Terms of use and privacy">
                  <Text style={styles.termsText}>Terms of Use · Privacy</Text>
                </Pressable>
              </>
            ) : canUpgradePlan ? (
              <Pressable
                onPress={() => setShowUpgradeOptions(true)}
                accessibilityRole="button"
                accessibilityLabel="Extend or upgrade plan"
                style={({ pressed }) => [styles.upgradeButton, pressed && styles.pressedFade]}
              >
                <Text style={[styles.upgradeButtonText, { color: '#FFFFFF' }]}>Extend / Upgrade Plan</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </SafeAreaView>

      <PaywallModals
        activeModal={activeModal === 'promo' ? null : activeModal}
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
      <ReferralCodeModal
        visible={activeModal === 'promo'}
        initialCode={appliedPromoCode}
        onClose={() => setActiveModal(null)}
        onApply={onApplyPromoCode}
        onRemove={onRemovePromoCode}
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
    fontFamily: FONT_FAMILY,
    fontSize: 31,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.9,
    color: '#FFFFFF',
    includeFontPadding: false,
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
  studioSafeArea: {
    flex: 1,
  },
  studioHeader: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  studioIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  restoreLink: {
    minHeight: 40,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  restoreLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  studioContent: {
    flex: 1,
    width: '100%',
  },
  studioContentInner: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 14,
  },
  studioBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  studioEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  studioHeadline: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  studioSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 4,
  },
  studioFeatures: {
    width: '100%',
    marginTop: 2,
    marginBottom: 4,
  },
  studioFeatureRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  studioFeatureDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.13)',
  },
  studioFeatureIndex: {
    width: 24,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  studioFeatureIcon: {
    width: 25,
    alignItems: 'center',
  },
  studioFeatureText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  studioPlanRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  studioPlanCard: {
    flex: 1,
    minHeight: 126,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    justifyContent: 'space-between',
  },
  studioPlanTop: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  studioPlanName: {
    fontSize: 13,
    fontWeight: '700',
  },
  studioPlanBadge: {
    fontSize: 9,
    fontWeight: '800',
  },
  studioPlanPrice: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    marginTop: 8,
  },
  studioPlanCadence: {
    fontSize: 11,
    marginTop: -4,
  },
  studioPlanDetail: {
    fontSize: 10,
    marginTop: 8,
  },
  studioReferralRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  studioReferralTrigger: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  studioReferralText: {
    fontSize: 12,
    fontWeight: '600',
  },
  studioFooter: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 8,
    alignItems: 'center',
    gap: 8,
  },
  studioCta: {
    width: '100%',
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: '#00B4D8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  studioCtaText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#061317',
  },
  ctaDisabled: {
    opacity: 0.55,
  },
  studioLegal: {
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
  },
  studioTerms: {
    minHeight: 30,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  studioTermsText: {
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  stateBtn: {
    paddingHorizontal: 24,
  },
  watermarkLayer: {
    top: '6%',
  },
  shell: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  shellWide: {
    maxWidth: 480,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 32,
  },
  shellMobile: {
    maxWidth: 430,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'android' ? 20 : 18,
  },
  shellCompact: {
    maxWidth: 400,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  shellShort: {
    paddingTop: 6,
    paddingBottom: 12,
  },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    justifyContent: 'center',
    marginLeft: -12,
    ...Platform.select({
      web: { cursor: 'pointer' },
      default: {},
    }),
  },
  restoreBtn: {
    minHeight: 44,
    paddingHorizontal: 8,
    marginRight: -8,
    justifyContent: 'center',
    alignItems: 'flex-end',
    ...Platform.select({
      web: { cursor: 'pointer' },
      default: {},
    }),
  },
  restoreText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.48)',
    includeFontPadding: false,
  },
  unlockedBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 14,
  },
  unlockedCheck: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  body: {
    flex: 1,
    justifyContent: 'space-evenly',
    paddingVertical: 6,
  },
  bodyShort: {
    paddingVertical: 2,
  },
  heroGroup: {
    gap: 8,
  },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  senderMeta: {
    fontFamily: MONO_FAMILY,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.35,
    includeFontPadding: false,
  },
  headlineWide: {
    fontSize: 36,
    lineHeight: 41,
  },
  headlineCompact: {
    fontSize: 27,
    lineHeight: 31,
  },
  subtitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 14.5,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.58)',
    includeFontPadding: false,
    maxWidth: 360,
  },
  subtitleCompact: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  featureList: {
    width: '100%',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  featureRowShort: {
    gap: 12,
    paddingVertical: 9,
  },
  featureRowDivider: {
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  featureIndex: {
    fontFamily: MONO_FAMILY,
    fontSize: 11.5,
    fontWeight: '500',
    width: 20,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  featureTextCol: {
    flex: 1,
    gap: 2,
  },
  featureTitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: 'rgba(255,255,255,0.92)',
    includeFontPadding: false,
  },
  featureTitleShort: {
    fontSize: 13.5,
    lineHeight: 17,
  },
  featureDetail: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.5)',
    includeFontPadding: false,
  },
  featureDetailShort: {
    fontSize: 12,
    lineHeight: 15,
  },
  planSection: {
    gap: 10,
  },
  planRow: {
    flexDirection: 'row',
    gap: 11,
  },
  planTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 104,
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 15,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 18,
    gap: 6,
    overflow: 'hidden',
  },
  planTileShort: {
    minHeight: 88,
    paddingHorizontal: 13,
    paddingVertical: 12,
    gap: 4,
  },
  planTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  planTitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.8)',
    includeFontPadding: false,
  },
  planTitleActive: {
    color: '#FFFFFF',
  },
  planBadgeText: {
    fontFamily: FONT_FAMILY,
    fontSize: 10.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.48)',
    includeFontPadding: false,
  },
  planPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  planPrice: {
    fontFamily: FONT_FAMILY,
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.45,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  planPriceCompact: {
    fontSize: 19,
  },
  planCadence: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.46)',
    includeFontPadding: false,
  },
  planDetail: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.46)',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  referralRow: {
    alignSelf: 'center',
    minHeight: 34,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { cursor: 'pointer' },
      default: {},
    }),
  },
  referralText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.68)',
    includeFontPadding: false,
    ...Platform.select({
      web: {
        textDecorationLine: 'underline',
        textUnderlineOffset: 4,
        textDecorationColor: 'rgba(255,255,255,0.24)',
      },
      default: {},
    }),
  },
  referralHintText: {
    color: 'rgba(255,255,255,0.44)',
    fontWeight: '400',
    ...Platform.select({
      web: { textDecorationLine: 'none' },
      default: {},
    }),
  },
  referralAppliedText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    color: '#A7E86E',
    includeFontPadding: false,
  },
  removePromoBtn: {
    alignSelf: 'center',
    marginTop: -4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    gap: 9,
    paddingTop: 6,
  },
  primaryBtn: {
    width: '100%',
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  primaryBtnShort: {
    height: 48,
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILY,
    fontSize: 15.5,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: '#0A0A0A',
    includeFontPadding: false,
  },
  primaryBtnHovered: {
    opacity: 0.91,
  },
  legalHint: {
    color: 'rgba(255,255,255,0.40)',
    fontSize: 9,
    textAlign: 'center',
    fontFamily: FONT_FAMILY,
  },
  termsText: {
    color: 'rgba(255,255,255,0.47)',
    fontSize: 10,
    textDecorationLine: 'underline',
    fontFamily: FONT_FAMILY,
  },
  pressedFade: {
    opacity: 0.72,
  },
  cardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
});
