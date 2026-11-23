import React, { useState } from 'react';
import { Alert, Modal } from 'react-native';
import { localDb } from '../../db/localDb';
import { useTheme } from '../../theme/tokens';
import {
  expiryForPlan,
  nextPremiumTermStart,
  premiumStatus,
  type PremiumPlanId,
} from '../../lib/premium';
import { PaywallScreen } from '../paywall/PaywallScreen';
import {
  detectDefaultCurrency,
  getPlanPricing,
  type BillingCycle,
  type CurrencyCode,
} from '../paywall/pricing';

interface PremiumSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PremiumSheet: React.FC<PremiumSheetProps> = ({ isOpen, onClose }) => {
  const { resolvedMode } = useTheme();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [currency] = useState<CurrencyCode>(() => detectDefaultCurrency());
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const status = premiumStatus(localDb.getUser());

  const handleActivateSubscription = () => {
    const user = localDb.getUser();
    if (!user) {
      Alert.alert('Sign in required', 'Sign in to activate REPLOOP PRO.');
      return;
    }

    const now = new Date();
    const planId: PremiumPlanId = billingCycle === 'annual' ? 'yearly' : 'monthly';
    const pricing = getPlanPricing(billingCycle, currency, appliedPromoCode);
    const termStart = nextPremiumTermStart(user, now);
    const expiresAt = pricing.hasFreeTrial
      ? new Date(termStart.getTime() + pricing.trialDays * 24 * 60 * 60 * 1000).toISOString()
      : expiryForPlan(planId, termStart);

    localDb.setUser({
      ...user,
      premiumPlan: planId,
      premiumExpiresAt: expiresAt,
      updatedAt: now.toISOString(),
    });
    onClose();
  };

  return (
    <Modal
      visible={isOpen}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <PaywallScreen
        theme={resolvedMode}
        billingCycle={billingCycle}
        currency={currency}
        appliedPromoCode={appliedPromoCode}
        isSubscribed={status.state === 'active'}
        canUpgradePlan={status.planId !== 'lifetime'}
        onToggleBillingCycle={setBillingCycle}
        onApplyPromoCode={setAppliedPromoCode}
        onRemovePromoCode={() => setAppliedPromoCode(null)}
        onDismiss={onClose}
        onActivateSubscription={handleActivateSubscription}
      />
    </Modal>
  );
};
