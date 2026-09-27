import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';
import { getSupabase, isSupabaseConfigured, assertSupabaseUrlValid, supabaseUrl } from '../../lib/supabase';
import { setAccessToken } from '../../lib/apiConfig';
import { safeStorage } from '../../storage/storageAdapter';
import { validateDob } from '../../lib/calc';
import type { User } from '../../types';

const SESSION_KEY = 'reploop_auth_session_v1';

export interface AuthSession {
  supabaseUserId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
}

export type AuthErrorCode =
  | 'OFFLINE'
  | 'NOT_CONFIGURED'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_IN_USE'
  | 'UNDER_AGE'
  | 'UNKNOWN';

export class AuthError extends Error {
  code: AuthErrorCode;
  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

async function isOnline(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    if (state.isConnected === false) return false;
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine) return false;
    return true;
  } catch {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') return navigator.onLine;
    return true;
  }
}

async function persistSession(session: AuthSession | null) {
  setAccessToken(session?.accessToken ?? null);
  // Apply tokens to the shared Supabase client so RLS-authenticated
  // table calls (sync, profiles) carry the user's JWT. Local-only, no network.
  try {
    const client = getSupabase();
    if (client) {
      if (session) {
        await client.auth.setSession({
          access_token: session.accessToken,
          refresh_token: session.refreshToken,
        });
      } else {
        await client.auth.signOut({ scope: 'local' } as any).catch(() => {});
      }
    }
  } catch { /* ignore — auth storage still persisted below */ }
  const raw = session ? JSON.stringify(session) : null;
  try {
    if (raw) await SecureStore.setItemAsync(SESSION_KEY, raw);
    else await SecureStore.deleteItemAsync(SESSION_KEY);
  } catch {
    // Fallback for web / no native module
    try {
      if (raw) await safeStorage.setItem(SESSION_KEY, raw);
      else await safeStorage.removeItem(SESSION_KEY);
    } catch { /* ignore */ }
  }
}

export async function getStoredSession(): Promise<AuthSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    if (raw) {
      const s = JSON.parse(raw) as AuthSession;
      setAccessToken(s.accessToken ?? null);
      return s;
    }
  } catch { /* fall through */ }
  try {
    const raw = await safeStorage.getItem(SESSION_KEY);
    if (raw) {
      const s = JSON.parse(raw) as AuthSession;
      setAccessToken(s.accessToken ?? null);
      return s;
    }
  } catch { /* ignore */ }
  return null;
}

function requireSupabase() {
  // Validate the URL first so a typo/trailing space shows a clear message
  // instead of a cryptic native "invalid path specified in request URL".
  try {
    assertSupabaseUrlValid();
  } catch (e: any) {
    throw new AuthError('NOT_CONFIGURED', e?.message || 'Supabase URL is invalid.');
  }
  const client = getSupabase();
  if (!client || !isSupabaseConfigured()) {
    throw new AuthError('NOT_CONFIGURED', 'Online auth is not configured yet. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then rebuild.');
  }
  return client;
}

/** Translate low-level native fetch failures into actionable messages. */
function toAuthError(e: any): AuthError {
  const msg = e?.message || 'Authentication failed. Please try again.';
  if (/invalid path specified in request url/i.test(msg)) {
    console.log('[auth] request failed; supabase host value:', JSON.stringify(supabaseUrl()));
    return new AuthError(
      'UNKNOWN',
      'Could not reach the auth server (invalid request URL). Check EXPO_PUBLIC_SUPABASE_URL in .env is exactly https://YOUR-PROJECT.supabase.co with no spaces or extra path, then restart expo completely.'
    );
  }
  return new AuthError('UNKNOWN', msg);
}

export interface SupabaseSessionContext {
  client: ReturnType<typeof getSupabase> & {};
  userId: string;
  accessToken: string;
}

/**
 * Ensure the shared Supabase client carries a live session for cloud sync.
 * Refreshes the access token when it expires within 60s. Returns null when
 * there is no session or refresh fails (caller should ask for re-login).
 */
