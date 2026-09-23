import {
  User,
  WorkoutTemplate,
  WorkoutSession,
  LoggedSet,
  DietProfile,
  CustomFood,
  Recipe,
  FoodLog,
  WaterLog,
  ConsentRecord,
  SyncMutation,
} from '../types';
import { safeStorage } from '../storage/storageAdapter';

export function generateId(): string {
  // UUID v4 / timestamp hybrid client-side ID
  return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9);
}

interface LocalDatabaseState {
  user: User | null;
  consents: ConsentRecord[];
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  sets: LoggedSet[];
  dietProfile: DietProfile | null;
  customFoods: CustomFood[];
  recipes: Recipe[];
  foodLogs: FoodLog[];
  waterLogs: WaterLog[];
  outbox: SyncMutation[];
  lastSyncAt: string | null;
  serverCursor: number;
}

const STORAGE_KEY = 'reploop_local_db_v1';

// Seed default templates if database is fresh
const DEFAULT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'tmpl_push_a',
    userId: 'default_user',
    name: 'Push (Chest / Shoulders / Triceps)',
    notes: 'Heavy compound push focus',
    sortOrder: 0,
    exercises: [
      { id: 'te_1', templateId: 'tmpl_push_a', exerciseId: 'ex_bb_bench', plannedSets: 4, sortOrder: 0 },
      { id: 'te_2', templateId: 'tmpl_push_a', exerciseId: 'ex_incline_db_bench', plannedSets: 3, sortOrder: 1 },
      { id: 'te_3', templateId: 'tmpl_push_a', exerciseId: 'ex_overhead_press', plannedSets: 3, sortOrder: 2 },
      { id: 'te_4', templateId: 'tmpl_push_a', exerciseId: 'ex_db_lateral_raise', plannedSets: 4, sortOrder: 3 },
      { id: 'te_5', templateId: 'tmpl_push_a', exerciseId: 'ex_tricep_rope_pushdown', plannedSets: 3, sortOrder: 4 },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tmpl_pull_a',
    userId: 'default_user',
    name: 'Pull (Back / Rear Delts / Biceps)',
    notes: 'Deadlift & vertical pull focus',
    sortOrder: 1,
    exercises: [
      { id: 'te_6', templateId: 'tmpl_pull_a', exerciseId: 'ex_bb_deadlift', plannedSets: 3, sortOrder: 0 },
      { id: 'te_7', templateId: 'tmpl_pull_a', exerciseId: 'ex_pull_up', plannedSets: 3, sortOrder: 1 },
      { id: 'te_8', templateId: 'tmpl_pull_a', exerciseId: 'ex_bb_bent_row', plannedSets: 3, sortOrder: 2 },
      { id: 'te_9', templateId: 'tmpl_pull_a', exerciseId: 'ex_face_pull', plannedSets: 4, sortOrder: 3 },
      { id: 'te_10', templateId: 'tmpl_pull_a', exerciseId: 'ex_bb_bicep_curl', plannedSets: 3, sortOrder: 4 },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tmpl_legs_a',
    userId: 'default_user',
    name: 'Legs (Quads / Hamstrings / Calves)',
    notes: 'Squat & RDL hypertrophy focus',
    sortOrder: 2,
    exercises: [
      { id: 'te_11', templateId: 'tmpl_legs_a', exerciseId: 'ex_bb_squat', plannedSets: 4, sortOrder: 0 },
      { id: 'te_12', templateId: 'tmpl_legs_a', exerciseId: 'ex_rdl', plannedSets: 3, sortOrder: 1 },
      { id: 'te_13', templateId: 'tmpl_legs_a', exerciseId: 'ex_leg_press', plannedSets: 3, sortOrder: 2 },
      { id: 'te_14', templateId: 'tmpl_legs_a', exerciseId: 'ex_lying_leg_curl', plannedSets: 3, sortOrder: 3 },
      { id: 'te_15', templateId: 'tmpl_legs_a', exerciseId: 'ex_standing_calf_raise', plannedSets: 4, sortOrder: 4 },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const nowTs = new Date();
const fiveSecondsAgo = new Date(nowTs.getTime() - 5000).toISOString();
const threeDaysAgo = new Date(nowTs.getTime() - 3 * 24 * 3600 * 1000).toISOString();
const threeDaysAgoEnd = new Date(nowTs.getTime() - 3 * 24 * 3600 * 1000 + 3600 * 1000).toISOString();

const DEFAULT_SESSIONS: WorkoutSession[] = [
  // Historical session 3 days ago for "LAST TIME" stats:
  {
    id: 'session_hist_01',
    userId: 'default_user',
    templateId: null,
    name: 'Chest & Arms',
    startedAt: threeDaysAgo,
    endedAt: threeDaysAgoEnd,
    durationSeconds: 3600,
    status: 'completed',
    createdAt: threeDaysAgo,
    updatedAt: threeDaysAgoEnd,
  },
  // Historical session:
  {
    id: 'session_active_01',
    userId: 'default_user',
    templateId: null,
    name: 'Log Workout',
    startedAt: fiveSecondsAgo,
    endedAt: new Date().toISOString(),
    durationSeconds: 1800,
    status: 'completed',
    createdAt: fiveSecondsAgo,
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_SETS: LoggedSet[] = [
  // Past session sets (Last Time)
  { id: 'set_p_1', userId: 'default_user', sessionId: 'session_hist_01', exerciseId: 'ex_bb_bench', setIndex: 1, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: threeDaysAgo, createdAt: threeDaysAgo, updatedAt: threeDaysAgo },
  { id: 'set_p_2', userId: 'default_user', sessionId: 'session_hist_01', exerciseId: 'ex_bb_bench', setIndex: 2, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: threeDaysAgo, createdAt: threeDaysAgo, updatedAt: threeDaysAgo },
  { id: 'set_p_3', userId: 'default_user', sessionId: 'session_hist_01', exerciseId: 'ex_bb_bench', setIndex: 3, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: threeDaysAgo, createdAt: threeDaysAgo, updatedAt: threeDaysAgo },
  { id: 'set_p_4', userId: 'default_user', sessionId: 'session_hist_01', exerciseId: 'ex_bb_bench', setIndex: 4, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: threeDaysAgo, createdAt: threeDaysAgo, updatedAt: threeDaysAgo },

  { id: 'set_p_5', userId: 'default_user', sessionId: 'session_hist_01', exerciseId: 'ex_pec_deck', setIndex: 1, type: 'working', weightKg: 35, reps: 10, completed: true, performedAt: threeDaysAgo, createdAt: threeDaysAgo, updatedAt: threeDaysAgo },
  { id: 'set_p_6', userId: 'default_user', sessionId: 'session_hist_01', exerciseId: 'ex_pec_deck', setIndex: 2, type: 'working', weightKg: 35, reps: 10, completed: true, performedAt: threeDaysAgo, createdAt: threeDaysAgo, updatedAt: threeDaysAgo },
  { id: 'set_p_7', userId: 'default_user', sessionId: 'session_hist_01', exerciseId: 'ex_pec_deck', setIndex: 3, type: 'working', weightKg: 35, reps: 10, completed: true, performedAt: threeDaysAgo, createdAt: threeDaysAgo, updatedAt: threeDaysAgo },

  // Active workout session sets matching screenshot
  // 1. Bench Press (Barbell): 4 sets @ 45kg x 10, all completed (green checkmarks)
  { id: 'set_a_1', userId: 'default_user', sessionId: 'session_active_01', exerciseId: 'ex_bb_bench', setIndex: 1, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: fiveSecondsAgo, createdAt: fiveSecondsAgo, updatedAt: fiveSecondsAgo },
  { id: 'set_a_2', userId: 'default_user', sessionId: 'session_active_01', exerciseId: 'ex_bb_bench', setIndex: 2, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: fiveSecondsAgo, createdAt: fiveSecondsAgo, updatedAt: fiveSecondsAgo },
  { id: 'set_a_3', userId: 'default_user', sessionId: 'session_active_01', exerciseId: 'ex_bb_bench', setIndex: 3, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: fiveSecondsAgo, createdAt: fiveSecondsAgo, updatedAt: fiveSecondsAgo },
  { id: 'set_a_4', userId: 'default_user', sessionId: 'session_active_01', exerciseId: 'ex_bb_bench', setIndex: 4, type: 'working', weightKg: 45, reps: 10, completed: true, performedAt: fiveSecondsAgo, createdAt: fiveSecondsAgo, updatedAt: fiveSecondsAgo },

  // 2. Chest Fly (Machine): 3 sets @ 35kg x 10, unchecked
  { id: 'set_a_5', userId: 'default_user', sessionId: 'session_active_01', exerciseId: 'ex_pec_deck', setIndex: 1, type: 'working', weightKg: 35, reps: 10, completed: false, performedAt: fiveSecondsAgo, createdAt: fiveSecondsAgo, updatedAt: fiveSecondsAgo },
  { id: 'set_a_6', userId: 'default_user', sessionId: 'session_active_01', exerciseId: 'ex_pec_deck', setIndex: 2, type: 'working', weightKg: 35, reps: 10, completed: false, performedAt: fiveSecondsAgo, createdAt: fiveSecondsAgo, updatedAt: fiveSecondsAgo },
  { id: 'set_a_7', userId: 'default_user', sessionId: 'session_active_01', exerciseId: 'ex_pec_deck', setIndex: 3, type: 'working', weightKg: 35, reps: 10, completed: false, performedAt: fiveSecondsAgo, createdAt: fiveSecondsAgo, updatedAt: fiveSecondsAgo },
];

class LocalDatabase {
  private state: LocalDatabaseState;
  private listeners: Set<() => void> = new Set();
  private isInitialized: boolean = false;

  constructor() {
    this.state = this.getEmptyState();
  }

  private getEmptyState(): LocalDatabaseState {
    return {
      user: null,
      consents: [],
      templates: DEFAULT_TEMPLATES,
      sessions: DEFAULT_SESSIONS,
      sets: DEFAULT_SETS,
      dietProfile: null,
      customFoods: [],
      recipes: [],
      foodLogs: [],
      waterLogs: [],
      outbox: [],
      lastSyncAt: null,
      serverCursor: 0,
    };
  }

  public async init() {
    if (this.isInitialized) return;
    try {
      const raw = await safeStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.state = {
          user: parsed.user || null,
          consents: parsed.consents || [],
          templates: parsed.templates && parsed.templates.length > 0 ? parsed.templates : DEFAULT_TEMPLATES,
          sessions: (parsed.sessions && parsed.sessions.length > 0 ? parsed.sessions : DEFAULT_SESSIONS).map(
            (s: WorkoutSession) => (s.id === 'session_active_01' && s.status === 'in_progress' ? { ...s, status: 'completed' as const } : s)
          ),
          sets: parsed.sets && parsed.sets.length > 0 ? parsed.sets : DEFAULT_SETS,
          dietProfile: parsed.dietProfile || null,
          customFoods: parsed.customFoods || [],
          recipes: parsed.recipes || [],
          foodLogs: parsed.foodLogs || [],
          waterLogs: parsed.waterLogs || [],
          outbox: parsed.outbox || [],
          lastSyncAt: parsed.lastSyncAt || null,
          serverCursor: parsed.serverCursor || 0,
        };
      }
    } catch (e) {
      console.error('Error loading local DB', e);
    }
    this.isInitialized = true;
    this.notify();
  }

  private async persist() {
    try {
      await safeStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.error('Error persisting local DB', e);
    }
    this.notify();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  // --- GETTERS ---
  public getUser(): User | null {
    return this.state.user;
  }

  public getDietProfile(): DietProfile | null {
    return this.state.dietProfile;
  }

  public getTemplates(): WorkoutTemplate[] {
    return this.state.templates.filter((t) => !t.deletedAt);
  }

  public getSessions(): WorkoutSession[] {
    return this.state.sessions.filter((s) => !s.deletedAt);
  }

  public getActiveSession(): WorkoutSession | null {
    return this.state.sessions.find((s) => s.status === 'in_progress' && !s.deletedAt) || null;
  }

  public getSets(sessionId?: string): LoggedSet[] {
    const activeSets = this.state.sets.filter((s) => !s.deletedAt);
    if (sessionId) {
      return activeSets.filter((s) => s.sessionId === sessionId);
    }
    return activeSets;
  }

  public getCustomFoods(): CustomFood[] {
    return this.state.customFoods.filter((f) => !f.deletedAt);
  }

  public getRecipes(): Recipe[] {
    return this.state.recipes.filter((r) => !r.deletedAt);
  }

  public getFoodLogs(date?: string): FoodLog[] {
    const active = this.state.foodLogs.filter((f) => !f.deletedAt);
    if (date) {
      return active.filter((f) => f.date === date);
    }
    return active;
  }

  public getWaterLogs(date?: string): WaterLog[] {
    const active = this.state.waterLogs.filter((w) => !w.deletedAt);
    if (date) {
      return active.filter((w) => w.date === date);
    }
    return active;
  }

  public getWaterTotal(date: string): number {
    return this.getWaterLogs(date).reduce((sum, item) => sum + item.amountMl, 0);
  }

  public getOutbox(): SyncMutation[] {
    return this.state.outbox;
  }

  public getLastSyncAt(): string | null {
    return this.state.lastSyncAt;
  }

  public getServerCursor(): number {
    return this.state.serverCursor;
  }

  // --- WRITES (Write Local First, Enqueue Mutation in Outbox) ---

  public setUser(user: User | null) {
    this.state.user = user;
    if (user) {
      this.enqueueMutation('user', user.id, 'upsert', user);
    }
    this.persist();
  }

  public addConsent(consent: ConsentRecord) {
    this.state.consents.push(consent);
    this.persist();
  }

  public saveDietProfile(profile: DietProfile) {
    this.state.dietProfile = profile;
    this.enqueueMutation('dietProfile', profile.id, 'upsert', profile);
    this.persist();
  }

  public upsertTemplate(template: WorkoutTemplate) {
    const idx = this.state.templates.findIndex((t) => t.id === template.id);
    if (idx >= 0) {
      this.state.templates[idx] = template;
    } else {
      this.state.templates.push(template);
    }
    this.enqueueMutation('template', template.id, 'upsert', template);
    this.persist();
  }

  public deleteTemplate(templateId: string) {
    const idx = this.state.templates.findIndex((t) => t.id === templateId);
    if (idx >= 0) {
      const now = new Date().toISOString();
      this.state.templates[idx].deletedAt = now;
      this.state.templates[idx].updatedAt = now;
      this.enqueueMutation('template', templateId, 'delete', { id: templateId, deletedAt: now });
      this.persist();
    }
  }

  public upsertSession(session: WorkoutSession) {
    const idx = this.state.sessions.findIndex((s) => s.id === session.id);
    if (idx >= 0) {
      this.state.sessions[idx] = session;
    } else {
      this.state.sessions.unshift(session);
    }
    this.enqueueMutation('session', session.id, 'upsert', session);
    this.persist();
  }

  public deleteSession(sessionId: string) {
    const now = new Date().toISOString();
    const sIdx = this.state.sessions.findIndex((s) => s.id === sessionId);
    if (sIdx >= 0) {
      this.state.sessions[sIdx].deletedAt = now;
      this.state.sessions[sIdx].updatedAt = now;
      this.enqueueMutation('session', sessionId, 'delete', { id: sessionId, deletedAt: now });
    }
    // Also soft delete associated sets
    this.state.sets.forEach((st) => {
      if (st.sessionId === sessionId) {
        st.deletedAt = now;
        st.updatedAt = now;
        this.enqueueMutation('set', st.id, 'delete', { id: st.id, deletedAt: now });
      }
    });
    this.persist();
  }

  public upsertSet(set: LoggedSet) {
    const idx = this.state.sets.findIndex((s) => s.id === set.id);
    if (idx >= 0) {
      this.state.sets[idx] = set;
    } else {
      this.state.sets.push(set);
    }
    this.enqueueMutation('set', set.id, 'upsert', set);
    this.persist();
  }

  public deleteSet(setId: string) {
    const idx = this.state.sets.findIndex((s) => s.id === setId);
    if (idx >= 0) {
      const now = new Date().toISOString();
      this.state.sets[idx].deletedAt = now;
      this.state.sets[idx].updatedAt = now;
      this.enqueueMutation('set', setId, 'delete', { id: setId, deletedAt: now });
      this.persist();
    }
  }

  public upsertCustomFood(food: CustomFood) {
    const idx = this.state.customFoods.findIndex((f) => f.id === food.id);
    if (idx >= 0) {
      this.state.customFoods[idx] = food;
    } else {
      this.state.customFoods.push(food);
    }
    this.enqueueMutation('customFood', food.id, 'upsert', food);
    this.persist();
  }

  public deleteCustomFood(foodId: string) {
    const idx = this.state.customFoods.findIndex((f) => f.id === foodId);
    if (idx >= 0) {
      const now = new Date().toISOString();
      this.state.customFoods[idx].deletedAt = now;
      this.state.customFoods[idx].updatedAt = now;
      this.enqueueMutation('customFood', foodId, 'delete', { id: foodId, deletedAt: now });
      this.persist();
    }
  }

  public upsertRecipe(recipe: Recipe) {
    const idx = this.state.recipes.findIndex((r) => r.id === recipe.id);
    if (idx >= 0) {
      this.state.recipes[idx] = recipe;
    } else {
      this.state.recipes.push(recipe);
    }
    this.enqueueMutation('recipe', recipe.id, 'upsert', recipe);
    this.persist();
  }

  public deleteRecipe(recipeId: string) {
    const idx = this.state.recipes.findIndex((r) => r.id === recipeId);
    if (idx >= 0) {
      const now = new Date().toISOString();
      this.state.recipes[idx].deletedAt = now;
      this.state.recipes[idx].updatedAt = now;
      this.enqueueMutation('recipe', recipeId, 'delete', { id: recipeId, deletedAt: now });
      this.persist();
    }
  }

  public upsertFoodLog(log: FoodLog) {
    const idx = this.state.foodLogs.findIndex((f) => f.id === log.id);
    if (idx >= 0) {
      this.state.foodLogs[idx] = log;
    } else {
      this.state.foodLogs.push(log);
    }
    this.enqueueMutation('foodLog', log.id, 'upsert', log);
    this.persist();
  }

  public deleteFoodLog(logId: string) {
    const idx = this.state.foodLogs.findIndex((f) => f.id === logId);
    if (idx >= 0) {
      const now = new Date().toISOString();
      this.state.foodLogs[idx].deletedAt = now;
      this.state.foodLogs[idx].updatedAt = now;
      this.enqueueMutation('foodLog', logId, 'delete', { id: logId, deletedAt: now });
      this.persist();
    }
  }

  public addWaterLog(log: WaterLog) {
    this.state.waterLogs.push(log);
    this.enqueueMutation('waterLog', log.id, 'upsert', log);
    this.persist();
  }

  public setWaterTotalForDay(date: string, amountMl: number) {
    // Soft delete existing water logs for day
    const now = new Date().toISOString();
    this.state.waterLogs.forEach((w) => {
      if (w.date === date && !w.deletedAt) {
        w.deletedAt = now;
        w.updatedAt = now;
        this.enqueueMutation('waterLog', w.id, 'delete', { id: w.id, deletedAt: now });
      }
    });
    if (amountMl > 0) {
      const newLog: WaterLog = {
        id: generateId(),
        userId: this.state.user?.id || 'default_user',
        date,
        amountMl,
        loggedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      this.state.waterLogs.push(newLog);
      this.enqueueMutation('waterLog', newLog.id, 'upsert', newLog);
    }
    this.persist();
  }

  // --- OUTBOX & SYNC ---
  private enqueueMutation(
    entity: SyncMutation['entity'],
    entityId: string,
    op: 'upsert' | 'delete',
    payload: any
  ) {
    const mutation: SyncMutation = {
      mutationId: generateId(),
      entity,
      entityId,
      op,
      payload,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    this.state.outbox.push(mutation);
  }

  public removeAckedMutations(mutationIds: string[]) {
    const idSet = new Set(mutationIds);
    this.state.outbox = this.state.outbox.filter((m) => !idSet.has(m.mutationId));
    this.persist();
  }

  public setSyncResult(lastSyncAt: string, newServerCursor: number) {
    this.state.lastSyncAt = lastSyncAt;
    this.state.serverCursor = newServerCursor;
    this.persist();
  }

  // Full database wipe (on account deletion or logout)
  public wipe() {
    this.state = {
      user: null,
      consents: [],
      templates: DEFAULT_TEMPLATES,
      sessions: [],
      sets: [],
      dietProfile: null,
      customFoods: [],
      recipes: [],
      foodLogs: [],
      waterLogs: [],
      outbox: [],
      lastSyncAt: null,
      serverCursor: 0,
    };
    try {
      safeStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    this.notify();
  }
}

export const localDb = new LocalDatabase();
