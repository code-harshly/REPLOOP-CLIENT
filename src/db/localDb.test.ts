import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LoggedSet, User, WorkoutSession } from '../types';

/**
 * The local store is the source of truth for an athlete's history, so these
 * tests focus on the three ways it can silently lose or leak data: the sync
 * merge rules, per-account isolation, and erasure.
 */

const STORAGE_KEY = 'reploop_local_db_v1';
const ACTIVE_USER_KEY = 'reploop_active_user_v1';
const keyFor = (userId: string) => `${STORAGE_KEY}:${userId}`;

function makeUser(id: string, name: string): User {
  const now = new Date().toISOString();
  return {
    id,
    email: `${id}@example.com`,
    name,
    dob: '1995-04-01',
    sex: 'male',
    heightCm: 180,
    weightKg: 80,
    unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
    createdAt: now,
    updatedAt: now,
  };
}

function makeSession(id: string, userId: string, overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  const now = new Date().toISOString();
  return {
    id,
    userId,
    name: 'Push A',
    startedAt: now,
    durationSeconds: 3600,
    status: 'completed',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as WorkoutSession;
}

function makeSet(id: string, sessionId: string, overrides: Partial<LoggedSet> = {}): LoggedSet {
  const now = new Date().toISOString();
  return {
    id,
    sessionId,
    exerciseId: 'ex_bb_bench',
    weightKg: 100,
    reps: 5,
    type: 'working',
    performedAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as LoggedSet;
}

/** Read the raw persisted blob for a user, bypassing the in-memory store. */
async function readPersisted(userId: string): Promise<any | null> {
  const raw = await AsyncStorage.getItem(keyFor(userId));
  return raw ? JSON.parse(raw) : null;
}

/**
 * localDb is a module singleton and init() memoizes its promise (correct in the
 * app — it boots once — but it means a test can never re-read storage). So each
 * test gets a freshly required module.
 */
let localDb: typeof import('./localDb').localDb;

beforeEach(async () => {
  jest.resetModules();
  await AsyncStorage.clear();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  localDb = require('./localDb').localDb;
});

describe('outbox', () => {
  it('enqueues a mutation for every write', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.upsertSet(makeSet('set1', 's1'));

    const entities = localDb.getOutbox().map((m) => `${m.op}:${m.entity}`);
    expect(entities).toEqual(expect.arrayContaining(['upsert:user', 'upsert:session', 'upsert:set']));
  });

  it('assigns a unique id to each mutation', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.upsertSession(makeSession('s2', 'u1'));
    const ids = localDb.getOutbox().map((m) => m.mutationId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('removes only the acked mutations', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.upsertSession(makeSession('s2', 'u1'));
    const [first, second] = localDb.getOutbox().map((m) => m.mutationId);

    localDb.removeAckedMutations([first]);

    const remaining = localDb.getOutbox().map((m) => m.mutationId);
    expect(remaining).not.toContain(first);
    expect(remaining).toContain(second);
  });

  // A long offline stretch used to grow the outbox without bound, and every
  // write re-serialized all of it. The server keeps one row per entity, so
  // superseded mutations can be dropped.
  it('collapses superseded mutations for the same row', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    for (let i = 0; i < 60; i++) {
      localDb.upsertSet(makeSet('set1', 's1', { weightKg: 100 + i }));
    }
    const forSet1 = localDb.getOutbox().filter((m) => m.entityId === 'set1');
    expect(forSet1).toHaveLength(1);
    expect(forSet1[0].payload.weightKg).toBe(100 + 59);
  });

  it('keeps distinct rows intact when compacting', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    for (let i = 0; i < 40; i++) {
      localDb.upsertSet(makeSet(`set${i}`, 's1', { weightKg: 100 + i }));
      localDb.upsertSet(makeSet('set1', 's1', { weightKg: 100 + i }));
    }
    const distinct = new Set(localDb.getOutbox().map((m) => m.entityId));
    expect(distinct.size).toBe(localDb.getOutbox().length);
  });

  it('lets a delete supersede an earlier upsert of the same row', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.deleteSession('s1');
    const forSession = localDb.getOutbox().filter((m) => m.entityId === 's1');
    expect(forSession).toHaveLength(1);
    expect(forSession[0].op).toBe('delete');
  });
});