export async function ensureSupabaseSession(): Promise<SupabaseSessionContext | null> {
  if (!isSupabaseConfigured()) return null;
  const stored = await getStoredSession();
  if (!stored) return null;
  const client = getSupabase();
  if (!client) return null;

  let accessToken = stored.accessToken;
  if (stored.expiresAt - Date.now() < 60_000) {
    try {
      const { data, error } = await client.auth.refreshSession({ refresh_token: stored.refreshToken });
      if (error || !data.session) return null;
      const refreshed: AuthSession = {
        supabaseUserId: data.session.user.id,
        email: data.session.user.email || stored.email,
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: (data.session.expires_at || 0) * 1000,
      };
      await persistSession(refreshed);
      accessToken = refreshed.accessToken;
    } catch {
      return null;
    }
  } else {
    // Make sure the client holds the stored tokens (fresh app launch).
    try {
      await client.auth.setSession({ access_token: stored.accessToken, refresh_token: stored.refreshToken });
    } catch { /* ignore */ }
  }
  setAccessToken(accessToken);
  return { client, userId: stored.supabaseUserId, accessToken };
}

/** Best-effort mirror of the local profile into public.profiles (RLS: own row). */
export async function syncProfileToCloud(user: User): Promise<void> {
  try {
    const ctx = await ensureSupabaseSession();
    if (!ctx || ctx.userId !== user.id) return;
    const { error } = await (ctx.client as any).from('profiles').upsert(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        dob: user.dob,
        sex: user.sex,
        height_cm: user.heightCm,
        weight_kg: user.weightKg,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) console.log('[auth] profile sync skipped:', error.message);
  } catch (e: any) {
    console.log('[auth] profile sync skipped:', e?.message || e);
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  name: string,
  dob: string
): Promise<AuthSession> {
  if (!(await isOnline())) throw new AuthError('OFFLINE', 'Internet connection is required to create an account. Please go online and try again.');
  // Enforced here as well as in the sign-up form: the age gate is a compliance
  // control, so it must not depend on a single caller validating correctly.
  const dobCheck = validateDob(dob);
  if (!dobCheck.ok) throw new AuthError('UNDER_AGE', dobCheck.error);
  const client = requireSupabase();
  let data;
  try {
    const res = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      // DOB travels in user metadata too, so a server-side check or an
      // audit has it without reading the app's local store.
      options: { data: { name: name.trim(), dob: dob.trim() } },
    });
    if (res.error) {
      if (/already|registered|exists/i.test(res.error.message)) throw new AuthError('EMAIL_IN_USE', 'An account with this email already exists. Try signing in.');
      throw new AuthError('UNKNOWN', res.error.message);
    }
    data = res.data;
  } catch (e: any) {
    if (e instanceof AuthError) throw e;
    throw toAuthError(e);
  }
  if (!data.session) {
    // Email confirmation required — user must confirm then sign in.
    throw new AuthError('UNKNOWN', 'Account created. Please confirm your email, then sign in.');
  }
  const session: AuthSession = {
    supabaseUserId: data.session.user.id,
    email: data.session.user.email || email.trim().toLowerCase(),
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: (data.session.expires_at || 0) * 1000,
  };
  await persistSession(session);
  return session;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthSession> {
  if (!(await isOnline())) throw new AuthError('OFFLINE', 'Internet connection is required to sign in. You can continue offline only if you stayed signed in.');
  const client = requireSupabase();
  let data;
  try {
    const res = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (res.error || !res.data.session) {
      throw new AuthError('INVALID_CREDENTIALS', 'Incorrect email or password.');
    }
    data = res.data;
  } catch (e: any) {
    if (e instanceof AuthError) throw e;
    throw toAuthError(e);
  }
  const session: AuthSession = {
    supabaseUserId: data.session.user.id,
    email: data.session.user.email || email.trim().toLowerCase(),
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: (data.session.expires_at || 0) * 1000,
  };
  await persistSession(session);
  return session;
}

export async function signOut(): Promise<void> {
  try {
    const client = getSupabase();
    await client?.auth.signOut();
  } catch { /* ignore */ }
  await persistSession(null);
}

/** Build the local User profile from a session + signup form extras. */
export function toLocalUser(session: AuthSession, extras: Partial<User> & { name: string }): User {
  const now = new Date().toISOString();
  return {
    id: session.supabaseUserId,
    email: session.email,
    name: extras.name,
    dob: extras.dob || '2000-01-01',
    sex: extras.sex || 'male',
    heightCm: extras.heightCm || 178,
    weightKg: extras.weightKg || 80,
    unitPrefs: extras.unitPrefs || { weight: 'kg', height: 'cm', water: 'ml' },
    profileCompleted: extras.profileCompleted || false,
    dobSet: extras.dobSet || false,
    sexSet: extras.sexSet || false,
    createdAt: extras.createdAt || now,
    updatedAt: now,
  };
}

