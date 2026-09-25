import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { localDb } from '../db/localDb';
import { apiUrl, authHeaders, isSyncConfigured } from '../lib/apiConfig';
import { isSupabaseConfigured } from '../lib/supabase';
import { pushMutations, pullChanges } from './supabaseBackend';
import type { SyncPushResponse, SyncPullResponse } from '../types';

export interface SyncStatus {
  isSyncing: boolean;
  isOffline: boolean;
  pendingCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
}

class SyncEngine {
  private isSyncing = 0;
  private isAirplaneMode = false;
  private debounceTimer: any = null;
  private retryTimer: any = null;
  private retryCount = 0;
  private lastError: string | null = null;
  private netUnsub: (() => void) | null = null;
  private listeners: Set<(status: SyncStatus) => void> = new Set();
  private hasInitialized = false;

  constructor() {
    this.init();
  }

  private init() {
    if (this.hasInitialized) return;
    this.hasInitialized = true;

    try {
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('online', () => this.triggerSync('connectivity_regained'));
        window.addEventListener('offline', () => this.notify());
      }
    } catch {
      // ignore on native
    }

    // Native connectivity changes (iOS/Android)
    try {
      this.netUnsub = NetInfo.addEventListener((state) => {
        if (state.isConnected) {
          this.triggerSync('netinfo_reconnected');
        } else {
          this.notify();
        }
      });
    } catch {
      // NetInfo native module may be missing in Expo Go — web fallback above covers it
    }

