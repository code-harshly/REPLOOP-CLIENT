export type UnitSystem = 'metric' | 'imperial';
export type Sex = 'male' | 'female';
export type ThemeMode = 'system' | 'light' | 'dark';
export type SetType = 'warmup' | 'working' | 'failure' | 'dropset';
export type SessionStatus = 'in_progress' | 'completed';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type DietGoal = 'fat_loss' | 'muscle_gain' | 'maintenance';
export type ActivityLevel = 1 | 2 | 3 | 4 | 5; // 1.2, 1.375, 1.55, 1.725, 1.9
export type FitnessGoal = 'muscle_gain' | 'fat_loss' | 'maintenance' | 'strength';
export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';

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
  avatarUrl?: string | null;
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
  fitnessLevel?: FitnessLevel;
  activityLevel?: ActivityLevel;
  profileCompleted?: boolean;
  /** Leaderboard cohort; gymId is set only for the gym cohort. */
  leaderboardCohort?: 'gym' | 'home';
  leaderboardGymId?: string | null;
  leaderboardGymName?: string;
  leaderboardGymCity?: string;
  leaderboardOptIn?: boolean;
  onboardingPlan?: {
    goalType: 'cut' | 'maintain' | 'recomp' | 'bulk';
    targetWeightKg: number;
    lossPace: 'steady' | 'balanced' | 'focused';
    autoAdjustCalories: boolean;
  };
  dobSet?: boolean;
  sexSet?: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  serverSeq?: number;
  /** Premium membership (stub billing — Google Play Billing later). */
  premiumPlan?: 'monthly' | 'yearly' | 'lifetime' | 'promotional' | null;
  /** ISO expiry of the active subscription. Absent = never subscribed. */
  premiumExpiresAt?: string | null;
}

export interface ConsentRecord {
  id: string;
  userId: string;
  type: 'terms' | 'privacy' | 'data_processing' | 'disclaimer' | 'coach_sharing';
  documentVersion: string;
  acceptedAt: string;
  withdrawnAt?: string;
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
  repdbId?: string;
  description?: string;
  difficulty?: string;
  instructions?: string[];
  tips?: string[];
  met?: number | null;
  images?: {
    main?: string;
    start?: string;
    peak?: string;
  };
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
  /** Coach user id when this template was assigned by a coach. */
  assignedBy?: string | null;
  /**
   * Explore catalog id when this template was copied from Explore
   * (e.g. 'explore_home_push_power'). Unset for user-created templates.
   * Used to mark catalog items as already added and guard duplicates.
   */
  sourceExploreId?: string | null;
}

export interface TemplateExercise {
  id: string;
  templateId: string;
  exerciseId: string;
  plannedSets: number;
  sortOrder: number;
  /** Target reps per set (optional coach prescription; ignored if unset). */
  plannedReps?: number | null;
  /** Target load in kg (optional coach prescription; ignored if unset). */
  plannedWeightKg?: number | null;
  /** Per-exercise coaching note (cue, tempo, RPE…). */
  note?: string | null;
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
  /** Coach user id when this recipe was assigned by a coach. */
  assignedBy?: string | null;
  /** Optional user note saved with a self-made meal (≤500 chars). */
  notes?: string | null;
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
  /** Optional note carried over when logging a meal with a note. */
  notes?: string | null;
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

/** One body-weight point per day. Recorded automatically whenever the
 * profile weight changes, so the coach gets a real weight history. */
export interface BodyMeasurement {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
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
    | 'bodyMeasurement'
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

// ── Coach pairing + chat (mirrors COACH/supabase/coach_schema.sql) ──

export type CoachLinkStatus = 'pending' | 'active' | 'revoked' | 'expired';

export type SharingScope = 'workouts' | 'nutrition' | 'body';

export interface CoachClientLink {
  coachId: string;
  clientId: string;
  status: CoachLinkStatus;
  invitedBy: 'coach' | 'client';
  sharingScope: SharingScope[];
  /** Optional note sent with a Connect request (≤500 chars). */
  requestMessage?: string | null;
  /** Display name attached to a pairing request (≤100 chars). */
  requestName?: string | null;
  /** WhatsApp contact attached to a pairing request (≤200 chars). */
  requestContact?: string | null;
  /** Free-text goals attached to a pairing request (≤500 chars). */
  requestGoals?: string | null;
  /** Coach-chosen program length in months (v5; default 3). Drives expires_at. */
  programMonths?: number | null;
  /** Set on accept — the program clock starts here. */
  activatedAt?: string | null;
  /** Generated: activated_at + program_months. Null until accepted. */
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CoachCard {
  id: string;
  name: string;
  avatarUrl?: string | null;
  gym: string;
  specialties: string[];
  bio: string;
  description: string;
  inviteCode: string;
}

export interface ChatMessage {
  id: string;
  coachId: string;
  clientId: string;
  senderId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
  /** 'text' = human chat, 'system' = coach-update card (see CoachUpdateMeta). */
  kind: 'text' | 'system';
  meta?: CoachUpdateMeta | null;
}

/**
 * Frozen snapshot behind a coach-update system message. Stored in
 * messages.meta so the "View changes" card renders even if the underlying
 * template/recipe/targets are edited or deleted later.
 */
export interface CoachUpdateMeta {
  updateKind: 'template' | 'recipe' | 'macros';
  /** 'added' for new shares, 'updated' for re-shares / macro edits. */
  action: 'added' | 'updated';
  /** Item name, or 'Daily macros'. */
  title: string;
  /** Detail lines for the expanded card (exercises, meal items…). */
  lines: string[];
  /** Macro diff rows (macros updates only). */
  changes?: { label: string; before: string; after: string }[];
  /** Assigned row id (template/recipe clone), when applicable. */
  refId?: string;
}

// ── Coach directory: follow + reviews + public stats ────────────

export interface CoachFollow {
  coachId: string;
  clientId: string;
  createdAt: string;
}

export interface CoachReview {
  id: string;
  coachId: string;
  clientId: string;
  rating: number; // 1–5
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface CoachStats {
  avgRating: number | null;
  reviewCount: number;
  followerCount: number;
  activeClientCount: number;
  /** Completed assigned plans ÷ assigned plans (90d); null when none. */
  successRate: number | null;
}

/** A program link is live only while active AND unexpired. */
export function isLinkLive(link: Pick<CoachClientLink, 'status' | 'expiresAt'>, now = Date.now()): boolean {
  if (link.status !== 'active') return false;
  if (!link.expiresAt) return false;
  return new Date(link.expiresAt).getTime() > now;
}

/** Whole days left on a live program (0 when expired). */
export function programDaysLeft(link: Pick<CoachClientLink, 'expiresAt'>, now = Date.now()): number {
  if (!link.expiresAt) return 0;
  return Math.max(0, Math.ceil((new Date(link.expiresAt).getTime() - now) / 86400000));
}
