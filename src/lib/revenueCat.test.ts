import Purchases, { type CustomerInfo } from 'react-native-purchases';
import { initializeRevenueCat, statusFromCustomerInfo } from './revenueCat';

describe('statusFromCustomerInfo', () => {
  it('maps an active non-expiring entitlement to lifetime premium', () => {
    const customerInfo = {
      entitlements: {
        active: {
          reploop_pro: {
            productIdentifier: 'reploop_pro_lifetime',
            expirationDate: null,
          },
        },
      },
    } as unknown as CustomerInfo;

    expect(statusFromCustomerInfo(customerInfo)).toEqual({
      isActive: true,
      planId: 'lifetime',
      expiresAt: null,
    });
  });

  it('keeps an active dated promotional entitlement active when its product has no plan term', () => {
    const customerInfo = {
      entitlements: {
        active: {
          reploop_pro: {
            productIdentifier: 'reploop_pro',
            expirationDate: '2126-01-01T00:00:00.000Z',
          },
        },
      },
    } as unknown as CustomerInfo;

    expect(statusFromCustomerInfo(customerInfo)).toEqual({
      isActive: true,
      planId: 'promotional',
      expiresAt: '2126-01-01T00:00:00.000Z',
    });
  });
});

describe('initializeRevenueCat', () => {
  it('updates the RevenueCat customer when the app user changes and logs out on sign-out', async () => {
    const sdk = jest.mocked(Purchases);
    process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY = 'test-android-key';
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'test-ios-key';
    sdk.isConfigured.mockResolvedValue(false);
    sdk.getAppUserID
      .mockResolvedValueOnce('anonymous')
      .mockResolvedValueOnce('athlete-1');
    sdk.isAnonymous.mockResolvedValue(false);

    await expect(initializeRevenueCat('athlete-1')).resolves.toBe(true);
    await expect(initializeRevenueCat('athlete-2')).resolves.toBe(true);
    await expect(initializeRevenueCat(null)).resolves.toBe(true);

    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.logIn).toHaveBeenNthCalledWith(1, 'athlete-1');
    expect(sdk.logIn).toHaveBeenNthCalledWith(2, 'athlete-2');
    expect(sdk.logOut).toHaveBeenCalledTimes(1);

    delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  });
});