    // Foreground sync (mobile)
    try {
      const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
        if (s === 'active') this.triggerSync('app_foreground');
      });
      void sub;
    } catch {
      // ignore
    }

    try {
      if (localDb && typeof localDb.subscribe === 'function') {
        localDb.subscribe(() => {
          this.notify();
          this.debounceSync();
        });
      }
    } catch {
      // ignore on early load
    }
  }

  public subscribe(fn: (status: SyncStatus) => void): () => void {
    this.listeners.add(fn);
    try {
      fn(this.getStatus());
    } catch {
      // defensive
    }
    return () => this.listeners.delete(fn);
  }

  public getStatus() {
    let isOffline = this.isAirplaneMode;
    try {
      if (!isOffline && typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
        isOffline = !navigator.onLine;
      }
    } catch {
      // ignore
    }

    let pendingCount = 0;
    let lastSyncAt: string | null = null;
    try {
      if (localDb && typeof localDb.getOutbox === 'function') {
        pendingCount = localDb.getOutbox().length;
      }
      if (localDb && typeof localDb.getLastSyncAt === 'function') {
        lastSyncAt = localDb.getLastSyncAt();
      }
    } catch {
      // ignore
    }

    return {
      isSyncing: this.isSyncing > 0,
      isOffline,
      pendingCount,
      lastSyncAt,
      lastError: this.lastError,
    };
  }

  private notify() {
    const status = this.getStatus();
    this.listeners.forEach((l) => l(status));
  }

  public setAirplaneMode(enabled: boolean) {
    this.isAirplaneMode = enabled;
    this.notify();
    if (!enabled) {
      this.triggerSync('airplane_mode_off');
    }
  }

  public getAirplaneMode(): boolean {
    return this.isAirplaneMode;
  }

  private debounceSync() {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.triggerSync('debounced_local_write');
    }, 2000);
  }

  private scheduleRetry(reason: string) {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    // Exponential backoff with jitter: 5s, 15s, 30s, 60s, cap 5min
    const base = [5000, 15000, 30000, 60000, 120000, 300000][Math.min(this.retryCount, 5)];
    const jitter = Math.floor(Math.random() * 2000);
    this.retryTimer = setTimeout(() => {
      this.triggerSync(`retry:${reason}`);
    }, base + jitter);
  }

  /**
   * supabase-js requests have no built-in timeout — a stalled connection
   * would otherwise wedge isSyncing forever ("already in progress" on every
   * later attempt, pending count frozen, no error shown).
   */
  private async withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
    let timer: any;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`TIMEOUT:${label}`)), ms);
    });
    try {
      return await Promise.race([work, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async checkOffline(): Promise<boolean> {
    if (this.isAirplaneMode) return true;
    try {
      const state = await NetInfo.fetch();
      if (state.isConnected === false) return true;
    } catch {
      // native module missing — fall back to navigator
    }
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine) return true;
    return false;
  }

  public async triggerSync(reason: string = 'manual'): Promise<{ success: boolean; syncedCount: number; message?: string }> {
    // Cloud sync needs either Supabase (works on native + web, no extra URL)
    // or the Express API base (web same-origin, or native with EXPO_PUBLIC_API_URL).
    const useCloud = isSupabaseConfigured();
    if (!useCloud && !isSyncConfigured()) {
      this.notify();
      return { success: false, syncedCount: 0, message: 'Sync server not configured on this device. Set EXPO_PUBLIC_API_URL to your API (e.g. http://<laptop-LAN-IP>:3000) and restart. Data stays saved locally.' };
    }

    if (await this.checkOffline()) {
      this.notify();
      return { success: false, syncedCount: 0, message: 'Device is offline. Changes are saved locally and will sync when you reconnect.' };
    }

    if (!localDb || typeof localDb.getOutbox !== 'function') {
      return { success: false, syncedCount: 0, message: 'Database not initialized.' };
    }

    const outbox = localDb.getOutbox();
    const cursor = localDb.getServerCursor();

    if (this.isSyncing > 0) {
      return { success: false, syncedCount: 0, message: 'Sync already in progress.' };
    }

    // Nothing to do — still pull to catch remote changes
    this.isSyncing++;
    this.notify();

    try {
      let ackedIds: string[] = [];

      // 1. PUSH OUTBOX (oldest first, max 200)
      if (outbox.length > 0) {
        const batch = [...outbox]
          .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
          .slice(0, 200);
        if (useCloud) {
          // Persistent cloud ledger (Supabase Postgres) — survives across
          // logins, devices and days.
          try {
            const backendResults = await this.withTimeout(pushMutations(batch), 30000, 'push');
            ackedIds = backendResults
              .filter((r) => r.status === 'applied' || r.status === 'already_processed')
              .map((r) => r.mutationId);
            localDb.removeAckedMutations(ackedIds);
            this.retryCount = 0;
          } catch (e: any) {
            if (e?.message === 'NO_SESSION') {
              this.lastError = 'Session expired. Please sign in again.';
              console.log('[sync] cloud push skipped: no live session');
              return { success: false, syncedCount: 0, message: 'Session expired. Please sign in again.' };
            }
            this.lastError = String(e?.message || '').startsWith('TIMEOUT')
              ? 'Sync timed out (poor connection). Will retry automatically.'
              : e?.message || 'Cloud push failed.';
            console.log('[sync] cloud push failed:', this.lastError);
            localDb.noteSyncFailure();
            this.retryCount++;
            this.scheduleRetry(reason);
          }
        } else {
          const res = await fetch(apiUrl('/v1/sync/push'), {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ mutations: batch }),
          });

          if (res.status === 401) {
            return { success: false, syncedCount: 0, message: 'Session expired. Please sign in again.' };
          }

          if (res.ok) {
            const pushData: SyncPushResponse = await res.json();
            ackedIds = pushData.results
              .filter((r) => r.status === 'applied' || r.status === 'already_processed')
              .map((r) => r.mutationId);
            localDb.removeAckedMutations(ackedIds);
            this.retryCount = 0;
          } else {
            localDb.noteSyncFailure();
            this.retryCount++;
            this.scheduleRetry(reason);
          }
        }
      }

      // 2. PULL SERVER CHANGES (paginated)
      let nextCursor = cursor;
      for (let page = 0; page < 5; page++) {
        if (useCloud) {
          try {
            const pull = await this.withTimeout(pullChanges(nextCursor, 500), 30000, 'pull');
            if (pull.rows.length > 0) {
              localDb.applyPullRows(pull.rows);
            }
            nextCursor = pull.nextCursor;
            localDb.setSyncResult(new Date().toISOString(), nextCursor);
            if (!pull.hasMore) break;
          } catch (e: any) {
            if (e?.message === 'NO_SESSION') {
              this.lastError = 'Session expired. Please sign in again.';
              console.log('[sync] cloud pull skipped: no live session');
              return { success: false, syncedCount: ackedIds.length, message: 'Session expired. Please sign in again.' };
            }
            this.lastError = String(e?.message || '').startsWith('TIMEOUT')
              ? 'Sync timed out (poor connection). Will retry automatically.'
              : e?.message || 'Cloud pull failed.';
            console.log('[sync] cloud pull failed:', this.lastError);
            break;
          }
          continue;
        }
        const pullRes = await fetch(apiUrl(`/v1/sync/pull?cursor=${nextCursor}&limit=500`), {
          headers: authHeaders(),
        });
        if (pullRes.status === 401) {
          return { success: false, syncedCount: ackedIds.length, message: 'Session expired. Please sign in again.' };
        }
        if (!pullRes.ok) break;
        const pullData: SyncPullResponse = await pullRes.json();
        if (pullData.rows && pullData.rows.length > 0) {
          localDb.applyPullRows(pullData.rows);
        }
        nextCursor = pullData.nextCursor;
        const now = new Date().toISOString();
        localDb.setSyncResult(now, nextCursor);
        if (!pullData.hasMore) break;
      }

      this.lastError = null;
      return { success: true, syncedCount: ackedIds.length };
    } catch (e: any) {
      try { localDb.noteSyncFailure(); } catch { /* ignore */ }
      this.retryCount++;
      this.lastError = e?.message || 'Sync network request failed.';
      console.log('[sync] sync failed:', this.lastError);
      this.scheduleRetry(reason);
      return { success: false, syncedCount: 0, message: e?.message || 'Sync failed. Changes are saved locally and will retry automatically.' };
    } finally {
      // Guaranteed reset — a hung or throwing request can never wedge
      // isSyncing (which froze pending counts with no visible error).
      this.isSyncing--;
      if (this.isSyncing < 0) this.isSyncing = 0;
      this.notify();
    }
  }
}

export const syncEngine = new SyncEngine();
