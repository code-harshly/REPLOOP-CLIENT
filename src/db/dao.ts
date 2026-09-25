import { getDatabase, generateUUID } from './database';
import {
  Exercise,
  CreateExerciseInput,
  Food,
  CreateFoodInput,
  Workout,
  CreateWorkoutInput,
  UpdateWorkoutInput,
  WorkoutSet,
  CreateWorkoutSetInput,
  UpdateWorkoutSetInput,
  WorkoutSetWithExercise,
  WorkoutWithSets,
  Meal,
  CreateMealInput,
  UpdateMealInput,
  MealItem,
  CreateMealItemInput,
  UpdateMealItemInput,
  MealWithItems,
  DailyMacroSummary,
} from './schema';

// ==========================================
// 1. FAST INDEXED SEARCH (Sub-10ms UI Autocomplete)
// ==========================================

/**
 * Fast search exercises by name or target muscle utilizing `idx_exercises_name`
 * Results prioritize exact/prefix name matches first.
 */
export async function searchExercises(query: string, limit: number = 20): Promise<Exercise[]> {
  const db = await getDatabase();
  const trimmed = query.trim();

  if (!trimmed) {
    return db.getAllAsync<Exercise>(
      'SELECT * FROM exercises ORDER BY name ASC LIMIT ?;',
      [limit]
    );
  }

  const prefixPattern = `${trimmed}%`;
  const containsPattern = `%${trimmed}%`;

  return db.getAllAsync<Exercise>(
    `SELECT * FROM exercises
     WHERE name LIKE ? OR target_muscle LIKE ?
     ORDER BY 
       CASE 
         WHEN name LIKE ? THEN 0
         WHEN name LIKE ? THEN 1
         ELSE 2
       END,
       name ASC
     LIMIT ?;`,
    [containsPattern, containsPattern, prefixPattern, containsPattern, limit]
  );
}

/**
 * Fast search foods by name utilizing `idx_foods_name`
 */
export async function searchFoods(query: string, limit: number = 25): Promise<Food[]> {
  const db = await getDatabase();
  const trimmed = query.trim();

  if (!trimmed) {
    return db.getAllAsync<Food>(
      'SELECT * FROM foods ORDER BY name ASC LIMIT ?;',
      [limit]
    );
  }

  const prefixPattern = `${trimmed}%`;
  const containsPattern = `%${trimmed}%`;

  return db.getAllAsync<Food>(
    `SELECT * FROM foods
     WHERE name LIKE ?
     ORDER BY 
       CASE 
         WHEN name LIKE ? THEN 0
         ELSE 1
       END,
       name ASC
     LIMIT ?;`,
    [containsPattern, prefixPattern, limit]
  );
}

/**
 * Insert a custom exercise
 */
export async function createExercise(input: CreateExerciseInput): Promise<Exercise> {
  const db = await getDatabase();
  const id = input.id || generateUUID();

  await db.runAsync(
    `INSERT INTO exercises (id, name, target_muscle, equipment, instructions)
     VALUES (?, ?, ?, ?, ?);`,
    [id, input.name, input.target_muscle, input.equipment, input.instructions]
  );

  return {
    id,
    name: input.name,
    target_muscle: input.target_muscle,
    equipment: input.equipment,
    instructions: input.instructions,
  };
}

/**
 * Insert a custom food item
 */
