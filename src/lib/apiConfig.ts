import { Platform } from 'react-native';

let cachedToken: string | null = null;

export function setAccessToken(token: string | null) {
  cachedToken = token;
}

export function getAccessToken(): string | null {
  return cachedToken;
}

export function apiBase(): string {
  const base = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
  return base; // '' means same-origin (web dev): fetch('/v1/...')
}

export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${apiBase()}${p}`;
}

/**
 * Relative '/v1/...' URLs only work on web (same-origin).
 * On native (Expo Go / builds) a configured EXPO_PUBLIC_API_URL is required —
 * otherwise any fetch would throw "invalid path specified in request URL".
 */
export function isSyncConfigured(): boolean {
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
