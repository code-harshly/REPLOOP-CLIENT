import { useCallback, useEffect, useState } from 'react';
import { safeStorage } from '../storage/storageAdapter';

export const SLEEP_TARGET_HOURS = 8;
const SLEEP_KEY = 'reploop_sleep_logs';
const SLEEP_SESSION_KEY = 'reploop_sleep_session';

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const formatClockTime = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${suffix}`;
};

/**
 * Sleep tracking with two modes:
 *
 * 1. Automatic (bedtime mode): user taps "Start Sleep" at bedtime and
 *    "Wake Up" in the morning — duration is computed from timestamps.
 *    Works fully offline with zero permissions. Last night's sleep is
 *    attributed to the wake date so the home ring reflects the latest night.
 * 2. Manual: direct hour entry as a fallback/correction.
 */
export function useSleepLog() {
  const [sleepMap, setSleepMap] = useState<Record<string, number>>({});
  const [bedtimeISO, setBedtimeISO] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await safeStorage.getItem(SLEEP_KEY);
        if (raw) setSleepMap(JSON.parse(raw));
      } catch {
        // fresh install — no logs yet
      }
      try {
        const pending = await safeStorage.getItem(SLEEP_SESSION_KEY);
        if (pending) setBedtimeISO(pending);
      } catch {
        // no pending session
      }
    })();
  }, []);

  const persistMap = useCallback(async (next: Record<string, number>) => {
    setSleepMap(next);
    try {
      await safeStorage.setItem(SLEEP_KEY, JSON.stringify(next));
    } catch {
      // ignore — in-memory value still shown
    }
  }, []);

  const setSleepHours = useCallback(async (date: string, hours: number) => {
    const next = { ...sleepMap, [date]: Math.round(hours * 10) / 10 };
    await persistMap(next);
  }, [sleepMap, persistMap]);

  const startSleep = useCallback(async (at: Date = new Date()) => {
    const iso = at.toISOString();
    setBedtimeISO(iso);
    try {
      await safeStorage.setItem(SLEEP_SESSION_KEY, iso);
    } catch {
      // ignore
    }
  }, []);

  /** End the pending session, log computed hours under the wake date. Returns logged hours. */
  const endSleep = useCallback(async (at: Date = new Date()): Promise<number> => {
    if (!bedtimeISO) return 0;
    const ms = Math.max(0, at.getTime() - new Date(bedtimeISO).getTime());
    const hours = Math.round((ms / 3600000) * 10) / 10;
    const wakeKey = toISODate(at);
    await persistMap({ ...sleepMap, [wakeKey]: hours });
    setBedtimeISO(null);
    try {
      await safeStorage.removeItem(SLEEP_SESSION_KEY);
    } catch {
      // ignore
    }
    return hours;
  }, [bedtimeISO, sleepMap, persistMap]);

  const cancelSleep = useCallback(async () => {
    setBedtimeISO(null);
    try {
      await safeStorage.removeItem(SLEEP_SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  const todayKey = toISODate(new Date());
  const sleepHours = sleepMap[todayKey] ?? 0;
  const elapsedHours =
    bedtimeISO != null
      ? Math.max(0, Math.round(((Date.now() - new Date(bedtimeISO).getTime()) / 3600000) * 10) / 10)
      : 0;

  return {
    sleepHours,
    sleepTarget: SLEEP_TARGET_HOURS,
    setSleepHours,
    todayKey,
    bedtimeISO,
    elapsedHours,
    startSleep,
    endSleep,
    cancelSleep,
  };
}
