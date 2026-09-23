import { localDb } from '../db/localDb';
import { SyncPushResponse, SyncPullResponse } from '../types';

class SyncEngine {
  private isSyncing = 0;
  private isAirplaneMode = false;
  private debounceTimer: any = null;
  private listeners: Set<(status: { isSyncing: boolean; isOffline: boolean; pendingCount: number; lastSyncAt: string | null }) => void> = new Set();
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

  public subscribe(fn: (status: { isSyncing: boolean; isOffline: boolean; pendingCount: number; lastSyncAt: string | null }) => void): () => void {
    this.listeners.add(fn);
    try {
      fn(this.getStatus());
    } catch (e) {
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

  public async triggerSync(reason: string = 'manual'): Promise<{ success: boolean; syncedCount: number; message?: string }> {
    const isOffline = this.isAirplaneMode || (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine);
    if (isOffline) {
      this.notify();
      return { success: false, syncedCount: 0, message: 'Device is offline or in Airplane Mode.' };
    }

    if (!localDb || typeof localDb.getOutbox !== 'function') {
      return { success: false, syncedCount: 0, message: 'Database not initialized.' };
    }

    const outbox = localDb.getOutbox();
    const cursor = localDb.getServerCursor();

    if (this.isSyncing > 0) {
      return { success: false, syncedCount: 0, message: 'Sync already in progress.' };
    }

    this.isSyncing++;
    this.notify();

    try {
      let ackedIds: string[] = [];

      // 1. PUSH OUTBOX
      if (outbox.length > 0) {
        const batch = outbox.slice(0, 200);
        const res = await fetch('/v1/sync/push', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Version': '1.0.0',
          },
          body: JSON.stringify({ mutations: batch }),
        });

        if (res.ok) {
          const pushData: SyncPushResponse = await res.json();
          ackedIds = pushData.results.map((r) => r.mutationId);
          localDb.removeAckedMutations(ackedIds);
        }
      }

      // 2. PULL SERVER MUTATIONS
      const pullRes = await fetch(`/v1/sync/pull?cursor=${cursor}&limit=500`, {
        headers: {
          'X-Client-Version': '1.0.0',
        },
      });

      if (pullRes.ok) {
        const pullData: SyncPullResponse = await pullRes.json();
        const now = new Date().toISOString();
        localDb.setSyncResult(now, pullData.nextCursor);
      }

      this.isSyncing--;
      this.notify();
      return { success: true, syncedCount: ackedIds.length };
    } catch (e: any) {
      this.isSyncing--;
      this.notify();
      return { success: false, syncedCount: 0, message: e?.message || 'Sync network request failed.' };
    }
  }
}

export const syncEngine = new SyncEngine();