describe('applyPullRows merge rules', () => {
  it('inserts a row it has never seen', () => {
    localDb.applyPullRows([
      { entity: 'session', data: makeSession('s9', 'u1'), serverSeq: 1, deletedAt: null },
    ]);
    expect(localDb.getSessions().map((s) => s.id)).toContain('s9');
  });

  it('applies a newer version', () => {
    localDb.upsertSession(makeSession('s1', 'u1', { name: 'Old' }));
    localDb.applyPullRows([
      {
        entity: 'session',
        data: makeSession('s1', 'u1', { name: 'New', updatedAt: '2099-01-01T00:00:00.000Z' }),
        serverSeq: 2,
        deletedAt: null,
      },
    ]);
    expect(localDb.getSessions().find((s) => s.id === 's1')?.name).toBe('New');
  });

  // Last-write-wins: a stale pull must not clobber newer local work.
  it('ignores a stale version', () => {
    localDb.upsertSession(makeSession('s1', 'u1', { name: 'Newer', updatedAt: '2099-01-01T00:00:00.000Z' }));
    localDb.applyPullRows([
      {
        entity: 'session',
        data: makeSession('s1', 'u1', { name: 'Older', updatedAt: '2000-01-01T00:00:00.000Z' }),
        serverSeq: 2,
        deletedAt: null,
      },
    ]);
    expect(localDb.getSessions().find((s) => s.id === 's1')?.name).toBe('Newer');
  });

  // Fail closed: a row with no timestamp (e.g. legacy server data) must
  // never clobber local state, no matter how stale or fresh it looks.
  it('ignores an undated session row rather than clobbering local work', () => {
    localDb.upsertSession(makeSession('s1', 'u1', { name: 'Local' }));
    const { updatedAt: _dropped, ...undated } = makeSession('s1', 'u1', { name: 'Undated' });
    localDb.applyPullRows([
      { entity: 'session', data: undated, serverSeq: 2, deletedAt: null },
    ]);
    expect(localDb.getSessions().find((s) => s.id === 's1')?.name).toBe('Local');
  });

  it('ignores an undated set row rather than clobbering local work', () => {
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.upsertSet(makeSet('set1', 's1', { weightKg: 100 }));
    const { updatedAt: _droppedSet, ...undatedSet } = makeSet('set1', 's1', { weightKg: 60 });
    localDb.applyPullRows([
      { entity: 'set', data: undatedSet, serverSeq: 2, deletedAt: null },
    ]);
    expect(localDb.getSets('s1').find((s) => s.id === 'set1')?.weightKg).toBe(100);
  });

  it('soft-deletes and hides the row from getters', () => {
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.applyPullRows([
      {
        entity: 'session',
        data: { id: 's1', deletedAt: '2026-01-01T00:00:00.000Z' },
        serverSeq: 2,
        deletedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    expect(localDb.getSessions()).toHaveLength(0);
  });

  // Deleting a session remotely must take its sets with it, or the sets screen
  // shows orphans from a workout the athlete no longer has.
  it('cascades a session delete to its sets', () => {
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.upsertSet(makeSet('set1', 's1'));
    localDb.upsertSet(makeSet('set2', 's1'));
    expect(localDb.getSets('s1')).toHaveLength(2);

    localDb.applyPullRows([
      {
        entity: 'session',
        data: { id: 's1', deletedAt: '2026-01-01T00:00:00.000Z' },
        serverSeq: 2,
        deletedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    expect(localDb.getSets('s1')).toHaveLength(0);
  });

  it('leaves sets of other sessions alone when cascading', () => {
    localDb.upsertSession(makeSession('s1', 'u1'));
    localDb.upsertSession(makeSession('s2', 'u1'));
    localDb.upsertSet(makeSet('set1', 's1'));
    localDb.upsertSet(makeSet('set2', 's2'));

    localDb.applyPullRows([
      {
        entity: 'session',
        data: { id: 's1', deletedAt: '2026-01-01T00:00:00.000Z' },
        serverSeq: 2,
        deletedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    expect(localDb.getSets('s2')).toHaveLength(1);
  });

  it('ignores a row with no id rather than corrupting state', () => {
    expect(() =>
      localDb.applyPullRows([{ entity: 'session', data: { name: 'no id' }, serverSeq: 1, deletedAt: null }])
    ).not.toThrow();
  });

  it('ignores an unknown entity', () => {
    expect(() =>
      localDb.applyPullRows([{ entity: 'not_a_thing', data: { id: 'x' }, serverSeq: 1, deletedAt: null }])
    ).not.toThrow();
  });

  it('merges a diet profile', () => {
    localDb.applyPullRows([
      {
        entity: 'dietProfile',
        data: { id: 'dp1', userId: 'u1', goal: 'fat_loss', calorieTarget: 2200, proteinG: 176, carbsG: 220, fatG: 70 },
        serverSeq: 1,
        deletedAt: null,
      },
    ]);
    expect(localDb.getDietProfile()?.calorieTarget).toBe(2200);
  });

  // Consent is compliance evidence. It used to be device-only with no getter,
  // so losing or reinstalling the app erased the record of what was agreed to.
  it('restores a consent record pulled from the cloud', () => {
    localDb.applyPullRows([
      {
        entity: 'consent',
        data: {
          id: 'c1',
          userId: 'u1',
          type: 'terms',
          documentVersion: '2026-01',
          acceptedAt: '2026-01-01T00:00:00.000Z',
        },
        serverSeq: 1,
        deletedAt: null,
      },
    ]);
    expect(localDb.getConsents()).toHaveLength(1);
    expect(localDb.getConsents()[0].type).toBe('terms');
  });

  it('does not duplicate a consent record that already exists', () => {
    const consent = {
      id: 'c1',
      userId: 'u1',
      type: 'privacy' as const,
      documentVersion: '2026-01',
      acceptedAt: '2026-01-01T00:00:00.000Z',
    };
    localDb.addConsent(consent);
    localDb.addConsent(consent);
    expect(localDb.getConsents()).toHaveLength(1);
  });

  it('enqueues consent so it reaches the cloud', () => {
    localDb.addConsent({
      id: 'c1',
      userId: 'u1',
      type: 'terms',
      documentVersion: '2026-01',
      acceptedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(localDb.getOutbox().some((m) => m.entity === 'consent' && m.entityId === 'c1')).toBe(true);
  });

  it('records consent withdrawal and enqueues it for cloud sync', () => {
    localDb.addConsent({
      id: 'c1',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: '2026-01-01T00:00:00.000Z',
    });

    localDb.withdrawConsent('c1');

    expect(localDb.getConsents().find((consent) => consent.id === 'c1')?.withdrawnAt).toBeTruthy();
    expect(localDb.getOutbox().find((mutation) => mutation.entityId === 'c1')?.payload.withdrawnAt).toBeTruthy();
  });
});

describe('per-account isolation', () => {
  it('namespaces the persisted store by user id', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    await localDb.flush();

    const persisted = await readPersisted('u1');
    expect(persisted.user.id).toBe('u1');
    expect(persisted.sessions).toHaveLength(1);
  });

  // The old code mirrored every user's state into one global key, so a second
  // account on the same device could load and display the first one's history.
  it('never writes the previous account to the shared legacy key', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    await localDb.flush();

    expect(await AsyncStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('gives a second account its own empty store', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    await localDb.flush();

    await localDb.switchUser('u2');

    expect(localDb.getSessions()).toHaveLength(0);
    expect(localDb.getUser()).toBeNull();
  });

  it('stamps starter templates with the account that owns them', async () => {
    await localDb.switchUser('u2');
    localDb.setUser(makeUser('u2', 'Sam'));
    await localDb.flush();
    // Templates are the one thing a fresh account does start with.
    const persisted = await readPersisted('u2');
    expect(persisted.templates.length).toBeGreaterThan(0);
    for (const t of persisted.templates) {
      expect(t.userId).toBe('u2');
    }
  });

  // Editing a starter template used to mutate the shared module-level constant,
  // so the next account on this process inherited the previous edits.
  it('does not let one account edit another account starter templates', async () => {
    await localDb.switchUser('u1');
    localDb.setUser(makeUser('u1', 'Alex'));
    const template = localDb.getTemplates()[0];
    localDb.upsertTemplate({ ...template, name: "Alex's Custom Split" });
    await localDb.flush();

    await localDb.switchUser('u2');
    expect(localDb.getTemplates().map((t) => t.name)).not.toContain("Alex's Custom Split");
  });
});

describe('explore source backfill', () => {
  function makeTemplate(id: string, name: string, overrides: Record<string, unknown> = {}) {
    const now = new Date().toISOString();
    return {
      id,
      userId: 'u1',
      name,
      sortOrder: 0,
      exercises: [],
      createdAt: now,
      updatedAt: now,
      ...overrides,
    } as Parameters<typeof localDb.upsertTemplate>[0];
  }

  it('stamps legacy copies by exact name match and skips the rest', async () => {
    await localDb.switchUser('u1');
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertTemplate(makeTemplate('legacy_1', 'Push Power'));
    localDb.upsertTemplate(makeTemplate('renamed_1', 'My Renamed Copy'));
    localDb.upsertTemplate(makeTemplate('stamped_1', 'Push Power', { sourceExploreId: 'explore_other' }));
    await localDb.flush();

    const stamped = localDb.backfillTemplateSources([
      { id: 'explore_push_power', name: 'Push Power' },
    ]);
    expect(stamped).toBe(1);
    expect(localDb.getTemplates().find((t) => t.id === 'legacy_1')?.sourceExploreId).toBe(
      'explore_push_power',
    );
    // Renamed copies are never mislabeled; already-stamped rows are untouched.
    expect(localDb.getTemplates().find((t) => t.id === 'renamed_1')?.sourceExploreId).toBeUndefined();
    expect(localDb.getTemplates().find((t) => t.id === 'stamped_1')?.sourceExploreId).toBe(
      'explore_other',
    );
    await localDb.flush();
    const persisted = await readPersisted('u1');
    expect(
      persisted.templates.find((t: { id: string }) => t.id === 'legacy_1')?.sourceExploreId,
    ).toBe('explore_push_power');
  });
});

describe('wipe', () => {
  it('clears in-memory state', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    await localDb.wipe();

    expect(localDb.getUser()).toBeNull();
    expect(localDb.getSessions()).toHaveLength(0);
    expect(localDb.getOutbox()).toHaveLength(0);
  });

  // Erasure is awaited by the caller; these assert the writes actually land.
  it('erases the account from disk', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    await localDb.flush();
    expect(await readPersisted('u1')).not.toBeNull();

    await localDb.wipe();

    expect(await AsyncStorage.getItem(keyFor('u1'))).toBeNull();
    expect(await AsyncStorage.getItem(ACTIVE_USER_KEY)).toBeNull();
  });

  it('leaves no other account readable through the shared key', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    await localDb.wipe();

    // A reinstall reads whatever is under the legacy key; it must be empty.
    expect(await AsyncStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  // A save already in flight used to land *after* the removals and put the
  // athlete's data straight back on disk, so logging out did not actually
  // erase anything.
  it('is not undone by a save that was already in flight', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));

    // Do NOT await: this is the race.
    const inFlight = localDb.flush();
    const wipe = localDb.wipe();
    await Promise.all([inFlight, wipe]);

    expect(await AsyncStorage.getItem(keyFor('u1'))).toBeNull();
    expect(await AsyncStorage.getItem(ACTIVE_USER_KEY)).toBeNull();

    // And a fresh boot must come up empty.
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rebooted = require('./localDb').localDb as typeof import('./localDb').localDb;
    await rebooted.init();
    expect(rebooted.getUser()).toBeNull();
    expect(rebooted.getSessions()).toHaveLength(0);
  });
});

describe('init', () => {
  it('is safe to call concurrently', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.upsertSession(makeSession('s1', 'u1'));
    await localDb.flush();

    await Promise.all([localDb.init(), localDb.init(), localDb.init()]);

    expect(localDb.getUser()?.id).toBe('u1');
    expect(localDb.getSessions()).toHaveLength(1);
  });

  // Pre-namespacing builds wrote to one global key. It is adopted once so an
  // upgrade does not lose history, then deleted.
  it('adopts legacy pre-namespacing data once, then removes it', async () => {
    const now = new Date().toISOString();
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        user: makeUser('u9', 'Legacy'),
        sessions: [makeSession('legacy1', 'u9')],
        sets: [],
        outbox: [],
      })
    );

    await localDb.init();

    expect(localDb.getUser()?.id).toBe('u9');
    expect(localDb.getSessions().map((s) => s.id)).toContain('legacy1');
    expect(await AsyncStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(now).toBeTruthy();
  });

  it('starts empty for a genuinely fresh install', async () => {
    await localDb.init();
    expect(localDb.getUser()).toBeNull();
    expect(localDb.getSessions()).toHaveLength(0);
  });
});

describe('water logging', () => {
  it('replaces the day total rather than accumulating', () => {
    localDb.setWaterTotalForDay('2026-03-10', 1000);
    localDb.setWaterTotalForDay('2026-03-10', 2500);
    expect(localDb.getWaterTotal('2026-03-10')).toBe(2500);
  });

  it('keeps days independent', () => {
    localDb.setWaterTotalForDay('2026-03-10', 1000);
    localDb.setWaterTotalForDay('2026-03-11', 2000);
    expect(localDb.getWaterTotal('2026-03-10')).toBe(1000);
    expect(localDb.getWaterTotal('2026-03-11')).toBe(2000);
  });

  it('setting zero clears the day', () => {
    localDb.setWaterTotalForDay('2026-03-10', 1000);
    localDb.setWaterTotalForDay('2026-03-10', 0);
    expect(localDb.getWaterTotal('2026-03-10')).toBe(0);
  });
});

describe('linked coach pairings cache', () => {  const FUTURE = '2999-01-01T00:00:00.000Z';

  it('starts unknown (never fetched)', async () => {
    await localDb.wipe();
    expect(localDb.getLinkedCoaches()).toEqual([]);
    expect(localDb.getCoachLinksFetchedAt()).toBeNull();
  });

  it('persists links and marks them fetched without touching the sync outbox', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    // Drain the user upsert mutation so only link writes could add more.
    localDb.removeAckedMutations(localDb.getOutbox().map((m) => m.mutationId));

    localDb.setLinkedCoaches([{ coachId: 'coach-9', status: 'active', expiresAt: FUTURE }]);
    await localDb.flush();

    expect(localDb.getLinkedCoaches()).toEqual([
      { coachId: 'coach-9', status: 'active', expiresAt: FUTURE },
    ]);
    expect(localDb.getCoachLinksFetchedAt()).not.toBeNull();
    expect(localDb.getOutbox()).toHaveLength(0);

    const persisted = await readPersisted('u1');
    expect(persisted.linkedCoaches).toEqual([
      { coachId: 'coach-9', status: 'active', expiresAt: FUTURE },
    ]);
  });

  it('fills defaults when hydrating a blob written before the cache existed', async () => {
    const legacy: any = {
      user: makeUser('u8', 'Old'),
      templates: [],
      sessions: [],
      sets: [],
      outbox: [],
    };
    await AsyncStorage.setItem(keyFor('u8'), JSON.stringify(legacy));

    await localDb.switchUser('u8');

    expect(localDb.getLinkedCoaches()).toEqual([]);
    expect(localDb.getCoachLinksFetchedAt()).toBeNull();
  });

  it('does not leak one account links into another', async () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.setLinkedCoaches([{ coachId: 'coach-9', status: 'active', expiresAt: FUTURE }]);
    await localDb.flush();

    await localDb.switchUser('u2');

    expect(localDb.getLinkedCoaches()).toEqual([]);
    expect(localDb.getCoachLinksFetchedAt()).toBeNull();
  });
});

describe('body measurements (coach weight graph)', () => {
  it('records a point when the profile weight changes', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    expect(localDb.getBodyMeasurements()).toHaveLength(1);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(80);

    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 81 });
    const rows = localDb.getBodyMeasurements();
    // Same day: stable id, updated in place — no duplicate points.
    expect(rows).toHaveLength(1);
    expect(rows[0].weightKg).toBe(81);
  });

  it('records nothing when the weight is unchanged', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.removeAckedMutations(localDb.getOutbox().map((m) => m.mutationId));
    localDb.setUser(makeUser('u1', 'Alex'));
    expect(localDb.getBodyMeasurements()).toHaveLength(1);
    expect(localDb.getOutbox().filter((m) => m.entity === 'bodyMeasurement')).toHaveLength(0);
  });

  it('moves the profile weight so Profile and analysis screens follow', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.recordBodyWeight(82);
    expect(localDb.getUser()?.weightKg).toBe(82);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(82);
    // Both rows queued for sync.
    const entities = localDb.getOutbox().map((m) => m.entity);
    expect(entities).toContain('bodyMeasurement');
    expect(entities).toContain('user');
  });

  it('backfilling a past day leaves the current profile weight alone', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    localDb.recordBodyWeight(70, '2020-01-01');
    expect(localDb.getUser()?.weightKg).toBe(80);
    expect(localDb.getBodyMeasurements().find((m) => m.date === '2020-01-01')?.weightKg).toBe(70);
  });

  it('queues the measurement for sync', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    const queued = localDb.getOutbox().filter((m) => m.entity === 'bodyMeasurement');
    expect(queued).toHaveLength(1);
    expect(queued[0].op).toBe('upsert');
  });

  it('merges pulled measurements with last-write-wins', () => {
    localDb.setUser(makeUser('u1', 'Alex'));
    const local = localDb.getBodyMeasurements()[0];
    localDb.applyPullRows([
      { entity: 'bodyMeasurement', data: { ...local, weightKg: 79, updatedAt: '2000-01-01T00:00:00.000Z' }, serverSeq: 1, deletedAt: null },
    ]);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(80);
    localDb.applyPullRows([
      { entity: 'bodyMeasurement', data: { id: 'bm_u1_2026-01-02', userId: 'u1', date: '2026-01-02', weightKg: 78, createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' }, serverSeq: 2, deletedAt: null },
    ]);
    expect(localDb.getBodyMeasurements()).toHaveLength(2);
  });

  it('ignores a stale pulled user row so Home and Profile stay in step', () => {
    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 77 });
    localDb.applyPullRows([
      { entity: 'user', data: { ...makeUser('u1', 'Alex'), weightKg: 80, updatedAt: '2000-01-01T00:00:00.000Z' }, serverSeq: 3, deletedAt: null },
    ]);
    expect(localDb.getUser()?.weightKg).toBe(77);
    expect(localDb.getBodyMeasurements()).toHaveLength(1);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(77);
  });

  it('a newer pulled user row moves today\'s history point with it', () => {
    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 77 });
    localDb.applyPullRows([
      { entity: 'user', data: { ...makeUser('u1', 'Alex'), weightKg: 80, updatedAt: '2999-01-01T00:00:00.000Z' }, serverSeq: 3, deletedAt: null },
    ]);
    expect(localDb.getUser()?.weightKg).toBe(80);
    expect(localDb.getBodyMeasurements()).toHaveLength(1);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(80);
  });

  it('a newer pulled today-point moves the profile with it', () => {
    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 80 });
    const local = localDb.getBodyMeasurements()[0];
    localDb.applyPullRows([
      { entity: 'bodyMeasurement', data: { ...local, weightKg: 77, updatedAt: '2999-01-01T00:00:00.000Z' }, serverSeq: 3, deletedAt: null },
    ]);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(77);
    expect(localDb.getUser()?.weightKg).toBe(77);
  });

  it('an older pulled today-point leaves the profile alone', () => {
    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 80 });
    const local = localDb.getBodyMeasurements()[0];
    localDb.applyPullRows([
      { entity: 'bodyMeasurement', data: { ...local, weightKg: 77, updatedAt: '2000-01-01T00:00:00.000Z' }, serverSeq: 3, deletedAt: null },
    ]);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(80);
    expect(localDb.getUser()?.weightKg).toBe(80);
  });

  // Regression: an undated 80 kg server row (e.g. legacy signup data) must
  // never push the profile back to the 80 default after the athlete logs a
  // new weight — this used to apply unconditionally and re-seed 80 everywhere.
  it('an undated pulled user row leaves a newer logged weight alone', () => {
    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 85 });
    const { updatedAt: _droppedUser, ...undated } = { ...makeUser('u1', 'Alex'), weightKg: 80 };
    localDb.applyPullRows([
      { entity: 'user', data: undated, serverSeq: 3, deletedAt: null },
    ]);
    expect(localDb.getUser()?.weightKg).toBe(85);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(85);
  });

  it('an undated pulled today-point leaves the profile alone', () => {
    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 85 });
    const local = localDb.getBodyMeasurements()[0];
    const { updatedAt: _droppedPoint, ...undated } = { ...local, weightKg: 80 };
    localDb.applyPullRows([
      { entity: 'bodyMeasurement', data: undated, serverSeq: 3, deletedAt: null },
    ]);
    expect(localDb.getBodyMeasurements()[0].weightKg).toBe(85);
    expect(localDb.getUser()?.weightKg).toBe(85);
  });

  // Re-login restore: logout wipes the device store, so the cloud profile
  // must be adoptable into the empty store instead of forcing callers to
  // fabricate 80/178 placeholder defaults.
  it('adopts a pulled user row when the local store has no user', () => {
    expect(localDb.getUser()).toBeNull();
    const cloud: User = {
      ...makeUser('u1', 'Alex'),
      weightKg: 85,
      heightCm: 182,
      leaderboardCohort: 'gym',
      leaderboardGymId: 'gym-uuid',
      leaderboardGymName: 'City Gym',
      leaderboardGymCity: 'Toronto',
      leaderboardOptIn: true,
      onboardingPlan: {
        goalType: 'cut',
        targetWeightKg: 70,
        lossPace: 'focused',
        autoAdjustCalories: false,
      },
    };
    localDb.applyPullRows([
      { entity: 'user', data: cloud, serverSeq: 9, deletedAt: null },
    ]);
    expect(localDb.getUser()?.weightKg).toBe(85);
    expect(localDb.getUser()?.heightCm).toBe(182);
    expect(localDb.getUser()?.name).toBe('Alex');
    expect(localDb.getUser()?.leaderboardGymId).toBe('gym-uuid');
    expect(localDb.getUser()?.leaderboardOptIn).toBe(true);
    expect(localDb.getUser()?.onboardingPlan).toEqual(cloud.onboardingPlan);
  });

  it('ignores a malformed pulled user row when the store has no user', () => {
    expect(localDb.getUser()).toBeNull();
    localDb.applyPullRows([
      { entity: 'user', data: { id: 'u1', weightKg: 0, heightCm: 0 }, serverSeq: 9, deletedAt: null },
    ]);
    expect(localDb.getUser()).toBeNull();
  });

  it('never adopts a pulled user row over an existing profile', () => {
    localDb.setUser({ ...makeUser('u1', 'Alex'), weightKg: 85 });
    localDb.applyPullRows([
      { entity: 'user', data: { ...makeUser('u1', 'Alex'), weightKg: 90, updatedAt: '2999-01-01T00:00:00.000Z' }, serverSeq: 9, deletedAt: null },
    ]);
    // Newer row still wins through the normal last-write-wins path.
    expect(localDb.getUser()?.weightKg).toBe(90);
  });
});
