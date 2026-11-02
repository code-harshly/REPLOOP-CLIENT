import { ensureSupabaseSession } from '../auth/authService';
import { safeStorage } from '../../storage/storageAdapter';
import { localDb, generateId } from '../../db/localDb';
import type { CoachClientLink, CoachCard, ChatMessage, SharingScope, CoachReview, CoachStats } from '../../types';

function toLink(row: any): CoachClientLink {
  return {
    coachId: row.coach_id,
    clientId: row.client_id,
    status: row.status,
    invitedBy: row.invited_by,
    sharingScope: Array.isArray(row.sharing_scope) ? row.sharing_scope : [],
    aiDataProcessing: row.ai_data_processing_consent_at != null,
    requestMessage: row.request_message ?? null,
    requestName: row.request_name ?? null,
    requestContact: row.request_contact ?? null,
    requestGoals: row.request_goals ?? null,
    programMonths: typeof row.program_months === 'number' ? row.program_months : null,
    activatedAt: row.activated_at ?? null,
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toCoachCard(row: any): CoachCard {
  return {
    id: row.id,
    name: row.name ?? '',
    avatarUrl: row.avatar_url ?? null,
    gym: row.gym ?? '',
    specialties: Array.isArray(row.specialties) ? row.specialties : [],
    bio: row.bio ?? '',
    description: row.description ?? '',
    inviteCode: row.invite_code ?? '',
  };
}

function toMessage(row: any): ChatMessage {
  return {
    id: row.id,
    coachId: row.coach_id,
    clientId: row.client_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    readAt: row.read_at ?? null,
    kind: row.kind === 'system' ? 'system' : 'text',
    meta: row.meta ?? null,
  };
}

function matchesOptimisticMessage(optimistic: ChatMessage, saved: ChatMessage): boolean {
  if (!optimistic.id.startsWith('temp_')) return false;
  if (optimistic.senderId !== saved.senderId || optimistic.body !== saved.body || optimistic.kind !== saved.kind) {
    return false;
  }
  const optimisticAt = Date.parse(optimistic.createdAt);
  const savedAt = Date.parse(saved.createdAt);
  return Number.isFinite(optimisticAt) && Number.isFinite(savedAt) &&
    Math.abs(optimisticAt - savedAt) <= 2 * 60 * 1000;
}

/** Replace an optimistic message with its server row, or append a new message. */
export function upsertThreadMessage(messages: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const existingIndex = messages.findIndex((message) => message.id === incoming.id);
  if (existingIndex >= 0) {
    return messages.map((message, index) => index === existingIndex ? incoming : message);
  }
  const optimisticIndex = messages.findIndex((message) => matchesOptimisticMessage(message, incoming));
  if (optimisticIndex >= 0) {
    return messages.map((message, index) => index === optimisticIndex ? incoming : message);
  }
  return [...messages, incoming];
}

/** Keep in-flight optimistic sends while applying an authoritative server refresh. */
export function mergeThreadMessages(
  current: ChatMessage[],
  fetched: ChatMessage[]
): ChatMessage[] {
  let merged = fetched;
  for (const message of current) {
    if (!message.id.startsWith('temp_')) continue;
    if (merged.some((saved) => matchesOptimisticMessage(message, saved))) continue;
    merged = upsertThreadMessage(merged, message);
  }
  return merged;
}

/** All pairings I (the client) belong to. */
export async function fetchMyLinks(): Promise<CoachClientLink[]> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any)
    .from('coach_clients')
    .select('*')
    .eq('client_id', ctx.userId)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map(toLink);
}

/** Resolve a coach's public card from their invite code. */
export async function lookupCoachByCode(code: string): Promise<CoachCard | null> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const { data, error } = await (ctx.client as any)
    .from('coach_profiles')
    .select('*')
    .eq('invite_code', normalized)
    .maybeSingle();
  if (error || !data) return null;
  return toCoachCard(data);
}

/** Shared request-form rules (both Connect entry points): WhatsApp + goals required. */
export function validatePairingFields(contact: string, goals: string): string | null {
  if ((contact || '').replace(/\D/g, '').length < 7) {
    return 'Enter a valid WhatsApp number.';
  }
  if (!(goals || '').trim()) {
    return 'Tell your coach your goals.';
  }
  return null;
}

