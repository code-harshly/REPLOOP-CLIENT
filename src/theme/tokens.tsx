import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import { ThemeTokens, ThemeMode } from '../types';
import { safeStorage } from '../storage/storageAdapter';

export const LIGHT_THEME: ThemeTokens = {
  bg: '#FFFFFF',              // Primary background (white)
  surface: '#FFFFFF',         // Card surface (white)
  surfaceElevated: '#FFFFFF', // Off-white elevated surfaces
  border: '#E5E5E5',          // Softer borders for light mode
  textPrimary: '#0A0A0A',     // Near-black primary text
  textSecondary: '#666666',   // Medium gray secondary text
  textDisabled: '#C8C8C8',    // Light gray disabled text
  accent: '#0A0A0A',          // Black accent
  onAccent: '#FFFFFF',        // White text on accent
  glass: '#FFFFFF',           // Solid opaque surface
  // Dims the dashboard to mid-grey so a white sheet/menu separates from it.
  scrim: 'rgba(0, 0, 0, 0.45)',
  ringTrack: '#E5E7EB',
  destructive: '#EF4444',
  success: '#10B981',
  premium: '#C9A84C',         // Muted gold for light backgrounds
  mintGreen: '#D5EBE7',
  softPeach: '#F9DCC4',
  paleLavender: '#E5DEF0',
};

export const DARK_THEME: ThemeTokens = {
  bg: '#000000',              // Deep near-black background
  surface: '#000000',         // Distinct solid card surface
  surfaceElevated: '#000000', // Distinct solid elevated elements
  border: '#333333',          // Crisp solid dark borders
  textPrimary: '#FFFFFF',     // Off-white primary text
  textSecondary: '#A0A0A0',   // Muted gray secondary text
  textDisabled: '#44444A',    // Dark disabled text
  accent: '#FFFFFF',          // White accent (inverted from black)
  onAccent: '#000000',        // Dark text on white accent
  glass: '#000000',           // Solid opaque surface (no glassmorphism/transparency)
  // The background here is already #000, so a black scrim cannot darken it
  // further. What it does is pull the white content behind down to grey, which
  // lets the pure-black sheet read as a cutout.
  scrim: 'rgba(0, 0, 0, 0.55)',
  ringTrack: '#2E2E34',
  destructive: '#F87171',
  success: '#34D399',
  premium: '#FFD700',         // Gold pops on dark backgrounds
  mintGreen: '#D5EBE7',
  softPeach: '#F9DCC4',
  paleLavender: '#E5DEF0',
};

export const REPLOOP_LIGHT_COLORS = {
  white: '#FFFFFF',
  black: '#0A0A0A',
  lightGray: '#F5F5F5',
  gray: '#888888',
  lightBorder: '#EEEEEE',
  gold: '#C9A84C',
  red: '#EF4444',
  green: '#10B981',
};

export const REPLOOP_DARK_COLORS = {
  bg: '#0C0C0E',
  surface: '#18181C',
  elevated: '#222228',
  border: '#2E2E34',
  gold: '#FFD700',
  red: '#F87171',
  green: '#34D399',
};

interface ThemeContextType {
  mode: ThemeMode;
  resolvedMode: 'light' | 'dark';
  tokens: ThemeTokens;
  setMode: (mode: ThemeMode) => void;
}

const THEME_STORAGE_KEY = 'reploop_device_theme_mode';

const ThemeContext = createContext<ThemeContextType>({
  mode: 'system',
  resolvedMode: 'dark',
  tokens: DARK_THEME,
  setMode: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const userChangedModeRef = useRef(false);

  useEffect(() => {
    let active = true;
    const loadMode = async () => {
      try {
        const stored = await safeStorage.getItem(THEME_STORAGE_KEY);
        if (
          active &&
          !userChangedModeRef.current &&
          (stored === 'light' || stored === 'dark' || stored === 'system')
        ) {
          setModeState(stored as ThemeMode);
        }
      } catch {
        // ignore
      }
    };
    void loadMode();
    return () => {
      active = false;
    };
  }, []);

  const setMode = (newMode: ThemeMode) => {
    userChangedModeRef.current = true;
    setModeState(newMode);
    void safeStorage.setItem(THEME_STORAGE_KEY, newMode);
  };

  // Resolve actual mode: explicit user choice overrides system
  const resolvedMode: 'light' | 'dark' =
    mode === 'system'
      ? (systemColorScheme === 'dark' ? 'dark' : 'light')
      : mode;

  const tokens = resolvedMode === 'dark' ? DARK_THEME : LIGHT_THEME;

  return (
    <ThemeContext.Provider value={{ mode, resolvedMode, tokens, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  return useContext(ThemeContext);
}
