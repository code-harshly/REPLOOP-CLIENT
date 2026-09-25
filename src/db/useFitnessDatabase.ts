import { useState, useEffect, useCallback, useRef } from 'react';
import { initDatabase } from './database';
import * as dao from './dao';
import {
  Exercise,
  Food,
  Workout,
  WorkoutWithSets,
  WorkoutSetWithExercise,
  MealWithItems,
  DailyMacroSummary,
  CreateWorkoutSetInput,
  UpdateWorkoutSetInput,
  CreateMealInput,
  CreateMealItemInput,
} from './schema';
import { appStorage } from '../storage/mmkv';

/**
 * Hook to asynchronously initialize SQLite database on app startup
 */
export function useDatabaseReady() {
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        await initDatabase();
        if (isMounted) {
          setIsReady(true);
          setIsLoading(false);
        }
      } catch (err) {
        console.error('[useDatabaseReady] Error initializing database:', err);
        if (isMounted) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setIsLoading(false);
        }
      }
    }

    initialize();

    return () => {
      isMounted = false;
    };
  }, []);

  return { isReady, isLoading, error };
}

/**
 * Fast indexed lookup hook for exercises with debouncing
 */
export function useExerciseSearch(query: string, debounceMs: number = 120) {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const results = await dao.searchExercises(query);
        if (isMounted) {
          setExercises(results);
          setIsSearching(false);
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setIsSearching(false);
        }
      }
    }, debounceMs);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [query, debounceMs]);

  return { exercises, isSearching, error };
}

/**
 * Fast indexed lookup hook for foods with debouncing
 */
export function useFoodSearch(query: string, debounceMs: number = 120) {
  const [foods, setFoods] = useState<Food[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const results = await dao.searchFoods(query);
        if (isMounted) {
          setFoods(results);
          setIsSearching(false);
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setIsSearching(false);
        }
      }
    }, debounceMs);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [query, debounceMs]);

  return { foods, isSearching, error };
}

/**
 * Full-featured Workout Logging Hook
 * Provides complete CRUD operations for active workouts and sets,
 * synchronizing state with MMKV active session for instant crash resilience.
 */
