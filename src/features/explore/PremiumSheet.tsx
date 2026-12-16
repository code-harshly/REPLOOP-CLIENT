import React, { useEffect, useState } from 'react';
import { Alert, Modal } from 'react-native';
import { localDb } from '../../db/localDb';
import { useTheme } from '../../theme/tokens';
import {
  premiumStatus,
} from '../../lib/premium';
import { PaywallScreen } from '../paywall/PaywallScreen';
import {
  detectDefaultCurrency,
  type BillingCycle,
  type CurrencyCode,
} from '../paywall/pricing';
import {
  findRevenueCatPackage,
  isRevenueCatConfigured,
  purchaseRevenueCatPackage,
  restoreRevenueCatPurchases,
  statusFromCustomerInfo,
} from '../../lib/revenueCat';
import { captureAnalyticsEvent } from '../../lib/analytics';

interface PremiumSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PremiumSheet: React.FC<PremiumSheetProps> = ({ isOpen, onClose }) => {
  const { resolvedMode } = useTheme();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [currency] = useState<CurrencyCode>(() => detectDefaultCurrency());
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const status = premiumStatus(localDb.getUser());

  useEffect(() => {
    if (isOpen) captureAnalyticsEvent('paywall_viewed');
  }, [isOpen]);

  const applyRevenueCatStatus = (customerInfo: import('react-native-purchases').CustomerInfo) => {
    const rcStatus = statusFromCustomerInfo(customerInfo);
    const user = localDb.getUser();
    if (!user) return;
    localDb.setUser({
      ...user,
      premiumPlan: rcStatus.planId,
      premiumExpiresAt: rcStatus.expiresAt,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleActivateSubscription = async () => {
    const user = localDb.getUser();
    if (!user) {
      Alert.alert('Sign in required', 'Sign in to activate REPLOOP PRO.');
      return;
    }

    if (!isRevenueCatConfigured()) {
      Alert.alert(
        'Billing not configured',
        'RevenueCat SDK keys are missing. Add the platform API key and rebuild the app.',
      );
      return;
    }

    if (purchaseBusy) return;
    setPurchaseBusy(true);
    captureAnalyticsEvent('purchase_flow_started', { billing_cycle: billingCycle });
    try {
      const pkg = await findRevenueCatPackage(billingCycle);
      if (!pkg) {
        Alert.alert(
          'Plan unavailable',
          'This subscription is not available in the configured RevenueCat offering.',
        );
        return;
      }
      const customerInfo = await purchaseRevenueCatPackage(pkg);
      applyRevenueCatStatus(customerInfo);
      const rcStatus = statusFromCustomerInfo(customerInfo);
      if (!rcStatus.isActive) {
        Alert.alert('Purchase incomplete', 'The purchase completed, but no REPLOOP entitlement is active.');
        return;
      }
      captureAnalyticsEvent('purchase_succeeded', { billing_cycle: billingCycle });
      onClose();
    } catch (error) {
      const rcError = error as { userCancelled?: boolean; message?: string };
      if (rcError.userCancelled) {
        captureAnalyticsEvent('purchase_cancelled', { billing_cycle: billingCycle });
      } else {
        captureAnalyticsEvent('purchase_failed', { billing_cycle: billingCycle });
        Alert.alert('Purchase failed', rcError.message ?? 'Please try again.');
      }
    } finally {
      setPurchaseBusy(false);
    }
  };

  const handleRestorePurchases = async () => {
    if (!isRevenueCatConfigured()) {
      Alert.alert(
        'Billing not configured',
        'RevenueCat SDK keys are missing. Add the platform API key and rebuild the app.',
      );
      return;
    }
    if (restoreBusy) return;
    setRestoreBusy(true);
    try {
      const customerInfo = await restoreRevenueCatPurchases();
      applyRevenueCatStatus(customerInfo);
      const rcStatus = statusFromCustomerInfo(customerInfo);
      Alert.alert(
        rcStatus.isActive ? 'Purchases restored' : 'Nothing to restore',
        rcStatus.isActive
          ? 'Your REPLOOP membership is active again.'
          : 'No active REPLOOP purchase was found for this account.',
      );
    } catch (error) {
      const rcError = error as { message?: string };
      Alert.alert('Restore failed', rcError.message ?? 'Please try again.');
    } finally {
      setRestoreBusy(false);
    }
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
        canUpgradePlan={status.state === 'active'}
        onToggleBillingCycle={setBillingCycle}
        onApplyPromoCode={setAppliedPromoCode}
        onRemovePromoCode={() => setAppliedPromoCode(null)}
        onDismiss={onClose}
        onActivateSubscription={handleActivateSubscription}
        onRestorePurchases={handleRestorePurchases}
        purchaseBusy={purchaseBusy}
        restoreBusy={restoreBusy}
      />
    </Modal>
  );
};
