import type { SyncMutation } from '../types';
import { ensureSupabaseSession } from '../features/auth/authService';
import { apiUrl, authHeaders, isApiConfigured } from '../lib/apiConfig';

export interface BackendPushResult {
  mutationId: string;
  status: 'applied' | 'already_processed';
  serverSeq?: number;
}

export interface BackendPullRow {
  entity: string;
  data: any;
  serverSeq: number;
  deletedAt?: string | null;
}

export interface BackendPullResult {
  rows: BackendPullRow[];
  nextCursor: number;
  hasMore: boolean;
}

/** Clamp client timestamps more than 5 min in the future (clock-skew guard). */
function clampTimestamp(iso: string | undefined, fallback: string): string {  const now = Date.now();
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!iso || isNaN(t)) return fallback;
  if (t > now + 5 * 60 * 1000) return new Date(now).toISOString();
  return iso;
}

/**
 * Push outbox mutations into public.sync_records (one row per entity version).
 * Idempotent per user via public.processed_mutations.
 */
interface SyncRecordRow {
  user_id: string;
  entity: string;
  entity_id: string;
  data: any;
  updated_at: string;
  deleted_at: string | null;
}

/** Collapse rows sharing one (user_id, entity, entity_id) key, keeping the last. */
function dedupeByConflictKey(records: SyncRecordRow[]): SyncRecordRow[] {
  const byKey = new Map<string, SyncRecordRow>();
  for (const r of records) {
    byKey.set(`${r.user_id}:${r.entity}:${r.entity_id}`, r);
  }
  return [...byKey.values()];
}

export async function pushMutations(mutations: SyncMutation[]): Promise<BackendPushResult[]> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const db: any = ctx.client;
  const uid: string = ctx.userId;
  const now = new Date().toISOString();

  const ids = mutations.map((m) => m.mutationId);
  let already = new Set<string>();
  if (ids.length > 0) {
    const { data, error } = await db
      .from('processed_mutations')
      .select('mutation_id')
      .eq('user_id', uid)
      .in('mutation_id', ids);
    if (error) throw new Error(error.message);
    already = new Set((data || []).map((r: any) => r.mutation_id));
  }

  const results: BackendPushResult[] = mutations
    .filter((m) => already.has(m.mutationId))
    .map((m) => ({ mutationId: m.mutationId, status: 'already_processed' as const }));

  const pending = mutations.filter((m) => !already.has(m.mutationId));
  if (pending.length === 0) return results;

  const records = pending.map((m) => {
    const payload = m.op === 'delete'
      ? { ...(typeof m.payload === 'object' ? m.payload : {}), id: m.entityId }
      : m.payload;
    const updatedAt = clampTimestamp(payload?.updatedAt, m.createdAt || now);
    const deletedAt = m.op === 'delete' ? payload?.deletedAt || now : null;
    return {
      user_id: uid,
      entity: m.entity,
      entity_id: m.entityId,
      data: payload,
      updated_at: updatedAt,
      deleted_at: deletedAt,
    };
  });

  const { data: upserted, error: upsertError } = await db
    .from('sync_records')
    // Dedupe by conflict target: one outbox batch routinely holds several
    // mutations for the same entity (e.g. session created, then finished).
    // Postgres throws "ON CONFLICT DO UPDATE command cannot affect row a
    // second time" if the same row appears twice. Batch is oldest-first,
    // so the last occurrence carries the newest state.
    .upsert(dedupeByConflictKey(records), { onConflict: 'user_id,entity,entity_id' })
    .select('entity,entity_id,server_seq');
  if (upsertError) throw new Error(upsertError.message);

  const seqByKey = new Map<string, number>();
  (upserted || []).forEach((r: any) => seqByKey.set(`${r.entity}:${r.entity_id}`, r.server_seq));

  const { error: ledgerError } = await db
    .from('processed_mutations')
    .upsert(
      pending.map((m) => ({ user_id: uid, mutation_id: m.mutationId })),
      { onConflict: 'user_id,mutation_id', ignoreDuplicates: true }
    );
  if (ledgerError) throw new Error(ledgerError.message);

  pending.forEach((m) => {
    results.push({
      mutationId: m.mutationId,
      status: 'applied',
      serverSeq: seqByKey.get(`${m.entity}:${m.entityId}`),
    });
  });
  return results;
}

