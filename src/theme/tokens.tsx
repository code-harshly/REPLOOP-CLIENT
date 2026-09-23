import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { ThemeTokens, ThemeMode } from '../types';
import { safeStorage } from '../storage/storageAdapter';

export const LIGHT_THEME: ThemeTokens = {
  bg: '#F8F9FA',
  surface: '#FFFFFF',
  surfaceElevated: '#F1F3F5',
  border: '#E5E7EB',
  textPrimary: '#111827',
  textSecondary: '#6B7280',
  textDisabled: '#9CA3AF',
  accent: '#1A73E8',
  onAccent: '#FFFFFF',
  glass: 'rgba(255, 255, 255, 0.85)',
  ringTrack: '#E5E7EB',
  destructive: '#EF4444',
  success: '#10B981',
};

export const DARK_THEME: ThemeTokens = {
  bg: '#0B0D10',
  surface: '#121418',
  surfaceElevated: '#181A20',
  border: '#232730',
  textPrimary: '#F3F4F6',
  textSecondary: '#9CA3AF',
  textDisabled: '#4B5563',
  accent: '#1A73E8',
  onAccent: '#FFFFFF',
  glass: 'rgba(18, 20, 24, 0.85)',
  ringTrack: '#1F242D',
  destructive: '#EF4444',
  success: '#10B981',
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

  useEffect(() => {
    const loadMode = async () => {
      try {
        const stored = await safeStorage.getItem(THEME_STORAGE_KEY);
        if (stored === 'light' || stored === 'dark' || stored === 'system') {
          setModeState(stored as ThemeMode);
        }
      } catch {
        // ignore
      }
    };
    loadMode();
  }, []);

  const setMode = (newMode: ThemeMode) => {
    setModeState(newMode);
    try {
      safeStorage.setItem(THEME_STORAGE_KEY, newMode);
    } catch {
      // ignore
    }
  };

  const resolvedMode: 'light' | 'dark' =
    mode === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : mode;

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
