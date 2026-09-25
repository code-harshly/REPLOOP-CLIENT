/**
 * Strongly typed database schema interfaces for Reploop Offline-First Database
 */

export interface Exercise {
  id: string;
  name: string;
  target_muscle: string;
  equipment: string;
  instructions: string;
}

export type CreateExerciseInput = Omit<Exercise, 'id'> & { id?: string };
export type UpdateExerciseInput = Partial<Omit<Exercise, 'id'>>;

export interface Food {
  id: string;
  name: string;
  serving_size: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export type CreateFoodInput = Omit<Food, 'id'> & { id?: string };
export type UpdateFoodInput = Partial<Omit<Food, 'id'>>;

export interface Workout {
  id: string;
  date: string; // ISO8601
  duration_seconds: number;
  notes: string;
}

export type CreateWorkoutInput = Omit<Workout, 'id'> & { id?: string };
export type UpdateWorkoutInput = Partial<Omit<Workout, 'id'>>;

export interface WorkoutSet {
  id: string;
  workout_id: string;
  exercise_id: string;
  set_number: number;
  reps: number;
  weight: number;
  completed: number; // 0 or 1 for SQLite boolean
}

export type CreateWorkoutSetInput = Omit<WorkoutSet, 'id' | 'completed'> & {
  id?: string;
  completed?: number | boolean;
};
export type UpdateWorkoutSetInput = Omit<Partial<WorkoutSet>, 'id' | 'workout_id' | 'completed'> & {
  completed?: number | boolean;
};

export interface WorkoutSetWithExercise extends WorkoutSet {
  exercise_name?: string;
  target_muscle?: string;
  equipment?: string;
}

export interface WorkoutWithSets extends Workout {
  sets: WorkoutSetWithExercise[];
}

export interface Meal {
  id: string;
  date: string; // ISO8601
  meal_type: string; // 'breakfast' | 'lunch' | 'dinner' | 'snack' | custom
}

export type CreateMealInput = Omit<Meal, 'id'> & { id?: string };
export type UpdateMealInput = Partial<Omit<Meal, 'id'>>;

export interface MealItem {
  id: string;
  meal_id: string;
  food_id: string;
  quantity: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export type CreateMealItemInput = Omit<MealItem, 'id'> & { id?: string };
export type UpdateMealItemInput = Partial<Omit<MealItem, 'id' | 'meal_id'>>;

export interface MealItemWithFood extends MealItem {
  food_name?: string;
  serving_size?: string;
}

export interface MealWithItems extends Meal {
  items: MealItemWithFood[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
}

export interface DailyMacroSummary {
  date: string;
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  mealCount: number;
  itemCount: number;
}