export function useWorkoutLogger(initialWorkoutId?: string) {
  const [workout, setWorkout] = useState<WorkoutWithSets | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(initialWorkoutId));
  const [error, setError] = useState<Error | null>(null);

  // Load existing workout if ID is provided
  const loadWorkout = useCallback(async (id: string) => {
    setIsLoading(true);
    try {
      const data = await dao.getWorkoutById(id);
      setWorkout(data);
      if (data) {
        // Sync with MMKV active session
        appStorage.setActiveGymSession({
          workoutId: data.id,
          workoutName: data.notes || 'Workout Session',
          startedAt: data.date,
          elapsedSeconds: data.duration_seconds,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialWorkoutId) {
      loadWorkout(initialWorkoutId);
    }
  }, [initialWorkoutId, loadWorkout]);

  // Start new workout
  const startWorkout = useCallback(async (notes: string = 'Gym Session') => {
    setIsLoading(true);
    try {
      const created = await dao.createWorkout({
        date: new Date().toISOString(),
        duration_seconds: 0,
        notes,
      });

      const fullWorkout: WorkoutWithSets = { ...created, sets: [] };
      setWorkout(fullWorkout);

      appStorage.setActiveGymSession({
        workoutId: created.id,
        workoutName: notes,
        startedAt: created.date,
        elapsedSeconds: 0,
      });

      return fullWorkout;
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Add set to active workout
  const addSet = useCallback(
    async (exerciseId: string, reps: number, weight: number) => {
      if (!workout) throw new Error('No active workout to add set to.');

      const nextSetNumber =
        workout.sets.filter((s) => s.exercise_id === exerciseId).length + 1;

      const newSet = await dao.createWorkoutSet({
        workout_id: workout.id,
        exercise_id: exerciseId,
        set_number: nextSetNumber,
        reps,
        weight,
        completed: 0,
      });

      // Reload sets to get joined exercise details
      const updatedSets = await dao.getSetsForWorkout(workout.id);
      setWorkout((prev) => (prev ? { ...prev, sets: updatedSets } : prev));
      return newSet;
    },
    [workout]
  );

  // Update set details (reps, weight, completed status)
  const updateSet = useCallback(
    async (setId: string, input: UpdateWorkoutSetInput) => {
      if (!workout) return;

      await dao.updateWorkoutSet(setId, input);
      const updatedSets = await dao.getSetsForWorkout(workout.id);
      setWorkout((prev) => (prev ? { ...prev, sets: updatedSets } : prev));
    },
    [workout]
  );

  // Toggle set completion
  const toggleSetComplete = useCallback(
    async (setId: string) => {
      if (!workout) return;
      const target = workout.sets.find((s) => s.id === setId);
      if (!target) return;

      const nextCompleted = target.completed === 1 ? 0 : 1;
      await dao.updateWorkoutSet(setId, { completed: nextCompleted });

      setWorkout((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          sets: prev.sets.map((s) =>
            s.id === setId ? { ...s, completed: nextCompleted } : s
          ),
        };
      });
    },
    [workout]
  );

  // Delete a set
  const deleteSet = useCallback(
    async (setId: string) => {
      if (!workout) return;
      await dao.deleteWorkoutSet(setId);
      setWorkout((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          sets: prev.sets.filter((s) => s.id !== setId),
        };
      });
    },
    [workout]
  );

  // Update duration / notes
  const updateWorkoutSession = useCallback(
    async (durationSeconds?: number, notes?: string) => {
      if (!workout) return;
      const updated = await dao.updateWorkout(workout.id, {
        duration_seconds: durationSeconds ?? workout.duration_seconds,
        notes: notes ?? workout.notes,
      });
      setWorkout((prev) => (prev ? { ...prev, ...updated } : prev));
    },
    [workout]
  );

  // Finish workout & clear MMKV active session state
  const finishWorkout = useCallback(
    async (finalDurationSeconds?: number) => {
      if (!workout) return;
      const duration = finalDurationSeconds ?? workout.duration_seconds;
      await dao.updateWorkout(workout.id, { duration_seconds: duration });
      appStorage.clearActiveGymSession();
    },
    [workout]
  );

  // Delete entire workout
  const discardWorkout = useCallback(async () => {
    if (!workout) return;
    await dao.deleteWorkout(workout.id);
    appStorage.clearActiveGymSession();
    setWorkout(null);
  }, [workout]);

  return {
    workout,
    isLoading,
    error,
    startWorkout,
    loadWorkout,
    addSet,
    updateSet,
    toggleSetComplete,
    deleteSet,
    updateWorkoutSession,
    finishWorkout,
    discardWorkout,
  };
}

/**
 * Reactive Daily Macronutrient Summary Hook
 * Performs aggregate calculations and keeps meals & macro totals in sync.
 */
export function useDailyMacroSummary(dateISO: string) {
  const [summary, setSummary] = useState<DailyMacroSummary>({
    date: dateISO.split('T')[0],
    totalCalories: 0,
    totalProtein: 0,
    totalCarbs: 0,
    totalFat: 0,
    mealCount: 0,
    itemCount: 0,
  });
  const [meals, setMeals] = useState<MealWithItems[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchDailyData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [sum, dayMeals] = await Promise.all([
        dao.getDailyMacroSummary(dateISO),
        dao.getMealsByDate(dateISO),
      ]);
      setSummary(sum);
      setMeals(dayMeals);
    } catch (err) {
      console.error('[useDailyMacroSummary] Error fetching macros:', err);
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, [dateISO]);

  useEffect(() => {
    fetchDailyData();
  }, [fetchDailyData]);

  // Log a new meal
  const logMeal = useCallback(
    async (mealType: string, items: CreateMealItemInput[] = []) => {
      try {
        const created = await dao.createMeal(
          { date: dateISO, meal_type: mealType },
          items
        );
        await fetchDailyData();
        return created;
      } catch (err) {
        setError(err instanceof Error ? err : new Error(String(err)));
        throw err;
      }
    },
    [dateISO, fetchDailyData]
  );

  // Add item to meal
  const addItemToMeal = useCallback(
    async (mealId: string, item: CreateMealItemInput) => {
      try {
        const created = await dao.addMealItem(mealId, item);
        await fetchDailyData();
        return created;
      } catch (err) {
        setError(err instanceof Error ? err : new Error(String(err)));
        throw err;
      }
    },
    [fetchDailyData]
  );

  // Remove meal item
  const removeItem = useCallback(
    async (itemId: string) => {
      try {
        await dao.deleteMealItem(itemId);
        await fetchDailyData();
      } catch (err) {
        setError(err instanceof Error ? err : new Error(String(err)));
        throw err;
      }
    },
    [fetchDailyData]
  );

  // Remove entire meal
  const removeMeal = useCallback(
    async (mealId: string) => {
      try {
        await dao.deleteMeal(mealId);
        await fetchDailyData();
      } catch (err) {
        setError(err instanceof Error ? err : new Error(String(err)));
        throw err;
      }
    },
    [fetchDailyData]
  );

  return {
    summary,
    meals,
    isLoading,
    error,
    refetch: fetchDailyData,
    logMeal,
    addItemToMeal,
    removeItem,
    removeMeal,
  };
}
