import { PostHog } from 'posthog-react-native';
import { safeStorage } from '../storage/storageAdapter';

const projectToken = (process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN ?? '').trim();
const host =
  (process.env.EXPO_PUBLIC_POSTHOG_HOST ?? '').trim() || 'https://us.i.posthog.com';
const analyticsPreferenceKey = 'reploop_analytics_enabled_v1';

let client: PostHog | null = null;
let enabled = false;
let initialized = false;
let initialization: Promise<boolean> | null = null;
let errorListenerAttached = false;

function logPostHogDeliveryError(error: unknown): void {
  if (!(error instanceof Error)) {
    console.warn('[PostHog] Delivery error.', String(error));
    return;
  }
  const details = error as Error & {
    endpoint?: string;
    requestId?: string;
    response?: { status?: number };
    drops?: unknown[];
    retryExhausted?: string[];
  };
  console.warn('[PostHog] Delivery error.', {
    message: details.message,
    endpoint: details.endpoint,
    status: details.response?.status,
    requestId: details.requestId,
    droppedEvents: details.drops?.length,
    retryExhaustedEvents: details.retryExhausted?.length,
  });
}

function getClient(): PostHog | null {
  if (!projectToken) return null;
  client ??= new PostHog(projectToken, {
    host,
    captureAppLifecycleEvents: false,
    enableSessionReplay: false,
    persistence: 'file',
  });
  if (!errorListenerAttached) {
    client.on('error', logPostHogDeliveryError);
    errorListenerAttached = true;
  }
  if (__DEV__) client.debug(true);
  return client;
}

function flushEvents(analytics: PostHog): void {
  void analytics.flush().catch((error: unknown) => {
    console.warn('[PostHog] Event flush failed.', error);
  });
}

export function isAnalyticsConfigured(): boolean {
  return Boolean(projectToken);
}

export function isAnalyticsEnabled(): boolean {
  return initialized && enabled;
}

export async function initializeAnalytics(): Promise<boolean> {
  if (initialization) return initialization;
  initialization = (async () => {
    const analytics = getClient();
    if (!analytics) {
      initialized = true;
      enabled = false;
      return false;
    }

    const preference = await safeStorage.getItem(analyticsPreferenceKey);
    enabled = preference !== 'false';
    if (enabled) {
      await analytics.optIn();
      analytics.capture('app_opened');
      await analytics.flush();
    } else {
      await analytics.optOut();
    }
    initialized = true;
    return true;
  })();

  try {
    return await initialization;
  } catch (error) {
    initialization = null;
    throw error;
  }
}

export async function setAnalyticsEnabled(nextEnabled: boolean): Promise<void> {
  const analytics = getClient();
  if (!analytics) throw new Error('PostHog is not configured.');

  await safeStorage.setItem(analyticsPreferenceKey, String(nextEnabled));
  if (nextEnabled) {
    await analytics.optIn();
  } else {
    await analytics.optOut();
  }
  enabled = nextEnabled;
  initialized = true;
}

export function captureAnalyticsEvent(
  event: 'paywall_viewed' | 'purchase_flow_started' | 'purchase_succeeded' | 'purchase_cancelled' | 'purchase_failed',
  properties?: { billing_cycle?: 'annual' | 'monthly' },
): void {
  if (!initialized || !enabled || !client) return;
  client.capture(event, properties);
  flushEvents(client);
}