/** Pull rows with server_seq > cursor for this user, oldest first. */export async function pullChanges(cursor: number, limit = 500): Promise<BackendPullResult> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const db: any = ctx.client;

  const { data, error } = await db
    .from('sync_records')
    .select('entity,entity_id,data,server_seq,updated_at,deleted_at')
    .eq('user_id', ctx.userId)
    .gt('server_seq', cursor)
    .order('server_seq', { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  const rows: BackendPullRow[] = (data || []).map((r: any) => ({
    entity: r.entity,
    data: r.data || { id: r.entity_id },
    serverSeq: r.server_seq,
    deletedAt: r.deleted_at || null,
  }));
  const nextCursor = rows.length > 0 ? rows[rows.length - 1].serverSeq : cursor;
  return { rows, nextCursor, hasMore: rows.length === limit };
}

/**
 * Erase this account's cloud data (GDPR Art.17 / App Store 5.1.1(v) / Play
 * User Data Policy).
 *
 * RLS scopes every statement to the caller's own auth.uid(), so this can only
 * ever delete the requesting athlete's rows. Order matters only in that the
 * mutation ledger is cleared last.
 *
 * Note: this removes all *app* data. Removing the Supabase auth identity itself
 * needs the service-role key and therefore a trusted server call — see
 * docs/compliance.md. The schema cascades auth.users deletion into all three
 * tables, so once the identity is gone nothing remains.
 */
export async function deleteCloudAccount(): Promise<{ ok: boolean; message: string }> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) return { ok: false, message: 'Not signed in. Please sign in again before deleting your account.' };
  if (!isApiConfigured()) {
    return { ok: false, message: 'Secure account deletion is not configured. Contact support before removing this account.' };
  }
  try {
    const response = await fetch(apiUrl('/v1/account'), {
      method: 'DELETE',
      headers: authHeaders({ Authorization: `Bearer ${ctx.accessToken}` }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        message: body?.error?.message || 'Could not delete the cloud account. Please retry.',
      };
    }
    return { ok: true, message: 'Account and cloud data deleted.' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `Could not reach secure account deletion service: ${message}` };
  }
}

/**
 * Diagnose the cloud path on-device: session, tables, RLS, and how many
 * cloud rows exist for this user. Used by Settings → Test cloud.
 */
export async function testCloudConnection(): Promise<{ ok: boolean; message: string }> {
  const { isSupabaseConfigured } = await import('../lib/supabase');
  if (!isSupabaseConfigured()) {
    return { ok: false, message: 'Supabase keys are not configured in .env.' };
  }
  const ctx = await ensureSupabaseSession();
  if (!ctx) {
    return { ok: false, message: 'No live session. Please sign in again, then retry.' };
  }
  const db: any = ctx.client;
  try {
    const { count, error } = await db
      .from('sync_records')
      .select('server_seq', { count: 'exact', head: true })
      .eq('user_id', ctx.userId);
    if (error) throw error;
    return { ok: true, message: `Cloud OK — ${count ?? 0} synced records for this account.` };
  } catch (e: any) {
    const msg = String(e?.message || e);
    console.log('[sync] cloud test failed:', msg);
    if (/relation .* does not exist|Could not find the table|schema cache/i.test(msg)) {
      return { ok: false, message: 'Cloud tables are missing. Run supabase/schema.sql in the Supabase SQL Editor, then retry.' };
    }
    if (/row-level security|permission denied|not authorized|JWT/i.test(msg)) {
      return { ok: false, message: 'Cloud blocked the request (RLS/policy). Check the storage policies in supabase/schema.sql were applied.' };
    }
    if (/Failed to fetch|Network request failed|invalid path/i.test(msg)) {
      return { ok: false, message: 'Network error reaching Supabase. Check internet connection and EXPO_PUBLIC_SUPABASE_URL.' };
    }
    return { ok: false, message: `Cloud error: ${msg}` };
  }
}
