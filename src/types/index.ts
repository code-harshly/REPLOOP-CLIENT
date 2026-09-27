export type UnitSystem = 'metric' | 'imperial';
export type Sex = 'male' | 'female';
export type ThemeMode = 'system' | 'light' | 'dark';
export type SetType = 'warmup' | 'working' | 'failure' | 'dropset';
export type SessionStatus = 'in_progress' | 'completed';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type DietGoal = 'fat_loss' | 'muscle_gain' | 'maintenance';
export type ActivityLevel = 1 | 2 | 3 | 4 | 5; // 1.2, 1.375, 1.55, 1.725, 1.9
export type FitnessGoal = 'muscle_gain' | 'fat_loss' | 'maintenance' | 'strength';

export interface ThemeTokens {
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textDisabled: string;
  accent: string;
  onAccent: string;
  glass: string;
  /**
   * Modal/menu scrim. Must stay translucent — an opaque fill hides the screen
   * behind the overlay entirely instead of dimming it.
   */
  scrim: string;
  ringTrack: string;
  destructive: string;
  success: string;
  premium?: string;
  mintGreen: string;
  softPeach: string;
  paleLavender: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  dob: string; // ISO string YYYY-MM-DD
  sex: Sex;
  heightCm: number;
  weightKg: number;
  unitPrefs: {
    weight: 'kg' | 'lb';
    height: 'cm' | 'ft';
    water: 'ml' | 'floz';
  };
  // Complete-profile fields (optional so older stored users still parse).
  fitnessGoal?: FitnessGoal;
  activityLevel?: ActivityLevel;
  profileCompleted?: boolean;
  dobSet?: boolean;
  sexSet?: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface ConsentRecord {
  id: string;
  userId: string;
  type: 'terms' | 'privacy' | 'data_processing' | 'disclaimer';
  documentVersion: string;
  acceptedAt: string;
  ip?: string;
}

export interface Exercise {
  id: string;
  slug: string;
  name: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  category: 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'other';
  libraryVersion: number;
}

export interface WorkoutTemplate {
  id: string;
  userId: string;
  name: string;
  notes?: string;
  sortOrder: number;
  exercises: TemplateExercise[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface TemplateExercise {
  id: string;
  templateId: string;
  exerciseId: string;
  plannedSets: number;
  sortOrder: number;
}

export interface WorkoutSession {
  id: string;
  userId: string;
  templateId?: string | null;
  name: string;
  notes?: string;
  exerciseNotes?: Record<string, string>;
  startedAt: string;
  endedAt?: string | null;
  durationSeconds: number;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface LoggedSet {
  id: string;
  userId: string;
  sessionId: string;
  exerciseId: string;
  setIndex: number;
  weightKg: number;
  reps: number;
  type: SetType;
  completed?: boolean;
  note?: string;
  performedAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface DietProfile {
  id: string;
  userId: string;
  goal: DietGoal;
  activityLevel: ActivityLevel;
  calorieTarget: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  isManualOverride: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface CustomFood {
  id: string;
  userId: string;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface Recipe {
  id: string;
  userId: string;
  name: string;
  totalGrams: number;
  totalKcal: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  items: RecipeItem[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface RecipeItem {
  id: string;
  recipeId: string;
  foodName: string;
  grams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  sortOrder: number;
}

export interface FoodLog {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  mealSlot: MealSlot;
  name: string;
  sourceType: 'usda' | 'custom' | 'recipe';
  sourceRef?: string;
  grams?: number | null;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  loggedAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface WaterLog {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  amountMl: number;
  loggedAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
}

export interface SyncMutation {
  mutationId: string;
  entity:
    | 'session'
    | 'set'
    | 'template'
    | 'dietProfile'
    | 'customFood'
    | 'recipe'
    | 'foodLog'
    | 'waterLog'
    | 'consent'
    | 'user';
  entityId: string;
  op: 'upsert' | 'delete';
  payload: any;
  createdAt: string;
  attempts: number;
}

export interface SyncPushRequest {
  mutations: SyncMutation[];
}

export interface SyncPushResponse {
  results: {
    mutationId: string;
    status: 'applied' | 'rejected' | 'already_processed';
    serverSeq?: number;
    error?: string;
  }[];
  newServerSeq: number;
}

export interface SyncPullResponse {
  rows: {
    entity: string;
    data: any;
    serverSeq: number;
    deletedAt?: string | null;
  }[];
  nextCursor: number;
  hasMore: boolean;
}
