import Purchases from 'react-native-purchases';
import { initializeRevenueCat } from './revenueCat';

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
