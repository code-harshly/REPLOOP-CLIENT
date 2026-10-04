import NetInfo from '@react-native-community/netinfo';

/**
 * Local-first connectivity check. Creating and saving (templates, meals,
 * targets) always works offline — only assigning to a client requires
 * internet, and callers gate on this first. When the status cannot be
 * determined (e.g. missing native module), assume online and let the sync
 * itself fail naturally with its own error handling.
 */
export async function isOnline(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    if (state.isConnected === false) return false;
  } catch {
    // Native module missing (e.g. Expo Go) — fall through to navigator.
  }
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine) {
    return false;
  }
  return true;
}
