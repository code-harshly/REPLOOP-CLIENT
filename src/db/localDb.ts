import { AppState } from 'react-native';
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
  BodyMeasurement,
  ConsentRecord,
  SyncMutation,
  CoachClientLink,
} from '../types';
import { safeStorage } from '../storage/storageAdapter';
import { toLocalDateKey } from '../lib/dates';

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
  /** Daily body-weight points feeding the coach weight graph. */
  measurements: BodyMeasurement[];
  outbox: SyncMutation[];
  lastSyncAt: string | null;
  serverCursor: number;
  /**
   * Minimal mirror of my coach pairings (coach_clients is the source of truth
   * on the server). Cached here — never synced — so the Workout Coach tab can
   * show only programs from currently-linked coaches, offline included.
   */
  linkedCoaches: Pick<CoachClientLink, 'coachId' | 'status' | 'expiresAt'>[];
  /** Null until links have been fetched at least once (unknown vs known-empty). */
  coachLinksFetchedAt: string | null;
}

const STORAGE_KEY = 'reploop_local_db_v1';
const ACTIVE_USER_KEY = 'reploop_active_user_v1';

/**
 * Pre-namespacing storage key. Retired: the live store is always keyed by
 * user id. It is read exactly once (to adopt data written by old builds) and
 * then deleted, so a wiped device can never resurrect another athlete's data.
 */
const LEGACY_STORAGE_KEY = STORAGE_KEY;

/** Coalesce the burst of writes a single user action produces into one save. */
const PERSIST_DEBOUNCE_MS = 300;

function storageKeyFor(userId: string | null | undefined): string {
  return userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
}