export async function createFood(input: CreateFoodInput): Promise<Food> {
  const db = await getDatabase();
  const id = input.id || generateUUID();

  await db.runAsync(
    `INSERT INTO foods (id, name, serving_size, calories, protein, carbs, fat)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      id,
      input.name,
      input.serving_size,
      input.calories,
      input.protein,
      input.carbs,
      input.fat,
    ]
  );

  return {
    id,
    name: input.name,
    serving_size: input.serving_size,
    calories: input.calories,
    protein: input.protein,
    carbs: input.carbs,
    fat: input.fat,
  };
}

// ==========================================
// 2. WORKOUT LOGGING & SETS (Full CRUD Operations)
// ==========================================

/**
 * Create a new workout session
 */
export async function createWorkout(input: CreateWorkoutInput): Promise<Workout> {
  const db = await getDatabase();
  const id = input.id || generateUUID();
  const date = input.date || new Date().toISOString();
  const durationSeconds = input.duration_seconds ?? 0;
  const notes = input.notes ?? '';

  await db.runAsync(
    `INSERT INTO workouts (id, date, duration_seconds, notes)
     VALUES (?, ?, ?, ?);`,
    [id, date, durationSeconds, notes]
  );

  return {
    id,
    date,
    duration_seconds: durationSeconds,
    notes,
  };
}

/**
 * Read workout by ID including all associated sets & exercise details
 */
export async function getWorkoutById(id: string): Promise<WorkoutWithSets | null> {
  const db = await getDatabase();
  const workout = await db.getFirstAsync<Workout>(
    'SELECT * FROM workouts WHERE id = ?;',
    [id]
  );

  if (!workout) return null;

  const sets = await getSetsForWorkout(id);
  return { ...workout, sets };
}

/**
 * Query workouts with optional date filtering and pagination
 */
export async function getWorkouts(options?: {
  date?: string;
  limit?: number;
  offset?: number;
}): Promise<WorkoutWithSets[]> {
  const db = await getDatabase();
  const limit = options?.limit ?? 50;
  const offset = options?.offset ?? 0;

  let workouts: Workout[] = [];
  if (options?.date) {
    const datePrefix = options.date.split('T')[0] + '%';
    workouts = await db.getAllAsync<Workout>(
      `SELECT * FROM workouts WHERE date LIKE ? ORDER BY date DESC LIMIT ? OFFSET ?;`,
      [datePrefix, limit, offset]
    );
  } else {
    workouts = await db.getAllAsync<Workout>(
      `SELECT * FROM workouts ORDER BY date DESC LIMIT ? OFFSET ?;`,
      [limit, offset]
    );
  }

  const result: WorkoutWithSets[] = [];
  for (const w of workouts) {
    const sets = await getSetsForWorkout(w.id);
    result.push({ ...w, sets });
  }

  return result;
}

/**
 * Update an existing workout session
 */
export async function updateWorkout(id: string, input: UpdateWorkoutInput): Promise<Workout> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<Workout>('SELECT * FROM workouts WHERE id = ?;', [id]);
  if (!existing) {
    throw new Error(`[Database] Workout with id "${id}" not found.`);
  }

  const updated: Workout = {
    id,
    date: input.date ?? existing.date,
    duration_seconds: input.duration_seconds ?? existing.duration_seconds,
    notes: input.notes ?? existing.notes,
  };

  await db.runAsync(
    `UPDATE workouts SET date = ?, duration_seconds = ?, notes = ? WHERE id = ?;`,
    [updated.date, updated.duration_seconds, updated.notes, id]
  );

  return updated;
}

/**
 * Delete a workout session and cascade delete its sets
 */
export async function deleteWorkout(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM workouts WHERE id = ?;', [id]);
}

/**
 * Create a new set within a workout
 */
export async function createWorkoutSet(input: CreateWorkoutSetInput): Promise<WorkoutSet> {
  const db = await getDatabase();
  const id = input.id || generateUUID();
  const completedInt = input.completed === true || input.completed === 1 ? 1 : 0;

  await db.runAsync(
    `INSERT INTO workout_sets (id, workout_id, exercise_id, set_number, reps, weight, completed)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      id,
      input.workout_id,
      input.exercise_id,
      input.set_number,
      input.reps ?? 0,
      input.weight ?? 0.0,
      completedInt,
    ]
  );

  return {
    id,
    workout_id: input.workout_id,
    exercise_id: input.exercise_id,
    set_number: input.set_number,
    reps: input.reps ?? 0,
    weight: input.weight ?? 0.0,
    completed: completedInt,
  };
}

/**
 * Update an existing workout set
 */
