import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, Tag, X } from 'lucide-react-native';
import {
  BillingCycle,
  CurrencyCode,
  getPlanPricing,
  getTrialMilestones,
  validatePromoCode,
} from './pricing';
import { getPaywallPalette, PaywallTheme } from './theme';

export type ActiveModalType = 'trial' | 'restore' | 'terms' | 'promo' | null;

interface PaywallModalsProps {
  activeModal: ActiveModalType;
  theme: PaywallTheme;
  billingCycle: BillingCycle;
  currency: CurrencyCode;
  appliedPromoCode: string | null;
  onClose: () => void;
  onConfirmTrial: () => void;
  onApplyPromoCode: (code: string) => void;
  onRemovePromoCode: () => void;
  onSwitchToPromoModal: () => void;
  onRestorePurchases: () => void;
  restoreBusy?: boolean;
}

export const PaywallModals: React.FC<PaywallModalsProps> = ({
  activeModal,
  theme,
  billingCycle,
  currency,
  appliedPromoCode,
  onClose,
  onConfirmTrial,
  onApplyPromoCode,
  onRemovePromoCode,
  onSwitchToPromoModal,
  onRestorePurchases,
  restoreBusy = false,
}) => {
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);

  if (!activeModal) return null;

  const palette = getPaywallPalette(theme);
  const pricing = getPlanPricing(billingCycle, currency, appliedPromoCode);
  const milestones = getTrialMilestones(billingCycle, currency, undefined, appliedPromoCode);
  const isDark = theme === 'dark';

  const handleClose = () => {
    setPromoError(null);
    onClose();
  };

  const handlePromoSubmit = () => {
    const result = validatePromoCode(promoInput);
    if (!result.valid) {
      setPromoError(result.error ?? 'Invalid promo code.');
      return;
    }
    setPromoError(null);
    setPromoInput('');
    onApplyPromoCode(result.normalizedCode);
    onClose();
  };

  return (
    <Modal
      visible={Boolean(activeModal)}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.modalCardBg, borderColor: palette.modalCardBorder },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.kicker}>REPLOOP PRO</Text>
              <Text style={[styles.title, { color: palette.modalTitle }]}>
                {activeModal === 'trial' &&
                  (pricing.hasFreeTrial
                    ? `Confirm your ${pricing.trialDays}-day free trial`
                    : 'Confirm subscription')}
                {activeModal === 'promo' && 'Have a referral code?'}
                {activeModal === 'restore' && 'Restore Purchases'}
                {activeModal === 'terms' && 'Terms of Use & Privacy'}
              </Text>
            </View>
            <Pressable
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
            >
              <X size={18} color={palette.modalMuted} />
            </Pressable>
          </View>

          {activeModal === 'trial' && (
            <View>
              <View style={styles.summaryBox}>
                <View style={styles.summaryTopRow}>
                  <Text style={[styles.summaryPlan, { color: palette.modalTitle }]}>
                    {billingCycle === 'annual' ? 'Annual Plan' : 'Monthly Plan'}
                  </Text>
                  <Text style={[styles.summaryPrice, { color: palette.modalTitle }]}>
                    {pricing.formattedPrice}
                    <Text style={[styles.summaryUnit, { color: palette.modalMuted }]}>
                      {pricing.unitLabel}
                    </Text>
                  </Text>
                </View>
                <Text style={[styles.summarySub, { color: palette.modalBody }]}>
                  {pricing.hasFreeTrial
                    ? billingCycle === 'annual'
                      ? `${pricing.trialDays} days free, then ${pricing.formattedAnnualPrice}/year (Save ${pricing.savingsPercent}%)`
                      : `${pricing.trialDays} days free, then ${pricing.formattedMonthlyPrice} billed monthly`
                    : `Due today: ${pricing.formattedPrice} · No free trial without a promo code`}
                </Text>
              </View>

              <View style={styles.milestoneList}>
                {milestones.map((item) => (
                  <View key={item.dayLabel} style={styles.milestoneRow}>
                    <View style={styles.checkBadge}>
                      <Check size={12} color={isDark ? '#48cae4' : '#0077b6'} strokeWidth={2.5} />
                    </View>
                    <View style={styles.milestoneTextWrap}>
                      <Text style={[styles.milestoneTitle, { color: palette.modalTitle }]}>
                        {item.dayLabel} · {item.title}
                      </Text>
                      <Text style={[styles.milestoneDetail, { color: palette.modalMuted }]}>
                        {item.detail}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>

              <Pressable
                onPress={onConfirmTrial}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.primaryButtonText}>
                  {pricing.hasFreeTrial
                    ? `Confirm ${pricing.trialDays}-day free trial`
                    : `Confirm · ${pricing.formattedPrice}${pricing.unitLabel}`}
                </Text>
              </Pressable>

              {!pricing.hasFreeTrial && (
                <Pressable
                  onPress={onSwitchToPromoModal}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    styles.promoSwitchBtn,
                    { borderColor: palette.modalSecondaryBorder },
                    pressed && styles.pressed,
                  ]}
                >
                  <Tag size={14} color={isDark ? '#48cae4' : '#0077b6'} />
                  <Text
                    style={[
                      styles.secondaryButtonText,
                      { color: isDark ? '#48cae4' : '#0077b6' },
                    ]}
                  >
                    Have a referral code? Unlock 7-day trial
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {activeModal === 'promo' && (
            <View style={styles.sectionGap}>
              <Text style={[styles.bodyText, { color: palette.modalBody }]}>
                A valid referral code is required to unlock the 7-day free trial. Without a code,
                billing starts immediately.
              </Text>

              {appliedPromoCode && (
                <View style={styles.appliedBanner}>
                  <Text style={styles.appliedBannerText}>
                    {pricing.trialDays}-day free trial applied · {appliedPromoCode}
                  </Text>
                  <Pressable
                    onPress={() => {
                      onRemovePromoCode();
                      setPromoError(null);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.removePromoLink, { color: palette.modalTitle }]}>
                      Remove
                    </Text>
                  </Pressable>
                </View>
              )}

              <View>
                <Text style={[styles.inputLabel, { color: palette.modalTitle }]}>Referral code</Text>
                <TextInput
                  value={promoInput}
                  onChangeText={(text) => {
                    setPromoInput(text.toUpperCase());
                    if (promoError) setPromoError(null);
                  }}
                  placeholder="Enter code"
                  placeholderTextColor={palette.modalMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoComplete="off"
                  maxLength={18}
                  accessibilityLabel="Referral code"
                  onSubmitEditing={handlePromoSubmit}
                  style={[
                    styles.input,
                    styles.promoInput,
                    {
                      backgroundColor: palette.modalInputBg,
                      borderColor: palette.modalInputBorder,
                      color: palette.modalTitle,
                    },
                  ]}
                />
                <Text style={[styles.hintText, { color: palette.modalMuted }]}>
                  Valid codes unlock a 7-day free trial.
                </Text>
              </View>

              {promoError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{promoError}</Text>
                </View>
              )}

              <Pressable
                onPress={handlePromoSubmit}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.primaryButtonText}>Apply referral code</Text>
              </Pressable>
            </View>
          )}

          {activeModal === 'restore' && (
            <View style={styles.sectionGap}>
              <Text style={[styles.bodyText, { color: palette.modalBody }]}>
                Restore your purchases from Google Play or the App Store.
              </Text>
              <Pressable
                onPress={onRestorePurchases}
                disabled={restoreBusy}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.secondaryButton,
                  { borderColor: palette.modalSecondaryBorder },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: palette.modalTitle }]}>
                  {restoreBusy ? 'Restoring...' : 'Restore purchases'}
                </Text>
              </Pressable>
            </View>
          )}

          {activeModal === 'terms' && (
            <View style={styles.sectionGap}>
              <Text style={[styles.bodyText, { color: palette.modalBody }]}>
                <Text style={[styles.boldText, { color: palette.modalTitle }]}>
                  Free Trial &amp; Promo Codes:{' '}
                </Text>
                A 7-day free trial requires a valid referral code. Without a code, billing
                begins immediately at{' '}
                <Text style={[styles.boldText, { color: palette.modalTitle }]}>
                  {billingCycle === 'annual'
                    ? `${pricing.formattedAnnualPrice}/year`
                    : `${pricing.formattedMonthlyPrice}/month`}
                </Text>
                .
              </Text>
              <Text style={[styles.bodyText, { color: palette.modalBody }]}>
                <Text style={[styles.boldText, { color: palette.modalTitle }]}>
                  Privacy Guarantee:{' '}
                </Text>
                Workouts, macro logs, and progressive overload analytics stay encrypted and are
                never sold to third parties.
              </Text>
              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.secondaryButton,
                  { borderColor: palette.modalSecondaryBorder },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: palette.modalTitle }]}>
                  Done
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: 8,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    color: '#00b4d8',
    marginBottom: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -8,
    marginRight: -8,
  },
  summaryBox: {
    borderRadius: 16,
    backgroundColor: 'rgba(0, 180, 216, 0.11)',
    borderWidth: 1,
    borderColor: 'rgba(0, 180, 216, 0.28)',
    padding: 14,
    marginBottom: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  summaryPlan: {
    fontSize: 14,
    fontWeight: '600',
  },
  summaryPrice: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  summaryUnit: {
    fontSize: 12,
    fontWeight: '400',
  },
  summarySub: {
    fontSize: 12,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  milestoneList: {
    gap: 12,
    marginBottom: 18,
  },
  milestoneRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  checkBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 180, 216, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  milestoneTextWrap: {
    flex: 1,
  },
  milestoneTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  milestoneDetail: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 1,
  },
  sectionGap: {
    gap: 12,
  },
  bodyText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  boldText: {
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: '#00b4d8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#021820',
  },
  secondaryButton: {
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoSwitchBtn: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 6,
  },
  promoInput: {
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  hintText: {
    fontSize: 11.5,
    marginTop: 6,
  },
  appliedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 180, 216, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(0, 180, 216, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  appliedBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#00b4d8',
  },
  removePromoLink: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  errorBox: {
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    borderRadius: 12,
    padding: 10,
  },
  errorText: {
    fontSize: 12,
    color: '#e11d48',
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
});
