import React, { createContext, useContext } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/tokens';

/**
 * Full-screen frosted surface for overlays that should feel layered *over* the
 * app rather than replacing it — the alternative is a hard cut to solid
 * `tokens.bg`, which reads as the app crashing.
 */
const FrostedContext = createContext(false);

/**
 * True when the current subtree is rendered inside a `FrostedOverlay`.
 *
 * `Screen` uses this to drop its own opaque background, so a screen lifted onto
 * a frosted overlay becomes transparent automatically. Without it, threading a
 * `transparent` flag through every screen would be the only alternative — and
 * easy to forget on the next screen someone adds.
 */
export const useFrostedSurface = (): boolean => useContext(FrostedContext);

/**
 * Android only renders a real backdrop blur on API 31+. Below that expo-blur
 * falls back to nothing, which would leave a translucent panel with the sharp
 * screen showing through it. So on older Android the scrim goes nearly opaque
 * and the overlay behaves like the solid surface it replaced.
 */
export const hasNativeBlur = (): boolean =>
  Platform.OS !== 'android' || Number(Platform.Version) >= 31;

/**
 * Scrim laid over the blur. Tuned so body text clears WCAG AA even in the worst
 * case — a fully white patch of the screen behind, in dark mode, still leaves
 * 9.3:1 against #FFFFFF. Exported so that guarantee is tested, not assumed.
 */
export const frostedScrim = (mode: 'light' | 'dark', blur: boolean): string => {
  if (!blur) {
    return mode === 'dark' ? 'rgba(0,0,0,0.94)' : 'rgba(255,255,255,0.96)';
  }
  return mode === 'dark' ? 'rgba(0,0,0,0.72)' : 'rgba(255,255,255,0.78)';
};

export const FrostedOverlay: React.FC<{
  children: React.ReactNode;
  /** Blur strength. Higher smears more. */
  intensity?: number;
}> = ({ children, intensity = 90 }) => {
  const { resolvedMode } = useTheme();
  const scrim = frostedScrim(resolvedMode, hasNativeBlur());

  return (
    <FrostedContext.Provider value>
      <BlurView
        intensity={intensity}
        tint={resolvedMode === 'dark' ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      >
        {/* Sits between the blur and the content. Keeps body text comfortably
            above WCAG AA against whatever the blurred screen happens to be,
            while still letting the shapes read through. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]} />
        {children}
      </BlurView>
    </FrostedContext.Provider>
  );
};