export interface PairingRequestDetails {
  name?: string;
  contact?: string;
  goals?: string;
  message?: string;
}

const pairingSlice = (v: string | undefined, max: number): string | null => {
  const t = (v || '').trim().slice(0, max);
  return t || null;
};

/**
 * Pure payload for a pairing request (trimmed to column limits), testable
 * without a session. Re-requests overwrite via the PK upsert.
 */
export function buildPairingPayload(
  coachId: string,
  clientId: string,
  details: PairingRequestDetails = {}
): Record<string, string | string[] | null> {
  return {
    coach_id: coachId,
    client_id: clientId,
    status: 'pending',
    invited_by: 'client',
    sharing_scope: ['workouts', 'nutrition', 'body'],
    request_name: pairingSlice(details.name, 100),
    request_contact: pairingSlice(details.contact, 200),
    request_goals: pairingSlice(details.goals, 500),
    request_message: pairingSlice(details.message, 500),
    updated_at: new Date().toISOString(),
  };
}

/** Request pairing (client creates a pending row). Scope defaults to all. */
export async function requestPairing(coachId: string, details?: PairingRequestDetails | string): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  // Back-compat: the old second arg was a bare message string.
  const normalized: PairingRequestDetails =
    typeof details === 'string' ? { message: details } : details || {};
  const { error } = await (ctx.client as any).from('coach_clients').upsert(
    buildPairingPayload(coachId, ctx.userId, normalized),
    { onConflict: 'coach_id,client_id' }
  );
  if (error) throw new Error(error.message);
}

/** Revoke pairing (terminal state — coach access dies at the RLS layer). */
export async function revokePairing(coachId: string): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { error } = await (ctx.client as any)
    .from('coach_clients')
    .update({ status: 'revoked', updated_at: new Date().toISOString() })
    .eq('coach_id', coachId)
    .eq('client_id', ctx.userId);
  if (error) throw new Error(error.message);
}

/** Update what this coach may see (workouts / nutrition / body). */
export async function updateSharingScope(coachId: string, scope: SharingScope[]): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { error } = await (ctx.client as any)
    .from('coach_clients')
    .update({ sharing_scope: scope, updated_at: new Date().toISOString() })
    .eq('coach_id', coachId)
    .eq('client_id', ctx.userId);
  if (error) throw new Error(error.message);
}

/** Set or revoke consent for this coach to process shared records with Gemini. */
export async function updateAiDataProcessingConsent(coachId: string, enabled: boolean): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { error } = await (ctx.client as any)
    .from('coach_clients')
    .update({
      ai_data_processing_consent_at: enabled ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('coach_id', coachId)
    .eq('client_id', ctx.userId);
  if (error) throw new Error(error.message);
}

/** Fetch one coach's public card. */
export async function fetchCoachCard(coachId: string): Promise<CoachCard | null> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any)
    .from('coach_profiles')
    .select('*')
    .eq('id', coachId)
    .maybeSingle();
  if (error || !data) return null;
  return toCoachCard(data);
}

/**
 * Preflight: verify the coach backend migrations have been applied so the
 * follow table exists. Returns null when healthy, otherwise a human-readable
 * diagnosis. The follow button needs public.coach_followers, which is created
 * by coach_schema_v2.sql.
 */
export async function checkFollowBackend(): Promise<string | null> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) return 'Not signed in. Please sign in again.';
  const { error } = await (ctx.client as any)
    .from('coach_followers')
    .select('coach_id', { count: 'exact', head: true });
  if (!error) return null;
  const msg = String(error.message || error);
  if (/relation .* does not exist|Could not find the table|schema cache/i.test(msg)) {
    return 'Coach backend tables are missing. Run COACH/supabase/coach_schema.sql then coach_schema_v2.sql through coach_schema_v8.sql in order in your Supabase project SQL Editor, then retry.';
  }
  if (/row-level security|permission denied|not authorized|JWT/i.test(msg)) {
    return 'Cloud blocked the follow table (RLS/policy). Re-run COACH/supabase/coach_schema.sql so the coach policies are applied, then retry.';
  }
  if (/Failed to fetch|Network request failed/i.test(msg)) {
    return 'Network error reaching Supabase. Check your connection and retry.';
  }
  return `Cloud error: ${msg}`;
}

