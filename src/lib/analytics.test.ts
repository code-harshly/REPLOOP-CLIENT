jest.mock('posthog-react-native', () => ({
  PostHog: jest.fn().mockImplementation(() => ({
    capture: jest.fn(),
    debug: jest.fn(),
    flush: jest.fn().mockResolvedValue(undefined),
    identify: jest.fn(),
    on: jest.fn(),
    optIn: jest.fn().mockResolvedValue(undefined),
    optOut: jest.fn().mockResolvedValue(undefined),
    reset: jest.fn(),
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

  it('enables analytics and captures only the explicit funnel events', async () => {
    const { analytics, PostHog } = loadAnalytics();

    await expect(analytics.initializeAnalytics()).resolves.toBe(true);
    expect(analytics.isAnalyticsEnabled()).toBe(true);

    analytics.captureAnalyticsEvent('workout_logged', {
      unit: 'kg',
      sets_count: 12,
      duration_minutes: 45,
    });
    analytics.captureAnalyticsEvent('paywall_viewed', { source: 'settings' });
    const client = PostHog.mock.results[0].value;
    expect(client.capture).toHaveBeenCalledWith('workout_logged', {
      unit: 'kg',
      sets_count: 12,
      duration_minutes: 45,
    });
    expect(client.capture).toHaveBeenCalledWith('paywall_viewed', { source: 'settings' });
    expect(client.capture).not.toHaveBeenCalledWith('app_opened');
    expect(client.flush).toHaveBeenCalled();
  });

  it('identifies authenticated users and resets identity on logout', async () => {
    const { analytics, PostHog } = loadAnalytics();
    await analytics.initializeAnalytics();

    analytics.identifyAnalyticsUser('user-123', 'athlete@example.com');
    analytics.resetAnalyticsIdentity();

    const client = PostHog.mock.results[0].value;
    expect(client.identify).toHaveBeenCalledWith('user-123', { email: 'athlete@example.com' });
    expect(client.reset).toHaveBeenCalledTimes(1);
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

    analytics.captureAnalyticsEvent('paywall_viewed', { source: 'settings' });
    analytics.resetAnalyticsIdentity();
    expect(client.capture).not.toHaveBeenCalled();
    expect(client.reset).toHaveBeenCalledTimes(1);
  });

  it('keeps event capture safe after offline initialization fails', async () => {
    const { analytics, PostHog, safeStorage } = loadAnalytics();
    safeStorage.getItem.mockRejectedValue(new Error('offline'));

    await expect(analytics.initializeAnalytics()).rejects.toThrow('offline');
    expect(() => {
      analytics.captureAnalyticsEvent('paywall_viewed', { source: 'settings' });
    }).not.toThrow();
    expect(PostHog.mock.results[0].value.capture).not.toHaveBeenCalled();
  });
});
