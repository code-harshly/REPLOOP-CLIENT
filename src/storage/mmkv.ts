import type { MMKV } from 'react-native-mmkv';

/**
 * Storage Keys enum for compile-time safety and collision prevention
 */
export const STORAGE_KEYS = {
  THEME_MODE: 'app_theme_mode',
  IS_DARK_MODE: 'app_is_dark_mode',
  CALORIE_TARGET: 'app_calorie_target',
  MACRO_TARGETS: 'app_macro_targets',
  ACTIVE_GYM_SESSION: 'app_active_gym_session',
  UNIT_PREFERENCES: 'app_unit_preferences',
} as const;

export type StorageKey = typeof STORAGE_KEYS[keyof typeof STORAGE_KEYS] | (string & {});

export type ThemePreference = 'dark' | 'light' | 'system';

export interface DailyMacroTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface ActiveGymSession {
  workoutId: string;
  workoutName: string;
  startedAt: string;
  templateId?: string;
  elapsedSeconds?: number;
  currentExerciseId?: string;
  notes?: string;
}

export interface UnitPreferences {
  weight: 'kg' | 'lbs';
  height: 'cm' | 'ft';
  water: 'ml' | 'floz';
}

/**
 * Fallback in-memory storage implementation for environments
 * where native Nitro/MMKV modules are not accessible (e.g., SSR, Jest, Node).
 */
class MemoryStorageShim {
  private map = new Map<string, string | number | boolean>();

  set(key: string, value: boolean | string | number | ArrayBuffer): void {
    if (value instanceof ArrayBuffer) return;
    this.map.set(key, value);
  }

  getString(key: string): string | undefined {
    const val = this.map.get(key);
    return typeof val === 'string' ? val : undefined;
  }

  getNumber(key: string): number | undefined {
    const val = this.map.get(key);
    return typeof val === 'number' ? val : undefined;
  }

  getBoolean(key: string): boolean | undefined {
    const val = this.map.get(key);
    return typeof val === 'boolean' ? val : undefined;
  }

  contains(key: string): boolean {
    return this.map.has(key);
  }

  remove(key: string): boolean {
    return this.map.delete(key);
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clearAll(): void {
    this.map.clear();
  }

  getAllKeys(): string[] {
    return Array.from(this.map.keys());
  }

  addOnValueChangedListener(): { remove: () => void } {
    return { remove: () => {} };
  }
}

/**
 * Initialize high-performance MMKV storage instance.
 * react-native-mmkv's native code (NitroModules) is NOT bundled in Expo Go,
 * and merely importing the package throws there — so load it lazily and
 * fall back to the in-memory shim. Real EAS builds get the native module.
 */
let mmkvInstance: MMKV | MemoryStorageShim;
let createMMKV: ((config: { id: string }) => MMKV) | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  createMMKV = require('react-native-mmkv').createMMKV;
} catch {
  createMMKV = null;
}
try {
  if (!createMMKV) throw new Error('MMKV native module unavailable');
  mmkvInstance = createMMKV({
    id: 'reploop-app-state',
  });
} catch {
  // Expected in Expo Go (no native NitroModules bundled) — prefs like theme
  // and gym-session state live in memory for the session. Silent on purpose:
  // this is a designed fallback, not an error. EAS builds use native MMKV.
  mmkvInstance = new MemoryStorageShim();
}

export const mmkv = mmkvInstance;

/**
 * Clean, high-level type-safe wrapper for MMKV key-value storage
 */
class AppStorageService {
  // Generic primitive helpers
  getString(key: StorageKey, defaultValue?: string): string | undefined {
    const val = mmkv.getString(key);
    return val !== undefined ? val : defaultValue;
  }

  setString(key: StorageKey, value: string): void {
    mmkv.set(key, value);
  }

  getNumber(key: StorageKey, defaultValue?: number): number | undefined {
    const val = mmkv.getNumber(key);
    return val !== undefined ? val : defaultValue;
  }

  setNumber(key: StorageKey, value: number): void {
    mmkv.set(key, value);
  }

  getBoolean(key: StorageKey, defaultValue?: boolean): boolean | undefined {
    const val = mmkv.getBoolean(key);
    return val !== undefined ? val : defaultValue;
  }

  setBoolean(key: StorageKey, value: boolean): void {
    mmkv.set(key, value);
  }