// ── Directory, follow, reviews, stats ─────────────────────────

/**
 * Turn a cloud failure into an actionable message. The Coach tab shows this
 * verbatim, so each branch must tell the user what to do — never a dead end.
 */
export function describeCloudError(e: any, what: string): string {
  const msg = String(e?.message || e || '');
  if (msg === 'NO_SESSION' || msg === 'SESSION_EXPIRED' || /expired|invalid token|refresh/i.test(msg)) {
    return 'Not signed in. Sign out and sign back in, then retry.';
  }
  if (msg === 'DIRECTORY_INCONSISTENT') {
    return 'Your existing links loaded but the directory did not — the listings may have been removed. Pull to retry, and check with your coach.';
  }
  if (/relation .* does not exist|Could not find the table|schema cache|not exist.*table/i.test(msg)) {
    return 'Coach backend tables are missing. Run COACH/supabase/coach_schema.sql, coach_schema_v2.sql, coach_schema_v3.sql, coach_schema_v4.sql, coach_schema_v5.sql, coach_schema_v6.sql, coach_schema_v7.sql, and coach_schema_v8.sql in order in the Supabase SQL Editor, then retry.';
  }
  if (/row-level security|permission denied|not authorized|JWT|jwt/i.test(msg)) {
    return 'Cloud blocked the request (RLS/policy). Re-run the coach migrations so all policies exist, then retry.';
  }
  if (/Failed to fetch|Network request failed|Load failed|offline|OFFLINE/i.test(msg)) {
    return 'Network error. Check your connection and retry.';
  }
  return `${what} failed (${msg || 'unknown error'}). Retry when online.`;
}

/**
 * Confirm the stored JWT is still accepted by Supabase Auth.
 * Matters because RLS-filtered queries fail SILENTLY: with a dead token the
 * request succeeds as anon, every policy evaluates false, and the directory
 * comes back as a valid-looking empty list ("no coaches") instead of an
 * error. Callers should run this when a result is suspiciously empty.
 * Only auth failures throw SESSION_EXPIRED — network errors propagate so
 * offline is still reported as offline.
 */
export async function assertSessionValid(): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  try {
    const { data, error } = await (ctx.client as any).auth.getUser();
    if (error) throw error;
    if (!data?.user) throw new Error('SESSION_EXPIRED');
  } catch (e: any) {
    const msg = String(e?.message || e || '');
    if (/invalid|expired|401|403|SESSION_EXPIRED|NO_SESSION/i.test(msg)) {
      throw new Error('SESSION_EXPIRED');
    }
    throw e;
  }
}
export async function fetchCoachDirectory(): Promise<CoachCard[]> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any)
    .from('coach_profiles')
    .select('id,name,avatar_url,gym,specialties,bio,description,invite_code')
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []).map(toCoachCard);
}

function toStats(row: any): CoachStats {
  return {
    avgRating: row.avg_rating ?? null,
    reviewCount: Number(row.review_count ?? 0),
    followerCount: Number(row.follower_count ?? 0),
    activeClientCount: Number(row.active_client_count ?? 0),
    successRate: row.success_rate ?? null,
  };
}

/** Public aggregates for one coach (counts/avgs only, no PII). */
export async function fetchCoachStats(coachId: string): Promise<CoachStats | null> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any).rpc('get_coach_stats', {
    p_coach_id: coachId,
  });
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return toStats(row);
}

/** Coach ids I follow. */
export async function fetchMyFollows(): Promise<string[]> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any)
    .from('coach_followers')
    .select('coach_id')
    .eq('client_id', ctx.userId);
  if (error) throw new Error(error.message);
  return (data || []).map((r: any) => r.coach_id as string);
}

export async function followCoach(coachId: string): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { error } = await (ctx.client as any)
    .from('coach_followers')
    .upsert(
      { coach_id: coachId, client_id: ctx.userId },
      { onConflict: 'coach_id,client_id' }
    );
  if (error) throw new Error(error.message);
}

