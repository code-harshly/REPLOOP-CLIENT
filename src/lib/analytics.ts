import { PostHog } from 'posthog-react-native';
import { safeStorage } from '../storage/storageAdapter';

export type AnalyticsEventProperties = {
  signup_completed: { provider: 'email' | 'google' | 'apple' };
  workout_logged: {
    unit: 'kg' | 'lbs';
    sets_count: number;
    duration_minutes: number;
  };
  diet_logged: {
    meal_type?: string;
    calories: number;
    input_method: 'manual' | 'ai_scan' | 'quick_add';
  };
  ai_diagnostic_clicked: {
    source: 'inline_diagnostic' | 'direct_chat';
    trigger_type?: string;
  };
  paywall_viewed: { source: string };
  subscription_started: {
    plan_id: string;
    currency: string;
    price: number;
  };
};

export type AnalyticsEventName = keyof AnalyticsEventProperties;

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
  try {
    void analytics.flush().catch(logPostHogDeliveryError);
  } catch (error) {
    logPostHogDeliveryError(error);
  }
}

export function isAnalyticsConfigured(): boolean {
  return Boolean(projectToken);
}

export function isAnalyticsEnabled(): boolean {
  return initialized && enabled;
}

export function getAnalyticsClient(): PostHog | null {
  return client;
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

export function captureAnalyticsEvent<Event extends AnalyticsEventName>(
  event: Event,
  properties: AnalyticsEventProperties[Event],
): void {
  if (!initialized || !enabled || !client) return;
  try {
    client.capture(event, properties);
    flushEvents(client);
  } catch (error) {
    logPostHogDeliveryError(error);
  }
}

export function identifyAnalyticsUser(userId: string, email: string): void {
  if (!initialized || !enabled || !client) return;
  try {
    client.identify(userId, { email });
  } catch (error) {
    logPostHogDeliveryError(error);
  }
}

export function resetAnalyticsIdentity(): void {
  if (!client) return;
  try {
    client.reset();
  } catch (error) {
    logPostHogDeliveryError(error);
  }
}