  // Generic JSON object helpers
  getObject<T>(key: StorageKey, defaultValue: T | null = null): T | null {
    try {
      const raw = mmkv.getString(key);
      if (!raw) return defaultValue;
      return JSON.parse(raw) as T;
    } catch (e) {
      console.error(`[MMKV] Error parsing JSON for key "${key}":`, e);
      return defaultValue;
    }
  }

  setObject<T>(key: StorageKey, value: T): void {
    try {
      if (value === null || value === undefined) {
        mmkv.remove(key);
      } else {
        mmkv.set(key, JSON.stringify(value));
      }
    } catch (e) {
      console.error(`[MMKV] Error serializing JSON for key "${key}":`, e);
    }
  }

  delete(key: StorageKey): boolean {
    return mmkv.remove(key);
  }

  remove(key: StorageKey): boolean {
    return mmkv.remove(key);
  }

  contains(key: StorageKey): boolean {
    return mmkv.contains(key);
  }

  clearAll(): void {
    mmkv.clearAll();
  }

  getAllKeys(): string[] {
    return mmkv.getAllKeys();
  }

  // ==========================================
  // Typed Domain-Specific Preference Methods
  // ==========================================

  /**
   * Theme mode (dark, light, system)
   */
  getThemeMode(): ThemePreference {
    const val = mmkv.getString(STORAGE_KEYS.THEME_MODE);
    if (val === 'dark' || val === 'light' || val === 'system') {
      return val;
    }
    return 'system';
  }

  setThemeMode(mode: ThemePreference): void {
    mmkv.set(STORAGE_KEYS.THEME_MODE, mode);
  }

  /**
   * Explicit Dark Mode boolean toggle
   */
  isDarkMode(defaultVal: boolean = true): boolean {
    const val = mmkv.getBoolean(STORAGE_KEYS.IS_DARK_MODE);
    return val !== undefined ? val : defaultVal;
  }

  setDarkMode(enabled: boolean): void {
    mmkv.set(STORAGE_KEYS.IS_DARK_MODE, enabled);
  }

  /**
   * Daily calorie target (kcal)
   */
  getDailyCalorieTarget(defaultKcal: number = 2400): number {
    const val = mmkv.getNumber(STORAGE_KEYS.CALORIE_TARGET);
    return typeof val === 'number' && !isNaN(val) ? val : defaultKcal;
  }

  setDailyCalorieTarget(calories: number): void {
    mmkv.set(STORAGE_KEYS.CALORIE_TARGET, Math.max(0, calories));
  }

  /**
   * Daily macronutrient targets (Calories, Protein, Carbs, Fat)
   */
  getDailyMacroTargets(): DailyMacroTargets {
    const defaults: DailyMacroTargets = {
      calories: 2400,
      protein: 180,
      carbs: 250,
      fat: 70,
    };
    const stored = this.getObject<DailyMacroTargets>(STORAGE_KEYS.MACRO_TARGETS);
    return stored ? { ...defaults, ...stored } : defaults;
  }

  setDailyMacroTargets(targets: Partial<DailyMacroTargets>): void {
    const current = this.getDailyMacroTargets();
    const updated: DailyMacroTargets = { ...current, ...targets };
    this.setObject(STORAGE_KEYS.MACRO_TARGETS, updated);
  }

  /**
   * Active Gym Workout Session State
   */
  getActiveGymSession(): ActiveGymSession | null {
    return this.getObject<ActiveGymSession>(STORAGE_KEYS.ACTIVE_GYM_SESSION);
  }

  setActiveGymSession(session: ActiveGymSession | null): void {
    if (!session) {
      mmkv.remove(STORAGE_KEYS.ACTIVE_GYM_SESSION);
    } else {
      this.setObject(STORAGE_KEYS.ACTIVE_GYM_SESSION, session);
    }
  }

  clearActiveGymSession(): void {
    mmkv.remove(STORAGE_KEYS.ACTIVE_GYM_SESSION);
  }

  /**
   * Unit preferences
   */
  getUnitPreferences(): UnitPreferences {
    const defaults: UnitPreferences = {
      weight: 'kg',
      height: 'cm',
      water: 'ml',
    };
    const stored = this.getObject<UnitPreferences>(STORAGE_KEYS.UNIT_PREFERENCES);
    return stored ? { ...defaults, ...stored } : defaults;
  }

  setUnitPreferences(prefs: Partial<UnitPreferences>): void {
    const current = this.getUnitPreferences();
    this.setObject(STORAGE_KEYS.UNIT_PREFERENCES, { ...current, ...prefs });
  }
}

export const appStorage = new AppStorageService();
