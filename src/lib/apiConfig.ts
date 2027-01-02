import { Platform } from 'react-native';

/**
 * Config for the REPLOOP API server (the AI Coach proxy — see server.ts).
 * Cloud sync does NOT use this; it talks to Supabase directly
 * (src/sync/supabaseBackend.ts).
 */

let cachedToken: string | null = null;

export function setAccessToken(token: string | null) {
  cachedToken = token;
}

export function getAccessToken(): string | null {
  return cachedToken;
}

/** Trailing slashes stripped so callers can always join with a leading '/'. */
export function apiBase(): string {
  const base = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/$/, '');
  if (Platform.OS !== 'web' && base && !/^https:\/\//i.test(base)) {
    return '';
  }
  return base;
}

export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${apiBase()}${p}`;
}

/**
 * Whether the Coach endpoint is reachable.
 *
 * A relative '/v1/...' URL only resolves same-origin, which is never true in a
 * native build — there, an absolute EXPO_PUBLIC_API_URL is required or fetch
 * throws "invalid path specified in request URL". Web falls back to same-origin
 * so `npm run api` + `expo start --web` works with no env var.
 */
export function isApiConfigured(): boolean {
  if (apiBase()) return true;
  return Platform.OS === 'web';
}

export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client-Version': '1.0.0',
    ...extra,
  };
  if (cachedToken) headers['Authorization'] = `Bearer ${cachedToken}`;
  return headers;
}
