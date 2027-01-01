import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { PostHogProvider } from 'posthog-react-native';
import { ThemeProvider, useTheme } from '../src/theme/tokens';
import { localDb } from '../src/db/localDb';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  addRevenueCatCustomerInfoListener,
  getRevenueCatStatus,
  initializeRevenueCat,
} from '../src/lib/revenueCat';
import { getAnalyticsClient, initializeAnalytics } from '../src/lib/analytics';

// Keep splash visible until app is ready.
// Background color is set to black in app.json splash config.
SplashScreen.preventAutoHideAsync();

// Inner component so it can consume the ThemeContext
function ThemedStack() {
  const { resolvedMode, tokens } = useTheme();
  return (
    <>
      <StatusBar style={resolvedMode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          // Match the app background so there's no flash on screen transition
          contentStyle: {
            backgroundColor: tokens.bg,
          },
          // Disable the default animation to avoid white flash between screens
          animation: 'none',
        }}
      >
        <Stack.Screen name="index" />
      </Stack>
    </>
  );
}

function ThemedRoot() {
  const { tokens } = useTheme();
  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: tokens.bg }}>
      <ThemedStack />
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let removeRevenueCatListener: (() => void) | null = null;
    let removeLocalDbListener: (() => void) | null = null;
    async function prepare() {
      try {
        try {
          const configured = await initializeAnalytics();
          if (!configured) {
            console.warn('[PostHog] Missing project token in the app bundle.');
          }
        } catch (error) {
          console.warn('[PostHog] Initialization failed.', error);
        }

        if ((localDb as any).init) {
          await (localDb as any).init();
        }
        let revenueCatUserId = localDb.getUser()?.id ?? null;
        const syncCustomerInfoToLocalUser = async () => {
          const status = await getRevenueCatStatus();
          const user = localDb.getUser();
          if (!status || !user) return;
          localDb.setUser({
            ...user,
            premiumPlan: status.isActive ? status.planId : null,
            premiumExpiresAt: status.isActive ? status.expiresAt : null,
            updatedAt: new Date().toISOString(),
          });
        };
        const revenueCatReady = await initializeRevenueCat(revenueCatUserId);
        removeLocalDbListener = localDb.subscribe(() => {
          const nextUserId = localDb.getUser()?.id ?? null;
          if (nextUserId === revenueCatUserId) return;
          revenueCatUserId = nextUserId;
          void initializeRevenueCat(nextUserId)
            .then(async (initialized) => {
              if (initialized) await syncCustomerInfoToLocalUser();
            })
            .catch((error: unknown) => {
              console.warn('[RevenueCat] Could not update customer identity or entitlement.', error);
            });
        });
        removeRevenueCatListener = addRevenueCatCustomerInfoListener((status) => {
          const user = localDb.getUser();
          if (!user) return;
          localDb.setUser({
            ...user,
            premiumPlan: status.isActive ? status.planId : null,
            premiumExpiresAt: status.isActive ? status.expiresAt : null,
            updatedAt: new Date().toISOString(),
          });
        });
        if (revenueCatReady) await syncCustomerInfoToLocalUser();
      } catch (e) {
        console.warn(e);
      } finally {
        setIsReady(true);
        await SplashScreen.hideAsync();
      }
    }
    prepare();
    return () => {
      removeRevenueCatListener?.();
      removeLocalDbListener?.();
    };
  }, []);

  // While not ready, the native splash screen (black bg) is shown by
  // SplashScreen.preventAutoHideAsync(). Returning null here is fine — the
  // splash covers the blank view. Do NOT render a black View here because
  // it causes a black flash when it unmounts just before the themed app mounts.
  if (!isReady) return null;

  const app = (
    <ThemeProvider>
      <ThemedRoot />
    </ThemeProvider>
  );
  const analyticsClient = getAnalyticsClient();
  return analyticsClient ? (
    <PostHogProvider
      client={analyticsClient}
      autocapture={{ captureScreens: false, captureTouches: false }}
    >
      {app}
    </PostHogProvider>
  ) : app;
}
