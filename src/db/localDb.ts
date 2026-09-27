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
const ACTIVE_USER_KEY = 'reploop_active_user_v1';

function storageKeyFor(userId: string | null | undefined): string {
  return userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
}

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

// No demo seed data: fresh users start with zero sessions and sets.
// Workout templates above are starter structure only (no performed workouts).
const DEFAULT_SESSIONS: WorkoutSession[] = [];
const DEFAULT_SETS: LoggedSet[] = [];

// Legacy demo IDs from earlier builds — stripped on load so existing
// devices also start clean.
const LEGACY_DEMO_SESSION_IDS = new Set(['session_hist_01', 'session_active_01']);

function stripLegacyDemoData(sessions: WorkoutSession[], sets: LoggedSet[]): { sessions: WorkoutSession[]; sets: LoggedSet[] } {
  const cleanSessions = (sessions || []).filter((s) => !LEGACY_DEMO_SESSION_IDS.has(s.id) && !s.id.startsWith('seed_'));
  const validIds = new Set(cleanSessions.map((s) => s.id));
  const cleanSets = (sets || []).filter(
    (st) => !st.id.startsWith('set_p_') && !st.id.startsWith('set_a_') && (validIds.has(st.sessionId) || st.sessionId.startsWith('c_'))
  );
  return { sessions: cleanSessions, sets: cleanSets };
}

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
        const { sessions: cleanSessions, sets: cleanSets } = stripLegacyDemoData(
          parsed.sessions || [],
          parsed.sets || []
        );
        this.state = {
          user: parsed.user || null,
          consents: parsed.consents || [],
          templates: parsed.templates && parsed.templates.length > 0 ? parsed.templates : DEFAULT_TEMPLATES,
          sessions: cleanSessions,
          sets: cleanSets,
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
      const key = storageKeyFor(this.state.user?.id);
      await safeStorage.setItem(key, JSON.stringify(this.state));
      // Keep legacy key in sync for backwards-compat on this device.
      if (key !== STORAGE_KEY) {
        await safeStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      }
      if (this.state.user?.id) {
        await safeStorage.setItem(ACTIVE_USER_KEY, this.state.user.id);
      }
    } catch (e) {
      console.error('Error persisting local DB', e);
    }
    this.notify();
  }

  /** Switch to another user's namespaced store (fresh state if none saved). */
  public async switchUser(userId: string) {
    try {
      const raw = await safeStorage.getItem(storageKeyFor(userId));
      if (raw) {
        const parsed = JSON.parse(raw);
        const { sessions: cleanSessions, sets: cleanSets } = stripLegacyDemoData(
          parsed.sessions || [],
          parsed.sets || []
        );
        this.state = {
          ...this.getEmptyState(),
          ...parsed,
          sessions: cleanSessions,
          sets: cleanSets,
        };
      } else {
        this.state = this.getEmptyState();
      }
      await safeStorage.setItem(ACTIVE_USER_KEY, userId);
    } catch (e) {
      console.error('Error switching user DB', e);
      this.state = this.getEmptyState();
    }
    this.notify();
  }

  public async loadActiveUserStore() {
    try {
      const activeUserId = await safeStorage.getItem(ACTIVE_USER_KEY);
      if (activeUserId) {
        const raw = await safeStorage.getItem(storageKeyFor(activeUserId));
        if (raw) {
          const parsed = JSON.parse(raw);
          const { sessions: cleanSessions, sets: cleanSets } = stripLegacyDemoData(
            parsed.sessions || [],
            parsed.sets || []
          );
          this.state = { ...this.getEmptyState(), ...parsed, sessions: cleanSessions, sets: cleanSets };
          this.notify();
        }
      }
    } catch { /* ignore */ }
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
    this.notify();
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

  /** Increment attempts for unacked mutations after a failed push (for backoff). */
  public noteSyncFailure() {
    this.state.outbox.forEach((m) => { m.attempts = (m.attempts || 0) + 1; });
    this.persist();
  }

  /**
   * Apply pulled server rows with Last-Write-Wins + deletes-win.
   * Row shape: { entity, data, serverSeq, deletedAt }.
   */
  public applyPullRows(rows: { entity: string; data: any; serverSeq: number; deletedAt?: string | null }[]) {
    if (!rows || rows.length === 0) return;
    for (const row of rows) {
      const data = row.data || {};
      const id: string | undefined = data.id || row.data?.entityId;
      const deletedAt: string | null | undefined = row.deletedAt || data.deletedAt || null;
      const updatedAt: string | undefined = data.updatedAt;
      try {
        switch (row.entity) {
          case 'session': {
            if (!id) break;
            const idx = this.state.sessions.findIndex((s) => s.id === id);
            if (deletedAt) {
              if (idx >= 0) {
                const cur = this.state.sessions[idx];
                if (!cur.deletedAt || (updatedAt && updatedAt >= (cur.updatedAt || ''))) {
                  this.state.sessions[idx] = { ...cur, ...data, deletedAt, updatedAt: updatedAt || cur.updatedAt };
                }
              }
              // Cascade: soft-delete sets of deleted session
              this.state.sets.forEach((st) => {
                if (st.sessionId === id && !st.deletedAt) {
                  st.deletedAt = deletedAt;
                  st.updatedAt = updatedAt || st.updatedAt;
                }
              });
            } else if (idx >= 0) {
              const cur = this.state.sessions[idx];
              if (!updatedAt || updatedAt >= (cur.updatedAt || '')) this.state.sessions[idx] = { ...cur, ...data };
            } else {
              this.state.sessions.unshift(data);
            }
            break;
          }
          case 'set': {
            if (!id) break;
            const idx = this.state.sets.findIndex((s) => s.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.sets[idx] = { ...this.state.sets[idx], ...data, deletedAt };
            } else if (idx >= 0) {
              const cur = this.state.sets[idx];
              if (!updatedAt || updatedAt >= (cur.updatedAt || '')) this.state.sets[idx] = { ...cur, ...data };
            } else {
              this.state.sets.push(data);
            }
            break;
          }
          case 'template': {
            if (!id) break;
            const idx = this.state.templates.findIndex((t) => t.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.templates[idx] = { ...this.state.templates[idx], ...data, deletedAt };
            } else if (idx >= 0) {
              this.state.templates[idx] = { ...this.state.templates[idx], ...data };
            } else {
              this.state.templates.push(data);
            }
            break;
          }
          case 'foodLog': {
            if (!id) break;
            const idx = this.state.foodLogs.findIndex((f) => f.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.foodLogs[idx] = { ...this.state.foodLogs[idx], ...data, deletedAt };
            } else if (idx >= 0) {
              this.state.foodLogs[idx] = { ...this.state.foodLogs[idx], ...data };
            } else {
              this.state.foodLogs.push(data);
            }
            break;
          }
          case 'waterLog': {
            if (!id) break;
            const idx = this.state.waterLogs.findIndex((w) => w.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.waterLogs[idx] = { ...this.state.waterLogs[idx], ...data, deletedAt };
            } else if (idx >= 0) {
              this.state.waterLogs[idx] = { ...this.state.waterLogs[idx], ...data };
            } else {
              this.state.waterLogs.push(data);
            }
            break;
          }
          case 'customFood': {
            if (!id) break;
            const idx = this.state.customFoods.findIndex((f) => f.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.customFoods[idx] = { ...this.state.customFoods[idx], ...data, deletedAt };
            } else if (idx >= 0) {
              this.state.customFoods[idx] = { ...this.state.customFoods[idx], ...data };
            } else {
              this.state.customFoods.push(data);
            }
            break;
          }
          case 'recipe': {
            if (!id) break;
            const idx = this.state.recipes.findIndex((r) => r.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.recipes[idx] = { ...this.state.recipes[idx], ...data, deletedAt };
            } else if (idx >= 0) {
              this.state.recipes[idx] = { ...this.state.recipes[idx], ...data };
            } else {
              this.state.recipes.push(data);
            }
            break;
          }
          case 'dietProfile': {
            if (deletedAt) {
              if (this.state.dietProfile && this.state.dietProfile.id === id) this.state.dietProfile = null;
            } else {
              this.state.dietProfile = { ...this.state.dietProfile, ...data };
            }
            break;
          }
          case 'user': {
            if (!deletedAt && id && this.state.user && this.state.user.id === id) {
              this.state.user = { ...this.state.user, ...data };
            }
            break;
          }
          default:
            break;
        }
      } catch { /* ignore malformed rows */ }
    }
    this.persist();
  }

  // Full database wipe (on account deletion or logout)
  public wipe() {
    const userId = this.state.user?.id;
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
      if (userId) safeStorage.removeItem(storageKeyFor(userId));
      safeStorage.removeItem(ACTIVE_USER_KEY);
    } catch {
      // ignore
    }
    try {
      // Clear stale native session (dynamic to avoid import cycles)
      const { appStorage } = require('../storage/mmkv') as typeof import('../storage/mmkv');
      appStorage.clearActiveGymSession();
    } catch {
      // ignore (SSR/tests)
    }
    this.notify();
  }
}

export const localDb = new LocalDatabase();
