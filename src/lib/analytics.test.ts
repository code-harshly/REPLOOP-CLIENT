jest.mock('posthog-react-native', () => ({
  PostHog: jest.fn().mockImplementation(() => ({
    capture: jest.fn(),
    debug: jest.fn(),
    flush: jest.fn().mockResolvedValue(undefined),
    on: jest.fn(),
    optIn: jest.fn().mockResolvedValue(undefined),
    optOut: jest.fn().mockResolvedValue(undefined),
  })),
}));

jest.mock('../storage/storageAdapter', () => ({
  safeStorage: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('analytics', () => {
  const originalToken = process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN;

  const loadAnalytics = (): {
    analytics: typeof import('./analytics');
    PostHog: jest.Mock;
    safeStorage: { getItem: jest.Mock };
  } => {
    let analytics!: typeof import('./analytics');
    let PostHog!: jest.Mock;
    let safeStorage!: { getItem: jest.Mock };
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      analytics = require('./analytics') as typeof import('./analytics');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      PostHog = require('posthog-react-native').PostHog as jest.Mock;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      safeStorage = require('../storage/storageAdapter').safeStorage as {
        getItem: jest.Mock;
      };
    });
    return { analytics, PostHog, safeStorage };
  };

  beforeEach(() => {
    jest.resetModules();
    process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN = 'phc_test';
  });

  afterAll(() => {
    if (originalToken === undefined) {
      delete process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN;
    } else {
      process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN = originalToken;
    }
  });

  it('enables default analytics and captures only explicit events', async () => {
    const { analytics, PostHog } = loadAnalytics();

    await expect(analytics.initializeAnalytics()).resolves.toBe(true);
    expect(analytics.isAnalyticsEnabled()).toBe(true);

    analytics.captureAnalyticsEvent('purchase_succeeded', { billing_cycle: 'annual' });
    const client = PostHog.mock.results[0].value;
    expect(client.capture).toHaveBeenCalledWith('app_opened');
    expect(client.capture).toHaveBeenCalledWith('purchase_succeeded', {
      billing_cycle: 'annual',
    });
    expect(client.flush).toHaveBeenCalled();
  });

  it('restores opt-out and stops subsequent events', async () => {
    const loaded = loadAnalytics();
    const { analytics, PostHog, safeStorage } = loaded;
    safeStorage.getItem.mockResolvedValue('false');

    await analytics.initializeAnalytics();

    const client = PostHog.mock.results[0].value;
    expect(analytics.isAnalyticsEnabled()).toBe(false);
    expect(client.optOut).toHaveBeenCalledTimes(1);
    expect(client.capture).not.toHaveBeenCalled();

    analytics.captureAnalyticsEvent('paywall_viewed');
    expect(client.capture).not.toHaveBeenCalled();
  });
});