export async function updateWorkoutSet(id: string, input: UpdateWorkoutSetInput): Promise<WorkoutSet> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<WorkoutSet>('SELECT * FROM workout_sets WHERE id = ?;', [id]);
  if (!existing) {
    throw new Error(`[Database] WorkoutSet with id "${id}" not found.`);
  }

  const completedInt =
    input.completed !== undefined
      ? input.completed === true || input.completed === 1
        ? 1
        : 0
      : existing.completed;

  const updated: WorkoutSet = {
    id,
    workout_id: existing.workout_id,
    exercise_id: input.exercise_id ?? existing.exercise_id,
    set_number: input.set_number ?? existing.set_number,
    reps: input.reps ?? existing.reps,
    weight: input.weight ?? existing.weight,
    completed: completedInt,
  };

  await db.runAsync(
    `UPDATE workout_sets 
     SET exercise_id = ?, set_number = ?, reps = ?, weight = ?, completed = ?
     WHERE id = ?;`,
    [
      updated.exercise_id,
      updated.set_number,
      updated.reps,
      updated.weight,
      updated.completed,
      id,
    ]
  );

  return updated;
}

/**
 * Delete a specific workout set
 */
export async function deleteWorkoutSet(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM workout_sets WHERE id = ?;', [id]);
}

/**
 * Retrieve all sets for a workout with enriched exercise data
 */
export async function getSetsForWorkout(workoutId: string): Promise<WorkoutSetWithExercise[]> {
  const db = await getDatabase();
  return db.getAllAsync<WorkoutSetWithExercise>(
    `SELECT 
       ws.id,
       ws.workout_id,
       ws.exercise_id,
       ws.set_number,
       ws.reps,
       ws.weight,
       ws.completed,
       e.name AS exercise_name,
       e.target_muscle,
       e.equipment
     FROM workout_sets ws
     LEFT JOIN exercises e ON ws.exercise_id = e.id
     WHERE ws.workout_id = ?
     ORDER BY ws.set_number ASC;`,
    [workoutId]
  );
}

// ==========================================
// 3. MEALS & DAILY MACRO AGGREGATION
// ==========================================

/**
 * Create a meal with optional initial items
 */
export async function createMeal(
  input: CreateMealInput,
  items: CreateMealItemInput[] = []
): Promise<MealWithItems> {
  const db = await getDatabase();
  const mealId = input.id || generateUUID();
  const date = input.date || new Date().toISOString();
  const mealType = input.meal_type || 'snack';

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO meals (id, date, meal_type) VALUES (?, ?, ?);`,
      [mealId, date, mealType]
    );

    for (const item of items) {
      const itemId = item.id || generateUUID();
      await txn.runAsync(
        `INSERT INTO meal_items (id, meal_id, food_id, quantity, calories, protein, carbs, fat)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          itemId,
          mealId,
          item.food_id,
          item.quantity ?? 1.0,
          item.calories ?? 0.0,
          item.protein ?? 0.0,
          item.carbs ?? 0.0,
          item.fat ?? 0.0,
        ]
      );
    }
  });

  const fullMeal = await getMealById(mealId);
  if (!fullMeal) {
    throw new Error(`[Database] Failed to retrieve newly created meal "${mealId}".`);
  }
  return fullMeal;
}

/**
 * Read meal by ID including items and nutritional sums
 */
export async function getMealById(id: string): Promise<MealWithItems | null> {
  const db = await getDatabase();
  const meal = await db.getFirstAsync<Meal>('SELECT * FROM meals WHERE id = ?;', [id]);
  if (!meal) return null;

  const items = await db.getAllAsync<MealItem & { food_name?: string; serving_size?: string }>(
    `SELECT 
       mi.*,
       f.name AS food_name,
       f.serving_size
     FROM meal_items mi
     LEFT JOIN foods f ON mi.food_id = f.id
     WHERE mi.meal_id = ?;`,
    [id]
  );

  let totalCalories = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;

  for (const item of items) {
    totalCalories += item.calories;
    totalProtein += item.protein;
    totalCarbs += item.carbs;
    totalFat += item.fat;
  }

  return {
    ...meal,
    items,
    totalCalories: Math.round(totalCalories * 10) / 10,
    totalProtein: Math.round(totalProtein * 10) / 10,
    totalCarbs: Math.round(totalCarbs * 10) / 10,
    totalFat: Math.round(totalFat * 10) / 10,
  };
}

/**
 * Get all meals for a specific date (YYYY-MM-DD)
 */
