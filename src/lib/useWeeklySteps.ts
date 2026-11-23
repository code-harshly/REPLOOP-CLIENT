import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { safeStorage } from '../storage/storageAdapter';
import {
  buildLocalStepWeek,
  hasStepHealthAccess,
  readStepHealthWeek,
  requestStepHealthPermission,
  type DaySteps,
} from './stepHealthData';

export type { DaySteps } from './stepHealthData';

export const STEP_GOAL = 8000;
const STEPS_KEY = 'reploop_weekly_steps';
const GOAL_KEY = 'reploop_step_goal';
const MIN_GOAL = 1000;
const MAX_GOAL = 50000;

interface WeeklyStepsValue {
  weeklySteps: DaySteps[];
  todaySteps: number;
  weeklyTotal: number;
  stepGoal: number;
  setStepGoal: (goal: number) => void;
  isLive: boolean;
  hasStepHistoryAccess: boolean;
  isRequestingStepHistoryAccess: boolean;
  requestStepHistoryAccess: () => Promise<void>;
}

const WeeklyStepsContext = createContext<WeeklyStepsValue | null>(null);
let cachedWeek: DaySteps[] | null = null;
let cachedGoal: number | null = null;

const sameWeek = (a: DaySteps[], b: DaySteps[]) =>
  a.length === b.length &&
  a.every((day, index) => day.date === b[index].date && day.steps === b[index].steps);

const sameDateValues = (days: DaySteps[], steps: DaySteps[]) => {
  const values = new Map(steps.map((day) => [day.date, day.steps]));
  return days.map((day) => ({
    ...day,
    steps: values.get(day.date) ?? day.steps,
  }));
};

export const mergeLiveStepReading = (currentTotal: number, liveSteps: number, previousLiveSteps: number) => {
  const stepDelta = Math.max(0, liveSteps - previousLiveSteps);
  return {
    total: Math.max(currentTotal + stepDelta, currentTotal),
    previousLiveSteps: liveSteps,
  };
};

const maxDateValues = (days: DaySteps[], steps: DaySteps[]) => {
  const values = new Map(steps.map((day) => [day.date, day.steps]));
  return days.map((day) => ({
    ...day,
    steps: Math.max(day.steps, values.get(day.date) ?? 0),
  }));
};

const readStoredWeek = async (): Promise<DaySteps[]> => {
  let stored: Record<string, number> = {};
  try {
    stored = JSON.parse((await safeStorage.getItem(STEPS_KEY)) || '{}');
  } catch (error) {
    console.warn('[steps] Could not read saved step totals:', error);
  }
  return buildLocalStepWeek().map((day) => ({
    ...day,
    steps: Number.isFinite(stored[day.date]) ? Math.max(0, stored[day.date]) : 0,
  }));
};

const persistWeek = async (week: DaySteps[]) => {
  const stored = Object.fromEntries(week.map((day) => [day.date, day.steps]));
  try {
    await safeStorage.setItem(STEPS_KEY, JSON.stringify(stored));
  } catch (error) {
    console.warn('[steps] Could not save step totals:', error);
  }
};

