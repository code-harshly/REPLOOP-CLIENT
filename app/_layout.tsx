import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { ThemeProvider, useTheme } from '../src/theme/tokens';
import { localDb } from '../src/db/localDb';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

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
    async function prepare() {
      try {
        if ((localDb as any).init) {
          await (localDb as any).init();
        }
      } catch (e) {
        console.warn(e);
      } finally {
        setIsReady(true);
        await SplashScreen.hideAsync();
      }
    }
    prepare();
  }, []);

  // While not ready, the native splash screen (black bg) is shown by
  // SplashScreen.preventAutoHideAsync(). Returning null here is fine — the
  // splash covers the blank view. Do NOT render a black View here because
  // it causes a black flash when it unmounts just before the themed app mounts.
  if (!isReady) return null;

  return (
    <ThemeProvider>
      <ThemedRoot />
    </ThemeProvider>
  );
}