// Seed default templates if database is fresh.
// Standard (intermediate/advanced): Push / Pull / Legs split.
const DEFAULT_TEMPLATES_STANDARD: WorkoutTemplate[] = [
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

// (no legacy template-ID strip: starter IDs are stable seeds, and persisted
// templates — including user-edited starters — must survive reloads.)

/**
 * Beginner starter: one very simple full-body routine (beginners see this
 * ONLY — no Push/Pull/Legs split). 6 foundational moves, 2-3 sets each,
 * all IDs exist in EXERCISE_LIBRARY.
 */
const DEFAULT_TEMPLATES_BEGINNER: WorkoutTemplate[] = [
  {
    id: 'tmpl_fullbody_beginner_a',
    userId: 'default_user',
    name: 'Full Body (Beginner)',
    notes: 'Simple full-body 2-3x per week. Focus on form, rest 60-90s.',
    sortOrder: 0,
    exercises: [
      { id: 'te_fb_1', templateId: 'tmpl_fullbody_beginner_a', exerciseId: 'ex_goblet_squat', plannedSets: 3, plannedReps: 12, sortOrder: 0 },
      { id: 'te_fb_2', templateId: 'tmpl_fullbody_beginner_a', exerciseId: 'ex_db_bench', plannedSets: 3, plannedReps: 10, sortOrder: 1 },
      { id: 'te_fb_3', templateId: 'tmpl_fullbody_beginner_a', exerciseId: 'ex_seated_cable_row', plannedSets: 3, plannedReps: 10, sortOrder: 2 },
      { id: 'te_fb_4', templateId: 'tmpl_fullbody_beginner_a', exerciseId: 'ex_db_rdl', plannedSets: 2, plannedReps: 10, sortOrder: 3 },
      { id: 'te_fb_5', templateId: 'tmpl_fullbody_beginner_a', exerciseId: 'ex_lat_pulldown', plannedSets: 2, plannedReps: 10, sortOrder: 4 },
      { id: 'te_fb_6', templateId: 'tmpl_fullbody_beginner_a', exerciseId: 'ex_plank', plannedSets: 2, sortOrder: 5 },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

/** Back-compat alias: the standard PPL split remains the default. */
const DEFAULT_TEMPLATES: WorkoutTemplate[] = DEFAULT_TEMPLATES_STANDARD;

const STANDARD_STARTER_IDS = new Set(['tmpl_push_a', 'tmpl_pull_a', 'tmpl_legs_a']);
const BEGINNER_STARTER_IDS = new Set(['tmpl_fullbody_beginner_a']);

/**
 * No demo seed data: fresh users start with zero sessions and sets.
 * Workout templates above are starter structure only (no performed workouts).
 */
const DEFAULT_SESSIONS: WorkoutSession[] = [];
const DEFAULT_SETS: LoggedSet[] = [];

/**
 * Fresh arrays for every store.
 *
 * The seeds above are module-level constants. Handing the same array to a store
 * meant the first write mutated the constant in place — so after a wipe (or on
 * a second account) the "empty" store still contained the previous athlete's
 * rows, and one athlete's edits showed up in another's account.
 */
function cloneSeeds(): { sessions: WorkoutSession[]; sets: LoggedSet[] } {
  return { sessions: [...DEFAULT_SESSIONS], sets: [...DEFAULT_SETS] };
}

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

/**
 * Starter templates are a module-level constant, so every store that adopts
 * them must get its own copy. Handing the shared array to a store meant an
 * edit (rename, add exercise) mutated the constant in place — leaking the
 * previous athlete's edits into the next account on the same device.
 */
function cloneDefaultTemplates(): WorkoutTemplate[] {
  return DEFAULT_TEMPLATES.map((t) => ({ ...t, exercises: t.exercises.map((e) => ({ ...e })) }));
}

function cloneTemplates(source: WorkoutTemplate[]): WorkoutTemplate[] {
  return source.map((t) => ({ ...t, exercises: t.exercises.map((e) => ({ ...e })) }));
}

/** Starter set branched by fitness level: beginners get full-body only. */
export function getStarterTemplatesFor(
  fitnessLevel?: string | null,
  userId?: string | null,
): WorkoutTemplate[] {
  const source = fitnessLevel === 'beginner' ? DEFAULT_TEMPLATES_BEGINNER : DEFAULT_TEMPLATES_STANDARD;
  return stampTemplateOwner(cloneTemplates(source), userId ?? null);
}

/** Starter templates ship with a placeholder owner; stamp the real user onto it. */
function stampTemplateOwner(templates: WorkoutTemplate[], userId: string | null | undefined): WorkoutTemplate[] {
  if (!userId) return templates;
  return templates.map((t) => (t.userId === userId ? t : { ...t, userId }));
}

/**
 * Validate a pulled `user` row before adopting it into an empty store
 * (re-login restore). Pulls are RLS-scoped to the signed-in athlete and this
 * only runs right after switchUser loaded their (empty) namespace, so id
 * agreement with the pulled row is inherent — but the shape is still checked
 * so a malformed row can never become the profile.
 */
function coercePulledUser(id: string, data: any): User | null {
  try {
    if (!data || typeof data !== 'object') return null;
    const weightKg = Number(data.weightKg);
    const heightCm = Number(data.heightCm);
    if (!Number.isFinite(weightKg) || weightKg <= 0) return null;
    if (!Number.isFinite(heightCm) || heightCm <= 0) return null;
    const now = new Date().toISOString();
    const rawPlan = data.onboardingPlan;
    const onboardingPlan =
      rawPlan &&
      typeof rawPlan === 'object' &&
      ['cut', 'maintain', 'recomp', 'bulk'].includes(rawPlan.goalType) &&
      Number.isFinite(Number(rawPlan.targetWeightKg)) &&
      Number(rawPlan.targetWeightKg) > 0 &&
      ['steady', 'balanced', 'focused'].includes(rawPlan.lossPace) &&
      typeof rawPlan.autoAdjustCalories === 'boolean'
        ? {
            goalType: rawPlan.goalType,
            targetWeightKg: Number(rawPlan.targetWeightKg),
            lossPace: rawPlan.lossPace,
            autoAdjustCalories: rawPlan.autoAdjustCalories,
          }
        : undefined;
    return {
      id,
      email: typeof data.email === 'string' ? data.email : '',
      name: typeof data.name === 'string' && data.name.trim() ? data.name : 'Athlete',
      dob: typeof data.dob === 'string' ? data.dob : '2000-01-01',
      sex: data.sex === 'female' ? 'female' : 'male',
      heightCm,
      weightKg,
      unitPrefs: data.unitPrefs?.weight === 'lb' || data.unitPrefs?.weight === 'kg'
        ? data.unitPrefs
        : { weight: 'kg', height: 'cm', water: 'ml' },
      fitnessGoal: data.fitnessGoal,
      fitnessLevel: data.fitnessLevel,
      activityLevel: data.activityLevel,
      profileCompleted: data.profileCompleted === true,
      leaderboardCohort:
        data.leaderboardCohort === 'gym' || data.leaderboardCohort === 'home'
          ? data.leaderboardCohort
          : undefined,
      leaderboardGymId:
        typeof data.leaderboardGymId === 'string'
          ? data.leaderboardGymId
          : null,
      leaderboardGymName:
        typeof data.leaderboardGymName === 'string'
          ? data.leaderboardGymName
          : '',
      leaderboardGymCity:
        typeof data.leaderboardGymCity === 'string'
          ? data.leaderboardGymCity
          : '',
      leaderboardOptIn: data.leaderboardOptIn === true,
      ...(onboardingPlan ? { onboardingPlan } : {}),
      dobSet: data.dobSet === true,
      sexSet: data.sexSet === true,
      createdAt: typeof data.createdAt === 'string' ? data.createdAt : now,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : now,
      deletedAt: data.deletedAt ?? null,
      serverSeq: typeof data.serverSeq === 'number' ? data.serverSeq : undefined,
      premiumPlan: data.premiumPlan ?? null,
      premiumExpiresAt: data.premiumExpiresAt ?? null,
    };
  } catch {
    return null;
  }
}

class LocalDatabase {
  private state: LocalDatabaseState;
  private listeners: Set<() => void> = new Set();
  private initPromise: Promise<void> | null = null;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private bgSub: { remove: () => void } | null = null;

  constructor() {
    this.state = this.getEmptyState();
  }

  private getEmptyState(): LocalDatabaseState {
    return {
      user: null,
      consents: [],
      templates: cloneDefaultTemplates(),
      ...cloneSeeds(),
      dietProfile: null,
      customFoods: [],
      recipes: [],
      foodLogs: [],
      waterLogs: [],
      measurements: [],
      outbox: [],
      lastSyncAt: null,
      serverCursor: 0,
      linkedCoaches: [],
      coachLinksFetchedAt: null,
    };
  }

  /** Rebuild a full state object from a parsed blob, filling in any missing key. */
  private hydrate(parsed: any): LocalDatabaseState {
    const { sessions, sets } = stripLegacyDemoData(parsed?.sessions || [], parsed?.sets || []);
    const userId = parsed?.user?.id ?? null;
    const templates =
      Array.isArray(parsed?.templates) && parsed.templates.length > 0 ? parsed.templates : cloneDefaultTemplates();
    return {
      ...this.getEmptyState(),
      user: parsed?.user || null,
      consents: parsed?.consents || [],
      templates: stampTemplateOwner(templates, userId),
      sessions,
      sets,
      dietProfile: parsed?.dietProfile || null,
      customFoods: parsed?.customFoods || [],
      recipes: parsed?.recipes || [],
      foodLogs: parsed?.foodLogs || [],
      waterLogs: parsed?.waterLogs || [],
      measurements: Array.isArray(parsed?.measurements) ? parsed.measurements : [],
      outbox: parsed?.outbox || [],
      lastSyncAt: parsed?.lastSyncAt || null,
      serverCursor: parsed?.serverCursor || 0,
      linkedCoaches: Array.isArray(parsed?.linkedCoaches) ? parsed.linkedCoaches : [],
      coachLinksFetchedAt: parsed?.coachLinksFetchedAt || null,
    };
  }

  public init(): Promise<void> {
    // app/_layout.tsx and app/index.tsx both call init() during boot. Memoize
    // so a concurrent second call cannot read the store mid-write.
    if (!this.initPromise) this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    try {
      const activeUserId = await safeStorage.getItem(ACTIVE_USER_KEY);
      let raw = activeUserId ? await safeStorage.getItem(storageKeyFor(activeUserId)) : null;

      if (!raw) {
        // One-time adoption of the pre-namespacing global blob. This is the
        // only time it is ever read; it is deleted immediately afterwards so
        // it can never resurface another athlete's data on a wiped device.
        const legacy = await safeStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) {
          try {
            const parsed = JSON.parse(legacy);
            const ownerId = parsed?.user?.id;
            if (ownerId) raw = (await safeStorage.getItem(storageKeyFor(ownerId))) ?? legacy;
          } catch {
            // Corrupt legacy blob — nothing worth adopting.
          }
        }
        await safeStorage.removeItem(LEGACY_STORAGE_KEY);
      }

      if (raw) this.replaceState(this.hydrate(JSON.parse(raw)));
    } catch (e) {
      console.error('Error loading local DB', e);
    }
    this.registerBackgroundFlush();
    this.notify();
  }

  /** Never lose the last few hundred ms of edits to a backgrounded app. */
  private registerBackgroundFlush() {
    if (this.bgSub) return;
    try {
      this.bgSub = AppState.addEventListener('change', (status) => {
        if (status !== 'active') void this.flush();
      });
    } catch {
      // AppState unavailable (tests / non-RN host)
    }
  }

  /**
   * Notify listeners immediately (the UI must never wait on disk) but debounce
   * the write. Every user action used to serialize the entire store — sessions,
   * sets, food logs and the outbox — to JSON twice, which is O(n) per tap.
   */
  private persist() {
    this.invalidateDerived();
    if (!this.persistTimer) {
      this.persistTimer = setTimeout(() => {
        this.persistTimer = null;
        void this.writeToDisk();
      }, PERSIST_DEBOUNCE_MS);
    }
    this.notify();
  }

  /** Write any debounced save out now. No-op when nothing is pending. */
  public flush(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    return this.writeToDisk();
  }

  /**
   * Writes are serialized through this chain. Two problems otherwise: a save
   * already in flight can land *after* a wipe and resurrect erased data, and
   * two overlapping saves can interleave so the older snapshot wins.
   */
  private writeChain: Promise<void> = Promise.resolve();

  /**
   * Reference-stable derived reads.
   *
   * Every getter below used to `.filter(...)` and hand back a brand-new array
   * on every call. Screens copy those into `useState`, so `Object.is` never
   * matched and React re-rendered the whole tab on every local write — logging a
   * single set re-rendered 170+ nodes for data that had not changed. Caching the
   * result until the next write lets React bail out instead.
   *
   * Outputs are identical; only the array identity is reused.
   *
   * Contract: treat every getter result as READ-ONLY. The same array is handed
   * to each caller until the next write, so an in-place `sort()`/`push()` would
   * be visible to everyone and would survive until the cache is invalidated.
   * Use `slice()` / `[...arr]` / `toSorted()` on a copy first.
   * `src/db/localDb.readonly.test.ts` scans for violations.
   */
  private derivedCache = new Map<string, unknown>();

  private memo<T>(key: string, compute: () => T): T {
    if (this.derivedCache.has(key)) return this.derivedCache.get(key) as T;
    const value = compute();
    this.derivedCache.set(key, value);
    return value;
  }

  /** Called from persist(), which every write path funnels through. */
  private invalidateDerived() {
    this.derivedCache.clear();
  }

  /**
   * Single entry point for replacing the whole state document.
   *
   * Any wholesale swap (boot, user switch, wipe) must drop the derived cache,
   * otherwise the getters keep serving the previous document's rows — which on
   * wipe or logout means handing one athlete's history to the next.
   */
  private replaceState(next: LocalDatabaseState) {
    this.state = next;
    this.invalidateDerived();
  }

  private writeToDisk(): Promise<void> {
    const userId = this.state.user?.id;
    if (!userId) return this.writeChain;
    const snapshot = JSON.stringify(this.state);
    const bytes = snapshot.length;
    this.writeChain = this.writeChain
      .then(() =>
        Promise.all([
          safeStorage.setItem(storageKeyFor(userId), snapshot),
          safeStorage.setItem(ACTIVE_USER_KEY, userId),
        ])
      )
      .then(() => undefined)
      .catch((e) => {
        // A failed snapshot write rolls the WHOLE store back to the previous
        // snapshot on next boot (e.g. weight "resetting" to an older value),
        // so log enough to diagnose it instead of swallowing it silently.
        console.error(
          `[localDb] persist failed for user ${userId} (${bytes} bytes, ` +
          `${this.state.outbox.length} outbox):`,
          e
        );
      });
    return this.writeChain;
  }

  /** Switch to another user's namespaced store (fresh state if none saved). */
  public async switchUser(userId: string) {
    try {
      const raw = await safeStorage.getItem(storageKeyFor(userId));
      if (raw) {
        this.replaceState(this.hydrate(JSON.parse(raw)));
      } else {
        // No saved store for this account — hand it the starter templates,
        // already owned by them.
        this.replaceState({ ...this.getEmptyState(), templates: stampTemplateOwner(cloneDefaultTemplates(), userId) });
      }
    } catch (e) {
      console.error('Error switching user DB', e);
      this.replaceState(this.getEmptyState());
    }
    try {
      await safeStorage.setItem(ACTIVE_USER_KEY, userId);
    } catch {
      // ignore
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
    return this.memo('templates', () => this.state.templates.filter((t) => !t.deletedAt));
  }

  public getSessions(): WorkoutSession[] {
    return this.memo('sessions', () => this.state.sessions.filter((s) => !s.deletedAt));
  }

  public getActiveSession(): WorkoutSession | null {
    return this.memo('activeSession', () => {
      return this.state.sessions.find((s) => s.status === 'in_progress' && !s.deletedAt) || null;
    });
  }

  public getSets(sessionId?: string): LoggedSet[] {
    if (sessionId) {
      return this.memo(`sets:${sessionId}`, () =>
        this.state.sets.filter((s) => !s.deletedAt && s.sessionId === sessionId)
      );
    }
    return this.memo('sets', () => this.state.sets.filter((s) => !s.deletedAt));
  }

  public getCustomFoods(): CustomFood[] {
    return this.memo('customFoods', () => this.state.customFoods.filter((f) => !f.deletedAt));
  }

  public getRecipes(): Recipe[] {
    return this.memo('recipes', () => this.state.recipes.filter((r) => !r.deletedAt));
  }

  public getFoodLogs(date?: string): FoodLog[] {
    if (date) {
      return this.memo(`foodLogs:${date}`, () =>
        this.state.foodLogs.filter((f) => !f.deletedAt && f.date === date)
      );
    }
    return this.memo('foodLogs', () => this.state.foodLogs.filter((f) => !f.deletedAt));
  }

  public getWaterLogs(date?: string): WaterLog[] {
    if (date) {
      return this.memo(`waterLogs:${date}`, () =>
        this.state.waterLogs.filter((w) => !w.deletedAt && w.date === date)
      );
    }
    return this.memo('waterLogs', () => this.state.waterLogs.filter((w) => !w.deletedAt));
  }

  public getWaterTotal(date: string): number {
    return this.memo(`waterTotal:${date}`, () =>
      this.getWaterLogs(date).reduce((sum, item) => sum + item.amountMl, 0)
    );
  }

  public getBodyMeasurements(): BodyMeasurement[] {
    return this.memo('measurements', () =>
      this.state.measurements.filter((m) => !m.deletedAt)
    );
  }

  /**
   * Record today's body-weight point. Stable id per (user, date) so re-saves
   * update the same point instead of stacking duplicates. Also moves the
   * profile weight itself, so Profile and analysis screens show the logged
   * weight immediately (and it syncs like any profile edit).
   */
  public recordBodyWeight(weightKg: number, date?: string): void {
    const userId = this.state.user?.id;
    if (!userId || !(weightKg > 0)) return;
    const day = date || toLocalDateKey();
    const now = new Date().toISOString();
    const id = `bm_${userId}_${day}`;
    const idx = this.state.measurements.findIndex((m) => m.id === id);
    const row: BodyMeasurement = {
      id,
      userId,
      date: day,
      weightKg,
      createdAt: idx >= 0 ? this.state.measurements[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) this.state.measurements[idx] = row;
    else this.state.measurements.push(row);
    this.enqueueMutation('bodyMeasurement', id, 'upsert', row);
    // Profile follows only today's log: backfilling history must not move
    // the current profile weight.
    if (
      this.state.user &&
      this.state.user.id === userId &&
      day >= toLocalDateKey() &&
      this.state.user.weightKg !== weightKg
    ) {
      const updated = { ...this.state.user, weightKg, updatedAt: now };
      this.state.user = updated;
      this.enqueueMutation('user', userId, 'upsert', updated);
    }
    this.persist();
  }

  /** Consent accepted by this account, oldest first. Compliance evidence. */
  public getConsents(): ConsentRecord[] {
    return this.memo('consents', () =>
      [...this.state.consents].sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt))
    );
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

  /**
   * Cached coach pairings for this account. coach_clients on the server is
   * the source of truth; this mirror is local-only (never enqueued to the
   * outbox) and lets the Workout Coach tab filter to live coaches offline.
   */
  public getLinkedCoaches(): Pick<CoachClientLink, 'coachId' | 'status' | 'expiresAt'>[] {
    return this.memo('linkedCoaches', () => [...this.state.linkedCoaches]);
  }

  /** Null until pairings have been fetched at least once (unknown vs known-empty). */
  public getCoachLinksFetchedAt(): string | null {
    return this.state.coachLinksFetchedAt;
  }

  public setLinkedCoaches(links: Pick<CoachClientLink, 'coachId' | 'status' | 'expiresAt'>[]): void {
    this.state.linkedCoaches = (links || []).map((l) => ({
      coachId: l.coachId,
      status: l.status,
      expiresAt: l.expiresAt ?? null,
    }));
    this.state.coachLinksFetchedAt = new Date().toISOString();
    this.persist();
    this.notify();
  }

  // --- WRITES (Write Local First, Enqueue Mutation in Outbox) ---

  public setUser(user: User | null) {
    const prevWeight = this.state.user?.weightKg;
    this.state.user = user;
    if (user) {
      this.enqueueMutation('user', user.id, 'upsert', user);
      // A changed profile weight starts (or updates) today's history point,
      // which is what the coach weight graph reads.
      if (user.weightKg > 0 && user.weightKg !== prevWeight) {
        this.recordBodyWeight(user.weightKg);
      }
    }
    this.persist();
    this.notify();
  }

  /**
   * Consent is compliance evidence, so it has to outlive the device — losing or
   * reinstalling the app must not erase the record of what was agreed to.
   */
  public addConsent(consent: ConsentRecord) {
    const idx = this.state.consents.findIndex((c) => c.id === consent.id);
    if (idx >= 0) {
      this.state.consents[idx] = consent;
    } else {
      this.state.consents.push(consent);
    }
    this.enqueueMutation('consent', consent.id, 'upsert', consent);
    this.persist();
  }

  public withdrawConsent(id: string): void {
    const index = this.state.consents.findIndex((consent) => consent.id === id);
    if (index < 0 || this.state.consents[index].withdrawnAt) return;
    const withdrawn = {
      ...this.state.consents[index],
      withdrawnAt: new Date().toISOString(),
    };
    this.state.consents[index] = withdrawn;
    this.enqueueMutation('consent', id, 'upsert', withdrawn);
    this.persist();
  }

  public saveDietProfile(profile: DietProfile) {
    this.state.dietProfile = profile;
    this.enqueueMutation('dietProfile', profile.id, 'upsert', profile);
    this.persist();
  }

  /**
   * Branch starter templates by fitness level. Only replaces untouched
   * starter seeds (never user-created or user-edited routines): beginners
   * end up with the single full-body template, everyone else with PPL.
   */
  public seedTemplatesForLevel(userId: string, fitnessLevel?: string | null): void {
    const wantBeginner = fitnessLevel === 'beginner';
    const current = this.state.templates.filter((t) => !t.deletedAt);
    const onlyUntouchedStarters =
      current.length > 0 &&
      current.every((t) => {
        const isStarter = STANDARD_STARTER_IDS.has(t.id) || BEGINNER_STARTER_IDS.has(t.id);
        if (!isStarter) return false;
        return t.createdAt === t.updatedAt;
      });
    const alreadyCorrect =
      wantBeginner
        ? current.length === 1 && current[0].id === 'tmpl_fullbody_beginner_a'
        : current.length === 3 && current.every((t) => STANDARD_STARTER_IDS.has(t.id));
    if (alreadyCorrect) return;
    // Fresh accounts (no templates) always get the right set.
    // Accounts holding only untouched starters get swapped.
    if (current.length !== 0 && !onlyUntouchedStarters) return;
    const next = getStarterTemplatesFor(fitnessLevel, userId);
    // Preserve coach-assigned rows (stamped assignedBy) across the swap.
    const assigned = this.state.templates.filter((t) => (t as any).assignedBy && !t.deletedAt);
    this.state.templates = [...next, ...assigned];
    for (const t of next) this.enqueueMutation('template', t.id, 'upsert', t);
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

  /**
   * One-time backfill: stamp pre-existing copies with their explore source
   * id by exact name match. Only touches templates that lack the field, so
   * renamed copies and user-created templates are never mislabeled. Returns
   * the number of stamped rows.
   */
  public backfillTemplateSources(items: { id: string; name: string }[]): number {
    let stamped = 0;
    for (const t of this.state.templates) {
      if (t.deletedAt || t.sourceExploreId) continue;
      const match = items.find((it) => it.name === t.name);
      if (!match) continue;
      t.sourceExploreId = match.id;
      t.updatedAt = new Date().toISOString();
      this.enqueueMutation('template', t.id, 'upsert', t);
      stamped++;
    }
    if (stamped > 0) this.persist();
    return stamped;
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
    // Cheap: the outbox is bounded by the athlete's distinct rows, so this
    // rebuild stays small and gives a hard bound rather than a soft one.
    this.compactOutbox();
  }

  /**
   * The server upserts a single row per (entity, entityId) and keeps only the
   * newest version, so any mutation superseded by a later one for the same row
   * is dead weight: we would keep re-sending it, re-serializing it into every
   * save, and holding it for as long as the device stays offline. Collapse to
   * the newest mutation per row.
   */
  private compactOutbox() {
    const newest = new Map<string, SyncMutation>();
    for (const m of this.state.outbox) newest.set(`${m.entity}:${m.entityId}`, m);
    this.state.outbox = [...newest.values()];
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
              // Fail closed when the row carries no timestamp: an undated
              // (e.g. legacy) server row must never clobber a newer local one.
              if (updatedAt && updatedAt >= (cur.updatedAt || '')) this.state.sessions[idx] = { ...cur, ...data };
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
              // Fail closed when the row carries no timestamp (see sessions).
              if (updatedAt && updatedAt >= (cur.updatedAt || '')) this.state.sets[idx] = { ...cur, ...data };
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
          case 'bodyMeasurement': {
            if (!id) break;
            let applied: BodyMeasurement | null = null;
            const idx = this.state.measurements.findIndex((m) => m.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.measurements[idx] = { ...this.state.measurements[idx], ...data, deletedAt };
            } else if (idx >= 0) {
              const cur = this.state.measurements[idx];
              // Fail closed when the row carries no timestamp: an undated
              // stale point must never move the profile weight.
              if (updatedAt && updatedAt >= (cur.updatedAt || '')) {
                this.state.measurements[idx] = { ...cur, ...data };
                applied = this.state.measurements[idx];
              }
            } else {
              this.state.measurements.push(data);
              applied = data;
            }
            // A pulled point for today-or-later moves the profile too,
            // mirroring recordBodyWeight — otherwise Home (latest point)
            // and Profile/analysis (profile weight) show different numbers.
            if (
              applied &&
              !applied.deletedAt &&
              applied.weightKg > 0 &&
              applied.date >= toLocalDateKey() &&
              this.state.user &&
              this.state.user.id === applied.userId &&
              applied.weightKg !== this.state.user.weightKg &&
              (!this.state.user.updatedAt || (applied.updatedAt || '') >= this.state.user.updatedAt)
            ) {
              const now = new Date().toISOString();
              const updatedUser = { ...this.state.user, weightKg: applied.weightKg, updatedAt: now };
              this.state.user = updatedUser;
              this.enqueueMutation('user', updatedUser.id, 'upsert', updatedUser);
            }
            break;
          }
          case 'consent': {
            if (!id) break;
            const idx = this.state.consents.findIndex((c) => c.id === id);
            if (deletedAt) {
              if (idx >= 0) this.state.consents.splice(idx, 1);
            } else if (idx >= 0) {
              this.state.consents[idx] = { ...this.state.consents[idx], ...data };
            } else {
              this.state.consents.push(data);
            }
            break;
          }
          case 'user': {
            if (!deletedAt && id && !this.state.user) {
              // Fresh store (e.g. re-login after logout wiped the device):
              // adopt the cloud profile instead of leaving the caller to
              // fabricate placeholder defaults. Validate the shape first —
              // anything malformed falls through to the normal fallback.
              const adopted = coercePulledUser(id, data);
              if (adopted) {
                this.state.user = adopted;
              }
            } else if (!deletedAt && id && this.state.user && this.state.user.id === id) {
              const cur = this.state.user;
              // Last-write-wins like every other entity: a stale server row
              // must not clobber a newer local profile (that split Home's
              // latest-point weight vs Profile/analysis). Fail closed when
              // the row carries no timestamp.
              if (updatedAt && updatedAt >= (cur.updatedAt || '')) {
                const prevWeight = cur.weightKg;
                const next = { ...cur, ...data };
                this.state.user = next;
                if (next.weightKg > 0 && next.weightKg !== prevWeight) {
                  // Same coupling as setUser: a changed profile weight
                  // starts (or updates) today's history point.
                  this.recordBodyWeight(next.weightKg);
                }
              }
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

  /**
   * Full database wipe (account deletion or logout). Async because the
   * underlying storage is: callers must await this or the next account can
   * start writing before the removals land, and a crash mid-logout would
   * leave the previous athlete's data on disk.
   */
  public async wipe(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    const userId = this.state.user?.id;
    this.replaceState(this.getEmptyState());
    this.notify();
    try {
      // Let any queued save land first, otherwise it would write the old
      // snapshot back over the keys we are about to remove.
      await this.writeChain;
      await Promise.all([
        safeStorage.removeItem(LEGACY_STORAGE_KEY),
        safeStorage.removeItem(ACTIVE_USER_KEY),
        userId ? safeStorage.removeItem(storageKeyFor(userId)) : Promise.resolve(),
      ]);
    } catch (e) {
      console.error('Error wiping local DB', e);
    }
  }
}

export const localDb = new LocalDatabase();
