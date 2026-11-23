import { ensureSupabaseSession } from '../auth/authService';
import { localDb } from '../../db/localDb';
import type { User } from '../../types';
import type { LeaderboardSetup } from './LeaderboardSetupScreen';

export interface GymOption {
  id: string;
  name: string;
  city: string;
}

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  avatarUrl: string | null;
  workouts: number;
  isCurrentUser: boolean;
}

export type LeaderboardPeriod = 'weekly' | 'monthly' | 'world';
export type LeaderboardScope = 'global' | 'gym' | 'home';

export interface LeaderboardSettings {
  setup: LeaderboardSetup;
  hasCohort: boolean;
}

interface RpcError {
  message: string;
}

interface RpcResult<T> {
  data: T | null;
  error: RpcError | null;
}

interface GymRow {
  id: string;
  name: string;
  city: string | null;
}

interface SettingsRow {
  cohort: 'gym' | 'home' | null;
  gym_id: string | null;
  gym_name: string | null;
  gym_city: string | null;
  opt_in: boolean;
}

interface WeeklyLeaderboardRow {
  rank: number | string;
  display_name: string;
  avatar_url: string | null;
  workouts: number | string;
  is_current_user: boolean;
}

interface ProfileUpsert {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  dob: string | null;
  sex: 'male' | 'female' | null;
  height_cm: number;
  weight_kg: number;
  leaderboard_cohort: 'gym' | null;
  leaderboard_gym_id: string | null;
  leaderboard_opt_in: boolean;
  updated_at: string;
}

interface LeaderboardClient {
  rpc<T>(name: string, args?: Record<string, string>): Promise<RpcResult<T>>;
  from(table: 'profiles'): {
    upsert(values: ProfileUpsert, options: { onConflict: 'id' }): Promise<RpcResult<unknown>>;
  };
}

const settingsCache = new Map<string, LeaderboardSettings>();
const weeklyLeaderboardCache = new Map<string, LeaderboardEntry[]>();
const weeklyLeaderboardRequests = new Map<string, Promise<LeaderboardEntry[]>>();

function leaderboardCacheKey(userId: string, scope: LeaderboardScope, period: LeaderboardPeriod) {
  return `${userId}:${scope}:${period}`;
}

function clearLeaderboardCache(userId: string) {
  for (const key of weeklyLeaderboardCache.keys()) {
    if (key.startsWith(`${userId}:`)) weeklyLeaderboardCache.delete(key);
  }
  for (const key of weeklyLeaderboardRequests.keys()) {
    if (key.startsWith(`${userId}:`)) weeklyLeaderboardRequests.delete(key);
  }
}

async function requireSession() {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('Sign in again to use the leaderboard.');
  return ctx;
}

function leaderboardClient(client: unknown): LeaderboardClient {
  return client as LeaderboardClient;
}

function profileValues(user: User, updatedAt: string): ProfileUpsert {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatar_url: user.avatarUrl ?? null,
    dob: user.dob ?? null,
    sex: user.sex ?? null,
    height_cm: user.heightCm,
    weight_kg: user.weightKg,
    leaderboard_cohort: user.leaderboardCohort === 'gym' ? 'gym' : null,
    leaderboard_gym_id: user.leaderboardGymId ?? null,
    leaderboard_opt_in: user.leaderboardOptIn ?? false,
    updated_at: updatedAt,
  };
}

async function saveProfile(ctx: Awaited<ReturnType<typeof requireSession>>, user: User, updatedAt: string) {
  if (ctx.userId !== user.id) throw new Error('Sign in again to update leaderboard settings.');
  const { error } = await leaderboardClient(ctx.client)
    .from('profiles')
    .upsert(profileValues(user, updatedAt), { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

export async function fetchLeaderboardSettings(): Promise<LeaderboardSettings> {
  const ctx = await requireSession();
  const cached = settingsCache.get(ctx.userId);
  if (cached) return cached;
  const { data, error } = await leaderboardClient(ctx.client).rpc<SettingsRow[]>(
    'get_leaderboard_settings'
  );
  if (error) throw new Error(error.message);
  const row = data?.[0];
  const hasCohort = row?.cohort === 'gym' || row?.cohort === 'home';
  const settings: LeaderboardSettings = {
    setup: {
      cohort: 'gym',
      gymId: row?.gym_id ?? null,
      gymName: row?.gym_name ?? '',
      gymCity: row?.gym_city ?? '',
      optIn: row?.opt_in === true,
    },
    hasCohort,
  };
  settingsCache.set(ctx.userId, settings);
  return settings;
}

export async function searchGyms(query: string): Promise<GymOption[]> {
  const normalized = query.trim();
  if (normalized.length < 2) return [];

  const ctx = await requireSession();
  const { data, error } = await leaderboardClient(ctx.client).rpc<GymRow[]>(
    'search_leaderboard_gyms',
    {
    search_query: normalized,
    }
  );
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    city: row.city ?? '',
  }));
}

