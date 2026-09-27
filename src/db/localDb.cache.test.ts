/**
 * The local store's getters are reference-stable between writes.
 *
 * Screens copy getter results into `useState`. When each call returned a fresh
 * array from `.filter(...)`, `Object.is` never matched, so React re-rendered the
 * entire tab on every single local write — logging one set re-rendered 175 nodes
 * for data that had not changed, which is the jitter reported on the workout
 * screen.
 *
 * These assertions pin the identity contract. The returned *contents* are
 * unchanged; only the array reference is reused.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LoggedSet, User, WorkoutSession } from '../types';

const STORAGE_KEY = 'reploop_local_db_v1';
const ACTIVE_USER_KEY = 'reploop_active_user_v1';

const makeUser = (id: string): User => {
  const now = new Date().toISOString();
  return {
    id, email: `${id}@e.com`, name: 'A', dob: '1995-04-01', sex: 'male',
    heightCm: 180, weightKg: 80,
    unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
    createdAt: now, updatedAt: now,
  } as User;
};

const makeSession = (id: string, status: WorkoutSession['status'] = 'completed'): WorkoutSession => {
  const now = new Date().toISOString();
  return {
    id, userId: 'u1', name: 'P', startedAt: now, durationSeconds: 1,
    status, createdAt: now, updatedAt: now,
  } as WorkoutSession;
};

const makeSet = (id: string, sessionId: string): LoggedSet => {
  const now = new Date().toISOString();
  return {
    id, sessionId, exerciseId: 'ex', setIndex: 0, weightKg: 100, reps: 5,
    type: 'working', performedAt: now, createdAt: now, updatedAt: now,
  } as LoggedSet;
};

let db: typeof import('./localDb').localDb;

beforeEach(async () => {
  jest.resetModules();
  await AsyncStorage.clear();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  db = require('./localDb').localDb;
  await db.init();
  db.setUser(makeUser('u1'));
});

const STABLE = [
  'getSessions',
  'getSets',
  'getTemplates',
  'getCustomFoods',
  'getRecipes',
  'getFoodLogs',
  'getWaterLogs',
  'getConsents',
] as const;

describe('getter reference stability', () => {
  it('returns the same array reference when nothing changed', () => {
    db.upsertSession(makeSession('s1'));
    db.upsertSet(makeSet('set1', 's1'));

    for (const name of STABLE) {
      const first = (db[name] as () => unknown)();
      const second = (db[name] as () => unknown)();
      expect(second).toBe(first);
    }
  });

  it('returns the same object for scalar reads', () => {
    expect(db.getActiveSession()).toBe(db.getActiveSession());
    expect(db.getDietProfile()).toBe(db.getDietProfile());
  });

  it('returns the same water total for a date', () => {
    expect(db.getWaterTotal('2026-03-10')).toBe(db.getWaterTotal('2026-03-10'));
  });

  it('returns a new reference after a write', () => {
    db.upsertSession(makeSession('s1'));
    const before = db.getSessions();
    db.upsertSession(makeSession('s2'));
    expect(db.getSessions()).not.toBe(before);
    expect(db.getSessions()).toHaveLength(2);
  });

  it('reflects a soft delete immediately', () => {
    db.upsertSession(makeSession('s1'));
    expect(db.getSessions()).toHaveLength(1);
    db.deleteSession('s1');
    expect(db.getSessions()).toHaveLength(0);
  });

  it('keeps per-session set reads isolated and stable', () => {
    db.upsertSession(makeSession('s1'));
    db.upsertSession(makeSession('s2'));
    db.upsertSet(makeSet('a', 's1'));
    db.upsertSet(makeSet('b', 's2'));

    expect(db.getSets('s1').map((s) => s.id)).toEqual(['a']);
    expect(db.getSets('s2').map((s) => s.id)).toEqual(['b']);
    expect(db.getSets('s1')).toBe(db.getSets('s1'));
    expect(db.getSets('s1')).not.toBe(db.getSets('s2'));
  });

  it('keeps persisted state clean even if a caller mutates a result', async () => {
    // The cache hands out the same array on every call, so a caller that pushes
    // into it pollutes the cached view until the next write. That is a
    // documented contract violation, but it must never reach disk — otherwise a
    // stray mutation would resurrect as real history on the next boot.
    db.upsertSession(makeSession('s1'));
    const sessions = db.getSessions();
    sessions.push(makeSession('injected'));
    await db.flush();

    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rebooted = require('./localDb').localDb as typeof import('./localDb').localDb;
    await rebooted.init();
    expect(rebooted.getSessions().map((s) => s.id)).toEqual(['s1']);
  });

  it('scopes cached reads per user', async () => {
    db.upsertSession(makeSession('s1'));
    expect(db.getSessions()).toHaveLength(1);
    // switchUser reads the persisted document, so land the debounced write.
    await db.flush();
    await db.switchUser('u2');
    expect(db.getSessions()).toHaveLength(0);
    await db.switchUser('u1');
    expect(db.getSessions()).toHaveLength(1);
  });

  it('survives a wipe without serving stale cached rows', async () => {
    db.upsertSession(makeSession('s1'));
    expect(db.getSessions()).toHaveLength(1);
    await db.wipe();
    expect(db.getSessions()).toHaveLength(0);
  });

  it('clears the cache on rehydrate from disk', async () => {
    db.upsertSession(makeSession('s1'));
    await db.flush();
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fresh = require('./localDb').localDb as typeof import('./localDb').localDb;
    await fresh.init();
    expect(fresh.getSessions()).toHaveLength(1);
    // The legacy key must be gone so a later boot cannot resurrect it.
    expect(await AsyncStorage.getItem(ACTIVE_USER_KEY)).toBe('u1');
    expect(await AsyncStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
