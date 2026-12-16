import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';
import { Platform } from 'react-native';
import type * as AppleAuthenticationTypes from 'expo-apple-authentication';
import type * as WebBrowserTypes from 'expo-web-browser';
import { getSupabase, isSupabaseConfigured, assertSupabaseUrlValid, supabaseUrl } from '../../lib/supabase';
import { setAccessToken } from '../../lib/apiConfig';
import { safeStorage } from '../../storage/storageAdapter';
import { validateDob } from '../../lib/calc';
import { captureAnalyticsEvent, identifyAnalyticsUser, resetAnalyticsIdentity } from '../../lib/analytics';
import type { User } from '../../types';

// Social providers are lazy-required inside the functions that need them so
// that importing this service (e.g. from sync/chat code and their Jest
// suites) never pulls native browser/linking modules at load time.
function requireAppleAuth(): typeof AppleAuthenticationTypes {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-apple-authentication') as typeof AppleAuthenticationTypes;
}

function requireWebBrowser(): typeof WebBrowserTypes {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-web-browser') as typeof WebBrowserTypes;
}

// Completes the browser OAuth session when the app is reopened via the
// deep-link redirect (required for Google sign-in on native). Guarded and
// lazy so runtimes without the native module (Jest, web) are unaffected.
try {
  requireWebBrowser().maybeCompleteAuthSession();
} catch { /* ignore — unavailable in this runtime */ }

const SESSION_KEY = 'reploop_auth_session_v1';

export interface AuthSession {
  supabaseUserId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  /** Display name supplied by the social provider, if any (Google/Apple). */
  displayName?: string;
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
  let authenticatedUserId: string;
  if (stored.expiresAt - Date.now() < 60_000) {
    try {
      const { data, error } = await client.auth.refreshSession({ refresh_token: stored.refreshToken });
      if (error || !data.session) return null;
      authenticatedUserId = data.session.user.id;
      const refreshed: AuthSession = {
        supabaseUserId: authenticatedUserId,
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
      const { data, error } = await client.auth.setSession({
        access_token: stored.accessToken,
        refresh_token: stored.refreshToken,
      });
      if (error || !data.session) return null;
      authenticatedUserId = data.session.user.id;
    } catch {
      return null;
    }
  }
  setAccessToken(accessToken);
  return { client, userId: authenticatedUserId, accessToken };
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
        avatar_url: user.avatarUrl ?? null,
        dob: user.dob,
        sex: user.sex,
        height_cm: user.heightCm,
        weight_kg: user.weightKg,
        leaderboard_cohort: user.leaderboardCohort ?? null,
        leaderboard_gym_id: user.leaderboardGymId ?? null,
        leaderboard_opt_in: user.leaderboardOptIn ?? false,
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
    if (data.user) captureAnalyticsEvent('signup_completed', { provider: 'email' });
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
  identifyAnalyticsUser(session.supabaseUserId, session.email);
  captureAnalyticsEvent('signup_completed', { provider: 'email' });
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
  identifyAnalyticsUser(session.supabaseUserId, session.email);
  return session;
}

export async function signOut(): Promise<void> {
  try {
    const client = getSupabase();
    await client?.auth.signOut();
  } catch { /* ignore */ }
  await persistSession(null);
  resetAnalyticsIdentity();
}

/**
 * Whether native Sign in with Apple can be offered on this device.
 * Apple only permits (and only implements) it on iOS — Android always false.
 */
export async function isAppleAuthAvailable(): Promise<boolean> {
  try {
    if (Platform.OS !== 'ios') return false;
    return await requireAppleAuth().isAvailableAsync();
  } catch {
    return false;
  }
}

/** Deep-link the OAuth provider redirects back to after authentication. */
export function getSocialRedirectUrl(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Linking = require('expo-linking') as typeof import('expo-linking');
    return Linking.createURL('auth/callback');
  } catch {
    // Last resort: derive the scheme from the app config so CLIENTS
    // (reploop) and COACH (reploop-coach) each get their own redirect.
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Constants = require('expo-constants').default;
      const scheme = Constants?.expoConfig?.scheme || 'reploop';
      return `${scheme}://auth/callback`;
    } catch {
      return 'reploop://auth/callback';
    }
  }
}

function toPersistedSession(data: {
  user: { id: string; email?: string | null };
  session: { access_token: string; refresh_token: string; expires_at?: number | null };
}, fallbackEmail: string, displayName?: string): AuthSession {
  return {
    supabaseUserId: data.user.id,
    email: (data.user.email || fallbackEmail).trim().toLowerCase(),
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: (data.session.expires_at || 0) * 1000,
    ...(displayName ? { displayName } : null),
  };
}

/** Pick a human display name out of Supabase user metadata, if present. */
function metadataDisplayName(user: { user_metadata?: any }): string | undefined {
  const md = user?.user_metadata;
  const candidate = md?.full_name || md?.name;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : undefined;
}

/**
 * Native Sign in with Apple (iPhones only). Uses the system Apple sheet,
 * then exchanges the identity token with Supabase — no password, and works
 * for both first-time signup and returning login (Supabase upserts the user).
 * Dismissing the Apple sheet throws an AuthError whose message notes the
 * cancellation (callers stay silent for those).
 */
