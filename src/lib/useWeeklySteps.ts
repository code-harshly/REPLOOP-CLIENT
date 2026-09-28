import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { safeStorage } from '../storage/storageAdapter';

export interface DaySteps {
  day: string;
  steps: number;
  date: string; // YYYY-MM-DD
}

export const STEP_GOAL = 8000;
const STEPS_KEY = 'reploop_weekly_steps';
const GOAL_KEY = 'reploop_step_goal';
const MIN_GOAL = 1000;
const MAX_GOAL = 50000;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 7-day window ending today: [{ day, date }] */
const buildWeek = (today: Date): { day: string; date: string }[] =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - i));
    return { day: DAY_NAMES[d.getDay()], date: toISODate(d) };
  });

/**
 * Live step counter backed by the real device pedometer (expo-sensors).
 *
 * - iOS: true 7-day history via getStepCountAsync (Core Motion) + live updates.
 * - Android: getStepCountAsync is iOS-only, so past days come from persisted
 *   buckets while today's count accumulates live via watchStepCount.
 * - Web / simulator / denied permission: falls back to persisted buckets
 *   (zeros for fresh installs — no fabricated data).
 *
 * Both Home and Muscle Analysis share the same storage key, so counts agree.
 */
export function useWeeklySteps() {
  const [weeklySteps, setWeeklySteps] = useState<DaySteps[]>(() =>
    buildWeek(new Date()).map(({ day, date }) => ({ day, date, steps: 0 }))
  );
  const [isLive, setIsLive] = useState(false);
  const [stepGoal, setStepGoalState] = useState(STEP_GOAL);
  const baseTodayRef = useRef(0);

  useEffect(() => {
    let mounted = true;
    let subscription: { remove: () => void } | undefined;

    (async () => {
      const week = buildWeek(new Date());
      let stored: Record<string, number> = {};
      try {
        stored = JSON.parse((await safeStorage.getItem(STEPS_KEY)) || '{}');
      } catch {
        stored = {};
      }
      try {
        const savedGoal = parseInt((await safeStorage.getItem(GOAL_KEY)) || '', 10);
        if (mounted && Number.isFinite(savedGoal)) {
          setStepGoalState(Math.min(MAX_GOAL, Math.max(MIN_GOAL, savedGoal)));
        }
      } catch {
        // keep default goal
      }
      const storedFor = (date: string) =>
        typeof stored[date] === 'number' ? stored[date] : 0;

      try {
        const { Pedometer } = await import('expo-sensors');
        const available = await Pedometer.isAvailableAsync().catch(() => false);
        if (!available || !mounted) {
          if (mounted) {
            setWeeklySteps(week.map(({ day, date }) => ({ day, date, steps: storedFor(date) })));
          }
          return;
        }

        try {
          await Pedometer.requestPermissionsAsync();
        } catch {
          // proceed anyway — queries below will throw and fall back per-day
        }

        const now = new Date();
        let days: DaySteps[];
        if (Platform.OS === 'ios') {
          // Real on-device history (Core Motion keeps ~7 days).
          days = await Promise.all(
            week.map(async ({ day, date }, idx) => {
              const start = new Date(`${date}T00:00:00`);
              const end = idx === week.length - 1 ? now : new Date(start.getTime() + 24 * 60 * 60 * 1000);
              try {
                const res = await Pedometer.getStepCountAsync(start, end);
                return { day, date, steps: res?.steps ?? storedFor(date) };
              } catch {
                return { day, date, steps: storedFor(date) };
              }
            })
          );
        } else {
          // Android: no history API — trust persisted buckets.
          days = week.map(({ day, date }) => ({ day, date, steps: storedFor(date) }));
        }

        if (!mounted) return;
        setWeeklySteps(days);
        baseTodayRef.current = days[days.length - 1].steps;

        // Live foreground updates (session-relative on both platforms).
        // Throttled: pedometer can fire in bursts while walking; skip identical
        // totals so we don't re-render + persist on every callback.
        try {
          subscription = Pedometer.watchStepCount((result) => {
            if (!mounted) return;
            const total = baseTodayRef.current + (result?.steps ?? 0);
            setWeeklySteps((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.steps === total) return prev;
              return prev.map((d, i) => (i === prev.length - 1 ? { ...d, steps: total } : d));
            });
          });
          setIsLive(true);
        } catch {
          // live updates unavailable — history/buckets still shown
        }
      } catch {
        if (mounted) {
          setWeeklySteps(week.map(({ day, date }) => ({ day, date, steps: storedFor(date) })));
        }
      }
    })();

    return () => {
      mounted = false;
      try {
        subscription?.remove();
      } catch {
        // ignore
      }
    };
  }, []);

  // Persist buckets so Android keeps accumulated history across restarts.
  // Debounced: step callbacks arrive in bursts — persist at most once per 5s
  // instead of an AsyncStorage write on every render.
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      const map: Record<string, number> = {};
      weeklySteps.forEach((d) => {
        map[d.date] = d.steps;
      });
      safeStorage.setItem(STEPS_KEY, JSON.stringify(map)).catch(() => {});
    }, 5000);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [weeklySteps]);

  const todaySteps = weeklySteps.length > 0 ? weeklySteps[weeklySteps.length - 1].steps : 0;
  const weeklyTotal = weeklySteps.reduce((sum, d) => sum + d.steps, 0);

  const setStepGoal = (goal: number) => {
    const clamped = Math.min(MAX_GOAL, Math.max(MIN_GOAL, Math.round(goal) || STEP_GOAL));
    setStepGoalState(clamped);
    safeStorage.setItem(GOAL_KEY, String(clamped)).catch(() => {});
  };

  return { weeklySteps, todaySteps, weeklyTotal, stepGoal, setStepGoal, isLive };
}
