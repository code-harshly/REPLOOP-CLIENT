import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null = null;

/** Strip surrounding quotes/whitespace dotenv may preserve inside quoted values. */
export function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  let v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

export function supabaseUrl(): string {
  return cleanEnvValue(process.env.EXPO_PUBLIC_SUPABASE_URL);
}

export function supabaseAnonKey(): string {
  return cleanEnvValue(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
}

export function isSupabaseConfigured(): boolean {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  return !!url && !!key && !url.includes('xyzproject') && /^https?:\/\/.+\..+/.test(url);
}

/** Fail fast with a clear message instead of a cryptic native fetch error. */
export function assertSupabaseUrlValid(): string {
  const url = supabaseUrl();
  if (!url || url.includes('xyzproject')) {
    throw new Error(
      'Online auth is not configured yet. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env, then restart expo.'
    );
  }
  if (/\s/.test(url)) {
    throw new Error(
      `Supabase URL contains a space or line break ("${url}"). Remove trailing spaces inside the quotes in .env and restart expo.`
    );
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) {
    throw new Error(
      `Supabase URL looks wrong ("${url}"). It should be exactly your Project URL, e.g. https://abcdefgh.supabase.co (no trailing path). Fix .env and restart expo.`
    );
  }
  return url.replace(/\/$/, '');
}

export function getSupabase(): SupabaseClient | null {
  if (cached) return cached;
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) return null;
  cached = createClient(url.replace(/\/$/, ''), key, {
    auth: {
      persistSession: false, // we persist via SecureStore in authService
      autoRefreshToken: false,
      flowType: 'pkce',
    },
  });
  return cached;
}