export async function signInWithApple(): Promise<AuthSession> {
  if (!(await isOnline())) throw new AuthError('OFFLINE', 'Internet connection is required to sign in. You can continue offline only if you stayed signed in.');
  if (Platform.OS !== 'ios') throw new AuthError('UNKNOWN', 'Apple sign-in is only available on iPhones.');
  const client = requireSupabase();
  let AppleAuthentication: typeof AppleAuthenticationTypes;
  try {
    AppleAuthentication = requireAppleAuth();
  } catch {
    throw new AuthError('UNKNOWN', 'Apple sign-in is not available in this build.');
  }
  let credential: AppleAuthenticationTypes.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      ],
    });
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') throw new AuthError('UNKNOWN', 'Apple sign-in was cancelled.');
    throw toAuthError(e);
  }
  if (!credential.identityToken) {
    throw new AuthError('UNKNOWN', 'Apple sign-in failed. Please try again.');
  }
  try {
    const { data, error } = await client.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
    });
    if (error || !data.session || !data.user) {
      throw new AuthError('UNKNOWN', error?.message || 'Apple sign-in failed. Please try again.');
    }
    // Apple only shares email/name on the very first grant — fall back to the
    // credential fields, then to whatever Supabase returned.
    const fallbackEmail =
      data.user.email || credential.email || 'apple-user@reploop.app';
    // First-grant person name comes from the credential itself (it is not in
    // the identity token Supabase sees), so capture it here for the profile.
    const appleName = [credential.fullName?.givenName, credential.fullName?.familyName]
      .filter((p): p is string => !!p && !!p.trim())
      .map((p) => p.trim())
      .join(' ');
    const session = toPersistedSession(
      { user: data.user, session: data.session },
      fallbackEmail,
      appleName || metadataDisplayName(data.user)
    );
    await persistSession(session);
    identifyAnalyticsUser(session.supabaseUserId, session.email);
    return session;
  } catch (e: any) {
    if (e instanceof AuthError) throw e;
    throw toAuthError(e);
  }
}

/** Pull the PKCE `code` out of the OAuth deep-link callback URL. */
function extractOAuthCode(callbackUrl: string): string | null {
  try {
    const qIndex = callbackUrl.indexOf('?');
    const hIndex = callbackUrl.indexOf('#');
    if (qIndex >= 0) {
      const queryEnd = hIndex >= 0 && hIndex > qIndex ? hIndex : callbackUrl.length;
      const params = new URLSearchParams(callbackUrl.slice(qIndex + 1, queryEnd));
      const providerError = params.get('error_description') || params.get('error');
      if (providerError) throw new AuthError('UNKNOWN', decodeURIComponent(providerError));
      const code = params.get('code');
      if (code) return code;
    }
    if (hIndex >= 0) {
      const params = new URLSearchParams(callbackUrl.slice(hIndex + 1));
      const providerError = params.get('error_description') || params.get('error');
      if (providerError) throw new AuthError('UNKNOWN', decodeURIComponent(providerError));
    }
    return null;
  } catch (e: any) {
    if (e instanceof AuthError) throw e;
    return null;
  }
}

/**
 * Google sign-in / sign-up (Android + iPhone) via the system browser.
 * Opens the Google consent screen, returns through the app's deep link, and
 * exchanges the PKCE code with Supabase. First-time users get a Supabase
 * account automatically, so the same button serves login and signup.
 * Dismissing the browser throws an AuthError whose message notes the
 * cancellation (callers stay silent for those).
 */
export async function signInWithGoogle(): Promise<AuthSession> {
  if (!(await isOnline())) throw new AuthError('OFFLINE', 'Internet connection is required to sign in. You can continue offline only if you stayed signed in.');
  const client = requireSupabase();
  let WebBrowser: typeof WebBrowserTypes;
  try {
    WebBrowser = requireWebBrowser();
  } catch {
    throw new AuthError('UNKNOWN', 'Google sign-in is not available in this build.');
  }
  const redirectTo = getSocialRedirectUrl();
  let authUrl: string;
  try {
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data?.url) {
      throw new AuthError('UNKNOWN', error?.message || 'Could not start Google sign-in. Please try again.');
    }
    authUrl = data.url;
  } catch (e: any) {
    if (e instanceof AuthError) throw e;
    throw toAuthError(e);
  }
  let result: WebBrowserTypes.WebBrowserAuthSessionResult;
  try {
    result = await WebBrowser.openAuthSessionAsync(authUrl, redirectTo);
  } catch (e: any) {
    throw toAuthError(e);
  }
  if (result.type !== 'success' || !result.url) {
    throw new AuthError('UNKNOWN', 'Google sign-in was cancelled.');
  }
  const code = extractOAuthCode(result.url);
  if (!code) {
    throw new AuthError(
      'UNKNOWN',
      'Google sign-in completed but returned no code. Add this redirect URL in Supabase Auth → URL Configuration → Redirect URLs, then try again.'
    );
  }
  try {
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session || !data.user) {
      throw new AuthError('UNKNOWN', error?.message || 'Google sign-in failed. Please try again.');
    }
    const session = toPersistedSession(
      { user: data.user, session: data.session },
      data.user.email || 'google-user@reploop.app',
      metadataDisplayName(data.user)
    );
    await persistSession(session);
    identifyAnalyticsUser(session.supabaseUserId, session.email);
    return session;
  } catch (e: any) {
    if (e instanceof AuthError) throw e;
    throw toAuthError(e);
  }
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