export async function unfollowCoach(coachId: string): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { error } = await (ctx.client as any)
    .from('coach_followers')
    .delete()
    .eq('coach_id', coachId)
    .eq('client_id', ctx.userId);
  if (error) throw new Error(error.message);
}

function toReview(row: any): CoachReview {
  return {
    id: row.id,
    coachId: row.coach_id,
    clientId: row.client_id,
    rating: row.rating,
    body: row.body ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** All public reviews for a coach (newest first). */
export async function fetchReviewsForCoach(coachId: string): Promise<CoachReview[]> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any)
    .from('coach_reviews')
    .select('*')
    .eq('coach_id', coachId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data || []).map(toReview);
}

/** My review of a coach, if I ever left one. */
export async function fetchMyReview(coachId: string): Promise<CoachReview | null> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any)
    .from('coach_reviews')
    .select('*')
    .eq('coach_id', coachId)
    .eq('client_id', ctx.userId)
    .maybeSingle();
  if (error || !data) return null;
  return toReview(data);
}

/**
 * Create or update my review. RLS enforces ever-linked rights; a rejection
 * here means I was never accepted by this coach.
 */
export async function upsertReview(coachId: string, rating: number, body: string): Promise<void> {  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error('INVALID_RATING');
  const { error } = await (ctx.client as any).from('coach_reviews').upsert(
    {
      coach_id: coachId,
      client_id: ctx.userId,
      rating,
      body: body.trim().slice(0, 1000),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'coach_id,client_id' }
  );
  if (error) throw new Error(error.message);
}

// ── Directory snapshot cache ────────────────────────────────────
// The Coach tab unmounts on every tab switch (mount-only-active), so without
// this each return would show the loading spinner and refetch everything.
// The snapshot renders instantly; a silent background refresh keeps it fresh.

export interface DirectorySnapshot {
  userId: string;
  directory: CoachCard[];
  links: CoachClientLink[];
  follows: string[];
  statsMap: Record<string, CoachStats | null>;
  at: number;
}

let directorySnapshot: DirectorySnapshot | null = null;

export function readDirectorySnapshot(): DirectorySnapshot | null {
  if (!directorySnapshot) return null;
  // Never leak one account's roster into another after logout/switch.
  if (directorySnapshot.userId !== localDb.getUser()?.id) return null;
  return directorySnapshot;
}

export function writeDirectorySnapshot(snap: Omit<DirectorySnapshot, 'userId' | 'at'>): void {
  const uid = localDb.getUser()?.id;
  if (!uid) return;
  directorySnapshot = { ...snap, userId: uid, at: Date.now() };
}

export function clearDirectorySnapshot(): void {
  directorySnapshot = null;
}

// ── MyCoach snapshot cache ──────────────────────────────────────
// The Settings overlay unmounts on every close, so without this each open
// replays the empty → fetch → paint cycle (links + N cards + N unread
// counts). Session-only memory cache: first open loads once, later opens
// paint instantly with zero network calls. Pull-to-refresh and pairing
// mutations rewrite it; logout/account switch invalidates via userId guard.
export interface MyCoachSnapshot {
  userId: string;
  links: CoachClientLink[];
  cards: Record<string, CoachCard>;
  unreadByCoach: Record<string, number>;
  at: number;
}

let myCoachSnapshot: MyCoachSnapshot | null = null;

export function readMyCoachSnapshot(): MyCoachSnapshot | null {
  if (!myCoachSnapshot) return null;
  // Never leak one account's roster into another after logout/switch.
  if (myCoachSnapshot.userId !== localDb.getUser()?.id) return null;
  return myCoachSnapshot;
}

export function writeMyCoachSnapshot(
  snap: Omit<MyCoachSnapshot, 'userId' | 'at'>
): void {
  const uid = localDb.getUser()?.id;
  if (!uid) return;
  myCoachSnapshot = { ...snap, userId: uid, at: Date.now() };
}

export function clearMyCoachSnapshot(): void {
  myCoachSnapshot = null;
}