export async function getMealsByDate(dateISO: string): Promise<MealWithItems[]> {
  const db = await getDatabase();
  const datePrefix = dateISO.split('T')[0] + '%';

  const meals = await db.getAllAsync<Meal>(
    'SELECT * FROM meals WHERE date LIKE ? ORDER BY date ASC;',
    [datePrefix]
  );

  const result: MealWithItems[] = [];
  for (const m of meals) {
    const full = await getMealById(m.id);
    if (full) result.push(full);
  }

  return result;
}

/**
 * Add an item to an existing meal
 */
export async function addMealItem(mealId: string, item: CreateMealItemInput): Promise<MealItem> {
  const db = await getDatabase();
  const id = item.id || generateUUID();

  await db.runAsync(
    `INSERT INTO meal_items (id, meal_id, food_id, quantity, calories, protein, carbs, fat)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      id,
      mealId,
      item.food_id,
      item.quantity ?? 1.0,
      item.calories ?? 0.0,
      item.protein ?? 0.0,
      item.carbs ?? 0.0,
      item.fat ?? 0.0,
    ]
  );

  return {
    id,
    meal_id: mealId,
    food_id: item.food_id,
    quantity: item.quantity ?? 1.0,
    calories: item.calories ?? 0.0,
    protein: item.protein ?? 0.0,
    carbs: item.carbs ?? 0.0,
    fat: item.fat ?? 0.0,
  };
}

/**
 * Update an existing meal item
 */
export async function updateMealItem(id: string, input: UpdateMealItemInput): Promise<MealItem> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<MealItem>('SELECT * FROM meal_items WHERE id = ?;', [id]);
  if (!existing) {
    throw new Error(`[Database] MealItem with id "${id}" not found.`);
  }

  const updated: MealItem = {
    id,
    meal_id: existing.meal_id,
    food_id: input.food_id ?? existing.food_id,
    quantity: input.quantity ?? existing.quantity,
    calories: input.calories ?? existing.calories,
    protein: input.protein ?? existing.protein,
    carbs: input.carbs ?? existing.carbs,
    fat: input.fat ?? existing.fat,
  };

  await db.runAsync(
    `UPDATE meal_items
     SET food_id = ?, quantity = ?, calories = ?, protein = ?, carbs = ?, fat = ?
     WHERE id = ?;`,
    [
      updated.food_id,
      updated.quantity,
      updated.calories,
      updated.protein,
      updated.carbs,
      updated.fat,
      id,
    ]
  );

  return updated;
}

/**
 * Delete a meal item
 */
export async function deleteMealItem(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM meal_items WHERE id = ?;', [id]);
}

/**
 * Delete a meal and its cascading items
 */
export async function deleteMeal(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM meals WHERE id = ?;', [id]);
}

/**
 * High-performance aggregate query for daily macronutrient totals.
 * Calculates total calories, protein, carbs, and fat consumed on any given date.
 */
export async function getDailyMacroSummary(dateISO: string): Promise<DailyMacroSummary> {
  const db = await getDatabase();
  const dateFormatted = dateISO.split('T')[0];
  const datePrefix = `${dateFormatted}%`;

  const row = await db.getFirstAsync<{
    totalCalories: number | null;
    totalProtein: number | null;
    totalCarbs: number | null;
    totalFat: number | null;
    mealCount: number;
    itemCount: number;
  }>(
    `SELECT 
       COALESCE(ROUND(SUM(mi.calories), 1), 0.0) AS totalCalories,
       COALESCE(ROUND(SUM(mi.protein), 1), 0.0) AS totalProtein,
       COALESCE(ROUND(SUM(mi.carbs), 1), 0.0) AS totalCarbs,
       COALESCE(ROUND(SUM(mi.fat), 1), 0.0) AS totalFat,
       COUNT(DISTINCT m.id) AS mealCount,
       COUNT(mi.id) AS itemCount
     FROM meals m
     LEFT JOIN meal_items mi ON m.id = mi.meal_id
     WHERE m.date LIKE ?;`,
    [datePrefix]
  );

  return {
    date: dateFormatted,
    totalCalories: row?.totalCalories ?? 0.0,
    totalProtein: row?.totalProtein ?? 0.0,
    totalCarbs: row?.totalCarbs ?? 0.0,
    totalFat: row?.totalFat ?? 0.0,
    mealCount: row?.mealCount ?? 0,
    itemCount: row?.itemCount ?? 0,
  };
}
