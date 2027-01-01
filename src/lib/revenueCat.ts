import { Platform } from 'react-native';
import Purchases, {
  CustomerInfo,
  LOG_LEVEL,
  PurchasesPackage,
  PurchasesOfferings,
} from 'react-native-purchases';
import type { PremiumPlanId } from './premium';

const entitlementId =
  (process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID ?? 'reploop_pro').trim() || 'reploop_pro';
const offeringId =
  (process.env.EXPO_PUBLIC_REVENUECAT_OFFERING_ID ?? '').trim();

export interface RevenueCatStatus {
  isActive: boolean;
  planId: PremiumPlanId | null;
  expiresAt: string | null;
}

let configured = false;
let configurationPromise: Promise<void> | null = null;
let identityQueue: Promise<void> = Promise.resolve();

function apiKey(): string | null {
  const key =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY
      : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  const cleaned = key?.trim();
  return cleaned ? cleaned : null;
}

export function isRevenueCatConfigured(): boolean {
  return Boolean(apiKey());
}

export function initializeRevenueCat(appUserId?: string | null): Promise<boolean> {
  const key = apiKey();
  if (!key) return Promise.resolve(false);

  const initialize = async (): Promise<boolean> => {
    if (!configurationPromise) {
      configurationPromise = (async () => {
        const alreadyConfigured = await Purchases.isConfigured();
        if (!alreadyConfigured) {
          Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.ERROR);
          Purchases.configure({
            apiKey: key,
          });
        }
        configured = true;
      })().catch((error: unknown) => {
        configurationPromise = null;
        throw error;
      });
    }

    await configurationPromise;
    if (appUserId) {
      const currentUserId = await Purchases.getAppUserID();
      if (currentUserId !== appUserId) await Purchases.logIn(appUserId);
    } else if (!(await Purchases.isAnonymous())) {
      await Purchases.logOut();
    }
    return true;
  };

  const result = identityQueue.then(initialize, initialize);
  identityQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function statusFromCustomerInfo(customerInfo: CustomerInfo): RevenueCatStatus {
  const entitlement = customerInfo.entitlements.active[entitlementId];
  if (!entitlement) {
    return { isActive: false, planId: null, expiresAt: null };
  }

  const product = (entitlement.productIdentifier ?? '').toLowerCase();
  const planId: PremiumPlanId =
    product.includes('year') || product.includes('annual')
      ? 'yearly'
      : product.includes('month')
        ? 'monthly'
        : entitlement.expirationDate == null
          ? 'lifetime'
          : 'promotional';

  return {
    isActive: true,
    planId,
    expiresAt: entitlement.expirationDate ?? null,
  };
}

export async function getRevenueCatStatus(): Promise<RevenueCatStatus | null> {
  if (!configured) return null;
  const info = await Purchases.getCustomerInfo();
  return statusFromCustomerInfo(info);
}

export function getRevenueCatPackages(): Promise<PurchasesOfferings> {
  if (!configured) throw new Error('RevenueCat is not configured.');
  return Purchases.getOfferings();
}

export async function findRevenueCatPackage(
  billingCycle: 'annual' | 'monthly',
): Promise<PurchasesPackage | null> {
  const offerings = await getRevenueCatPackages();
  const configuredOffering =
    offeringId && !/^https?:\/\//i.test(offeringId)
      ? offerings.all[offeringId]
      : undefined;
  const offering =
    configuredOffering ??
    offerings.current ??
    Object.values(offerings.all)[0] ??
    null;
  if (!offering) return null;

  const cyclePackageType = billingCycle === 'annual' ? 'ANNUAL' : 'MONTHLY';
  const matchesBillingCycle = (pkg: PurchasesPackage): boolean => {
    const haystack = [
      pkg.identifier,
      pkg.packageType,
      pkg.product.identifier,
      pkg.product.title,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const terms =
      billingCycle === 'annual'
        ? ['annual', 'year', 'yearly', '$rc_annual']
        : ['monthly', 'month', '$rc_monthly'];
    return terms.some((term) => haystack.includes(term));
  };

  return (
    offering.availablePackages.find((pkg) => pkg.packageType === cyclePackageType) ??
    offering.availablePackages.find(matchesBillingCycle) ??
    null
  );
}

export async function purchaseRevenueCatPackage(
  packageToPurchase: PurchasesPackage,
): Promise<CustomerInfo> {
  if (!configured) throw new Error('RevenueCat is not configured.');
  const result = await Purchases.purchasePackage(packageToPurchase);
  return result.customerInfo;
}

export function restoreRevenueCatPurchases(): Promise<CustomerInfo> {
  if (!configured) throw new Error('RevenueCat is not configured.');
  return Purchases.restorePurchases();
}

export function addRevenueCatCustomerInfoListener(
  listener: (status: RevenueCatStatus, customerInfo: CustomerInfo) => void,
): (() => void) | null {
  if (!configured) return null;
  const onUpdate = (customerInfo: CustomerInfo) => {
    listener(statusFromCustomerInfo(customerInfo), customerInfo);
  };
  Purchases.addCustomerInfoUpdateListener(onUpdate);
  return () => {
    Purchases.removeCustomerInfoUpdateListener(onUpdate);
  };
}