// ── Thread snapshot cache ───────────────────────────────────────
// Chat threads unmount on every close, so without this each open replays
// the empty → fetch → paint cycle. Snapshots paint instantly (memory, then
// disk for cold starts) while the network refresh runs silently behind.
// Disk payloads embed the owning user id and are validated on read, and
// memory keys include it — one account's chats never leak into another's.

export interface ThreadSnapshot {
  userId: string;
  coachId: string;
  messages: ChatMessage[];
  myId: string;
  at: number;
}

const MAX_CACHED_MESSAGES = 200;

const threadSnapshots = new Map<string, ThreadSnapshot>();

function threadSnapshotKey(userId: string, coachId: string): string {
  return `reploop_client_chat:${userId}:${coachId}`;
}

/** Instant (memory-only) read for useState seeding. Null on miss or user switch. */
export function readThreadSnapshot(coachId: string): ThreadSnapshot | null {
  const uid = localDb.getUser()?.id;
  if (!uid) return null;
  return threadSnapshots.get(threadSnapshotKey(uid, coachId)) ?? null;
}

/** Fire-and-forget: memory + disk. Never throws. */
export function writeThreadSnapshot(coachId: string, messages: ChatMessage[], myId: string): void {
  const uid = localDb.getUser()?.id;
  if (!uid) return;
  const snap: ThreadSnapshot = {
    userId: uid,
    coachId,
    messages: messages.slice(-MAX_CACHED_MESSAGES),
    myId,
    at: Date.now(),
  };
  threadSnapshots.set(threadSnapshotKey(uid, coachId), snap);
  void safeStorage.setItem(threadSnapshotKey(uid, coachId), JSON.stringify(snap)).catch(() => {});
}

/** Disk read for cold starts (fills the memory map too). Null on any miss. */
export async function hydrateThreadSnapshot(coachId: string): Promise<ThreadSnapshot | null> {
  const uid = localDb.getUser()?.id;
  if (!uid) return null;
  const key = threadSnapshotKey(uid, coachId);
  const hit = threadSnapshots.get(key);
  if (hit) return hit;
  try {
    const raw = await safeStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ThreadSnapshot;
    if (!parsed || parsed.userId !== uid || parsed.coachId !== coachId || !Array.isArray(parsed.messages)) {
      return null;
    }
    threadSnapshots.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function clearThreadSnapshots(userId?: string): Promise<void> {
  threadSnapshots.clear();
  if (!userId) return;
  const prefix = `reploop_client_chat:${userId}:`;
  const outboxKey = `reploop_chat_outbox:${userId}`;
  const keys = await safeStorage.getAllKeys();
  await Promise.all(
    keys
      .filter((key) => key.startsWith(prefix) || key === outboxKey)
      .map((key) => safeStorage.removeItem(key))
  );
}

// ── Client-side chat (I am the client; coach is the counterpart) ───

export async function fetchCoachThread(coachId: string, limit = 200): Promise<{ messages: ChatMessage[]; myId: string }> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { data, error } = await (ctx.client as any)
    .from('messages')
    .select('*')
    .eq('coach_id', coachId)
    .eq('client_id', ctx.userId)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  return { messages: (data || []).map(toMessage), myId: ctx.userId };
}

export async function markCoachThreadRead(coachId: string): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { error } = await (ctx.client as any)
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('coach_id', coachId)
    .eq('client_id', ctx.userId)
    .neq('sender_id', ctx.userId)
    .is('read_at', null);
  if (error) throw new Error(error.message);
}