function useWeeklyStepsState(): WeeklyStepsValue {
  const [weeklySteps, setWeeklySteps] = useState<DaySteps[]>(() => {
    const today = buildLocalStepWeek()[6].date;
    return cachedWeek?.[6]?.date === today ? cachedWeek : buildLocalStepWeek();
  });
  const [isLive, setIsLive] = useState(false);
  const [hasStepHistoryAccess, setHasStepHistoryAccess] = useState(false);
  const [isRequestingStepHistoryAccess, setIsRequestingStepHistoryAccess] = useState(false);
  const [stepGoal, setStepGoalState] = useState(cachedGoal ?? STEP_GOAL);
  const weekRef = useRef(weeklySteps);
  const liveBaseRef = useRef(weeklySteps[6]?.steps ?? 0);
  const lastLiveStepCountRef = useRef(0);
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const healthAccessRef = useRef(false);
  const refreshTotalsRef = useRef<() => Promise<void>>(async () => {});

  const updateWeek = (next: DaySteps[]) => {
    weekRef.current = next;
    cachedWeek = next;
    setWeeklySteps((previous) => (sameWeek(previous, next) ? previous : next));
  };

  const requestStepHistoryAccess = async () => {
    setIsRequestingStepHistoryAccess(true);
    try {
      const granted = await requestStepHealthPermission();
      healthAccessRef.current = granted;
      setHasStepHistoryAccess(granted);
      if (granted) await refreshTotalsRef.current();
    } finally {
      setIsRequestingStepHistoryAccess(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    let sensorAvailable = false;
    let subscription: { remove: () => void } | null = null;
    let pedometer: typeof import('expo-sensors').Pedometer | null = null;

    const loadGoal = async () => {
      try {
        const saved = Number.parseInt((await safeStorage.getItem(GOAL_KEY)) || '', 10);
        if (!mounted || !Number.isFinite(saved)) return;
        const clamped = Math.min(MAX_GOAL, Math.max(MIN_GOAL, saved));
        cachedGoal = clamped;
        setStepGoalState((previous) => (previous === clamped ? previous : clamped));
      } catch (error) {
        console.warn('[steps] Could not read saved step goal:', error);
      }
    };

    const refreshTotals = async () => {
      const todayKey = buildLocalStepWeek()[6].date;
      let next = weekRef.current;
      if (next[6]?.date !== todayKey) {
        const freshWeek = buildLocalStepWeek();
        next = sameDateValues(freshWeek, next);
        updateWeek(next);
        liveBaseRef.current = next[6].steps;
      }

      if (healthAccessRef.current) {
        try {
          const fromHealth = await readStepHealthWeek();
          if (mounted && fromHealth) {
            next = maxDateValues(fromHealth, next);
            updateWeek(next);
            liveBaseRef.current = next[6].steps;
            setIsLive(true);
            return;
          }
        } catch (error) {
          console.warn('[steps] Could not refresh OS step history:', error);
        }
      }

      if (pedometer && sensorAvailable) {
        try {
          const week = buildLocalStepWeek();
          const fromSensor = await Promise.all(week.map(async (day, index) => {
            const start = new Date(`${day.date}T00:00:00`);
            const end = index === week.length - 1
              ? new Date()
              : new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
            try {
              const result = await pedometer!.getStepCountAsync(start, end);
              return { ...day, steps: result.steps };
            } catch {
              return { ...day, steps: next.find((item) => item.date === day.date)?.steps ?? 0 };
            }
          }));
          if (mounted) {
            next = sameDateValues(fromSensor, next);
            updateWeek(next);
            liveBaseRef.current = next[6].steps;
          }
        } catch (error) {
          console.warn('[steps] Could not read pedometer history:', error);
        }
      }
    };
    refreshTotalsRef.current = refreshTotals;

    const stopPedometer = () => {
      subscription?.remove();
      subscription = null;
    };

    const startPedometer = () => {
      if (!mounted || !sensorAvailable || !pedometer || subscription) return;
      lastLiveStepCountRef.current = 0;
      liveBaseRef.current = weekRef.current[6]?.steps ?? 0;
      try {
        subscription = pedometer.watchStepCount((result) => {
          if (!mounted) return;
          const currentWeek = weekRef.current;
          const todayKey = buildLocalStepWeek()[6].date;
          if (currentWeek[6]?.date !== todayKey) {
            const newWeek = sameDateValues(buildLocalStepWeek(), currentWeek);
            updateWeek(newWeek);
            liveBaseRef.current = newWeek[6].steps;
          }

          const nextReading = mergeLiveStepReading(
            liveBaseRef.current,
            Number.isFinite(result.steps) ? result.steps : 0,
            lastLiveStepCountRef.current,
          );
          lastLiveStepCountRef.current = nextReading.previousLiveSteps;
          liveBaseRef.current = nextReading.total;

          const next = currentWeek.map((day, index) =>
            index === currentWeek.length - 1
              ? { ...day, steps: Math.max(day.steps, nextReading.total) }
              : day
          );
          updateWeek(next);
          setIsLive(true);
        });
      } catch (error) {
        console.warn('[steps] Could not start live pedometer updates:', error);
      }
    };

    const initialize = async () => {
      const storedWeek = await readStoredWeek();
      if (!mounted) return;
      updateWeek(sameDateValues(storedWeek, weekRef.current));
      await loadGoal();

      try {
        healthAccessRef.current = await hasStepHealthAccess();
      } catch (error) {
        console.warn('[steps] Could not check OS health permission:', error);
      }
      if (!mounted) return;
      setHasStepHistoryAccess(healthAccessRef.current);

      try {
        const sensors = await import('expo-sensors');
        pedometer = sensors.Pedometer;
        sensorAvailable = await pedometer.isAvailableAsync();
        if (sensorAvailable) {
          const permission = await pedometer.requestPermissionsAsync();
          sensorAvailable = permission.granted;
        }
      } catch (error) {
        console.warn('[steps] Pedometer is unavailable:', error);
      }

      await refreshTotals();
      if (!mounted) return;
      setIsLive(healthAccessRef.current || sensorAvailable);
      startPedometer();
    };

    void initialize().catch((error) => {
      console.error('[steps] Initialization failed:', error);
    });

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshTotals().then(startPedometer).catch((error) => {
          console.error('[steps] Foreground refresh failed:', error);
        });
      } else {
        stopPedometer();
        void persistWeek(weekRef.current);
      }
    });

    return () => {
      mounted = false;
      stopPedometer();
      appStateSubscription.remove();
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, []);

  useEffect(() => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      void persistWeek(weeklySteps);
    }, 5000);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [weeklySteps]);

  const todaySteps = weeklySteps[weeklySteps.length - 1]?.steps ?? 0;
  const weeklyTotal = weeklySteps.reduce((sum, day) => sum + day.steps, 0);

  const setStepGoal = (goal: number) => {
    const clamped = Math.min(MAX_GOAL, Math.max(MIN_GOAL, Math.round(goal) || STEP_GOAL));
    cachedGoal = clamped;
    setStepGoalState((previous) => (previous === clamped ? previous : clamped));
    safeStorage.setItem(GOAL_KEY, String(clamped)).catch((error) => {
      console.warn('[steps] Could not save step goal:', error);
    });
  };

  return {
    weeklySteps,
    todaySteps,
    weeklyTotal,
    stepGoal,
    setStepGoal,
    isLive,
    hasStepHistoryAccess,
    isRequestingStepHistoryAccess,
    requestStepHistoryAccess,
  };
}

export const WeeklyStepsProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const steps = useWeeklyStepsState();
  return React.createElement(WeeklyStepsContext.Provider, { value: steps }, children);
};

export function useWeeklySteps(): WeeklyStepsValue {
  const steps = useContext(WeeklyStepsContext);
  if (!steps) {
    throw new Error('useWeeklySteps must be used within WeeklyStepsProvider');
  }
  return steps;
}