export async function createGym(name: string, city: string): Promise<GymOption> {
  const normalizedName = name.trim();
  const normalizedCity = city.trim();
  if (normalizedName.length < 2 || normalizedName.length > 100) {
    throw new Error('Gym name must be between 2 and 100 characters.');
  }
  if (normalizedCity.length < 2 || normalizedCity.length > 100) {
    throw new Error('City must be between 2 and 100 characters.');
  }

  const ctx = await requireSession();
  const { data, error } = await leaderboardClient(ctx.client).rpc<GymRow[]>(
    'create_leaderboard_gym',
    { gym_name: normalizedName, gym_city: normalizedCity }
  );
  if (error) throw new Error(error.message);
  const row = data?.[0];
  if (!row?.id) throw new Error('Could not add that gym. Please try again.');
  return { id: row.id, name: row.name, city: row.city ?? '' };
}

export async function fetchWeeklyLeaderboard(
  scope: LeaderboardScope = 'global',
  period: LeaderboardPeriod = 'weekly',
  forceRefresh = false
): Promise<LeaderboardEntry[]> {
  const ctx = await requireSession();
  const key = leaderboardCacheKey(ctx.userId, scope, period);
  const cached = weeklyLeaderboardCache.get(key);
  if (!forceRefresh && cached) return cached;
  const pending = weeklyLeaderboardRequests.get(key);
  if (!forceRefresh && pending) return pending;

  const request = (async () => {
    const { data, error } = await leaderboardClient(ctx.client).rpc<WeeklyLeaderboardRow[]>(
      'get_workout_leaderboard',
      { requested_scope: scope, requested_period: period }
    );
    if (error) throw new Error(error.message);
    const entries = mapWeeklyLeaderboardRows(data ?? []);
    weeklyLeaderboardCache.set(key, entries);
    return entries;
  })();
  weeklyLeaderboardRequests.set(key, request);
  try {
    return await request;
  } finally {
    if (weeklyLeaderboardRequests.get(key) === request) {
      weeklyLeaderboardRequests.delete(key);
    }
  }
}

export function mapWeeklyLeaderboardRows(rows: WeeklyLeaderboardRow[]): LeaderboardEntry[] {
  return rows.map((row) => ({
    rank: Number(row.rank),
    displayName: row.display_name,
    avatarUrl: row.avatar_url ?? null,
    workouts: Number(row.workouts),
    isCurrentUser: row.is_current_user === true,
  }));
}

export async function setLeaderboardOptIn(optIn: boolean): Promise<void> {
  const user = localDb.getUser();
  if (!user) throw new Error('Sign in again to update leaderboard settings.');
  const ctx = await requireSession();
  const updatedAt = new Date().toISOString();
  const updated = { ...user, leaderboardOptIn: optIn, updatedAt };
  await saveProfile(ctx, updated, updatedAt);
  localDb.setUser(updated);
  clearLeaderboardCache(ctx.userId);
}

export async function saveLeaderboardSetup(setup: LeaderboardSetup): Promise<void> {
  const user = localDb.getUser();
  if (!user) throw new Error('Sign in again to update leaderboard settings.');
  const ctx = await requireSession();
  const updatedAt = new Date().toISOString();
  const updated = {
    ...user,
    leaderboardCohort: setup.gymId ? ('gym' as const) : undefined,
    leaderboardGymId: setup.gymId ?? undefined,
    leaderboardGymName: setup.gymId ? setup.gymName : '',
    leaderboardGymCity: setup.gymId ? setup.gymCity : '',
    leaderboardOptIn: setup.optIn,
    updatedAt,
  };
  await saveProfile(ctx, updated, updatedAt);
  localDb.setUser(updated);
  settingsCache.set(ctx.userId, {
    setup: { ...setup },
    hasCohort: true,
  });
  clearLeaderboardCache(ctx.userId);
}