/** Count of unread messages from a coach (drives the dot on the Coach card). */
export async function fetchCoachUnreadCount(coachId: string): Promise<number> {
  try {
    const ctx = await ensureSupabaseSession();
    if (!ctx) return 0;
    const { count, error } = await (ctx.client as any)
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('coach_id', coachId)
      .eq('client_id', ctx.userId)
      .neq('sender_id', ctx.userId)
      .is('read_at', null);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export interface PendingChatMessage {
  id: string;
  coachId: string;
  body: string;
  createdAt: string;
}

const chatOutboxKeyFor = (userId: string) => `reploop_chat_outbox:${userId}`;

async function readChatOutbox(userId: string): Promise<PendingChatMessage[]> {
  try {
    const raw = await safeStorage.getItem(chatOutboxKeyFor(userId));
    return raw ? (JSON.parse(raw) as PendingChatMessage[]) : [];
  } catch {
    return [];
  }
}

async function writeChatOutbox(userId: string, items: PendingChatMessage[]): Promise<void> {
  try {
    await safeStorage.setItem(chatOutboxKeyFor(userId), JSON.stringify(items));
  } catch { /* ignore */ }
}

export async function sendCoachMessage(coachId: string, body: string): Promise<'sent' | 'queued'> {
  const text = body.trim();
  if (!text) throw new Error('EMPTY');
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('NO_SESSION');
  const { error } = await (ctx.client as any).from('messages').insert({
    coach_id: coachId,
    client_id: ctx.userId,
    sender_id: ctx.userId,
    body: text.slice(0, 2000),
  });
  if (!error) {
    await flushChatOutbox();
    return 'sent';
  }
  const items = await readChatOutbox(ctx.userId);
  items.push({ id: `pending_${generateId()}`, coachId, body: text.slice(0, 2000), createdAt: new Date().toISOString() });
  await writeChatOutbox(ctx.userId, items);
  return 'queued';
}

export async function getPendingCoachMessages(): Promise<PendingChatMessage[]> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) return [];
  return readChatOutbox(ctx.userId);
}

export async function flushChatOutbox(): Promise<number> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) return 0;
  const items = await readChatOutbox(ctx.userId);
  if (items.length === 0) return 0;
  const remaining: PendingChatMessage[] = [];
  for (const item of items) {
    try {
      const { error } = await (ctx.client as any).from('messages').insert({
        coach_id: item.coachId,
        client_id: ctx.userId,
        sender_id: ctx.userId,
        body: item.body,
      });
      if (error) remaining.push(item);
    } catch {
      remaining.push(item);
    }
  }
  await writeChatOutbox(ctx.userId, remaining);
  return remaining.length;
}

export function subscribeCoachThread(coachId: string, onInsert: (message: ChatMessage) => void): () => void {
  let channel: any = null;
  let cancelled = false;
  void (async () => {
    try {
      const ctx = await ensureSupabaseSession();
      if (!ctx || cancelled) return;
      const client: any = ctx.client;
      channel = client
        .channel('client-coach-messages')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages', filter: `client_id=eq.${ctx.userId}` },
          (payload: any) => {
            const row = payload?.new;
            if (row && row.coach_id === coachId) onInsert(toMessage(row));
          }
        )
        .subscribe();
    } catch { /* realtime unavailable — polling covers it */ }
  })();
  return () => {
    cancelled = true;
    try {
      channel?.unsubscribe?.();
    } catch { /* ignore */ }
  };
}

/**
 * Any unread coach message? Single head-count (limit 1) across all my
 * coaches — drives the green nav dot. Best-effort: false when offline.
 */
export async function fetchHasUnreadCoachMessages(): Promise<boolean> {
  try {
    const ctx = await ensureSupabaseSession();
    if (!ctx) return false;
    const { count, error } = await (ctx.client as any)
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', ctx.userId)
      .neq('sender_id', ctx.userId)
      .is('read_at', null)
      .limit(1);
    if (error) return false;
    return (count ?? 0) > 0;
  } catch {
    return false;
  }
}

/**
 * Live inserts from ANY coach (not one thread) so the nav dot lights while
 * the user sits on another tab. Own messages are ignored — only inbound
 * activity should badge. Caller unsubscribes.
 */
export function subscribeMyMessages(onInsert: (message: ChatMessage) => void): () => void {
  let channel: any = null;
  let cancelled = false;
  void (async () => {
    try {
      const ctx = await ensureSupabaseSession();
      if (!ctx || cancelled) return;
      const client: any = ctx.client;
      channel = client
        .channel('client-any-coach-messages')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages', filter: `client_id=eq.${ctx.userId}` },
          (payload: any) => {
            const row = payload?.new;
            if (row && row.sender_id !== ctx.userId) onInsert(toMessage(row));
          }
        )
        .subscribe();
    } catch { /* realtime unavailable — polling covers it */ }
  })();
  return () => {
    cancelled = true;
    try {
      channel?.unsubscribe?.();
    } catch { /* ignore */ }
  };
}
