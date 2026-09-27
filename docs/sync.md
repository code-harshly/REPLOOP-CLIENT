# REPLOOP — SYNC PROTOCOL & CONFLICT RESOLUTION

Sync is device → Supabase directly. There is no sync route on `server.ts`.

## 1. Lifecycle

1. **Local mutation.** The user creates, edits, or deletes an entity (session,
   set, template, food log, custom food, recipe, water log, diet profile).
2. **Local write.** Applied to the in-memory store immediately; subscribers are
   notified synchronously. The JSON document is persisted on a 300 ms debounce.
3. **Outbox enqueue.** A mutation
   `{ mutationId, entity, entityId, op, payload, createdAt, attempts }` is
   appended. Because the server upserts one row per `(user, entity, entity_id)`,
   a mutation superseded by a later one for the same row is dropped at enqueue
   time rather than queued forever.
4. **Trigger.** The sync engine fires 2 s after the last local write, and also on
   app foreground, on connectivity regains, on boot, on manual request, and
   before logout.

Failures back off exponentially with jitter (5 s → 5 min) and every network call
has a 30 s ceiling, so a stalled socket cannot wedge the engine or leave the
pending count frozen.

## 2. Push

`supabase.from('sync_records').upsert(records, { onConflict: 'user_id,entity,entity_id' })`

- Up to 200 mutations per batch, oldest first.
- The batch is de-duplicated by conflict target first: Postgres rejects
  `ON CONFLICT DO UPDATE` when one batch touches the same row twice.
- Idempotency is a separate ledger, `public.processed_mutations`, keyed
  `(user_id, mutation_id)`. Already-seen ids come back `already_processed` and
  are not re-applied.
- `server_seq` is a `bigserial`, so it is monotonic across all users and needs
  no coordination.

## 3. Pull

`supabase.from('sync_records').select(...).gt('server_seq', cursor).order('server_seq').limit(500)`

- Keyset pagination on `server_seq` — no offsets, so ordering is deterministic
  while other devices are writing.
- Deleted rows are returned as tombstones (`deleted_at` set), not omitted.
- The client advances its stored cursor to the last `server_seq` it applied.
- Up to 5 pages per pass.

## 4. Conflict resolution

- **Last-write-wins.** Rows resolve by `updatedAt`. Client timestamps more than
  5 minutes in the future are clamped to now, so one device with a wrong clock
  cannot win every conflict.
- **Deletes win.** A tombstone supersedes an update with an equal or older
  timestamp.
- **Cascading deletes.** Deleting a session soft-deletes its logged sets, so the
  history screen cannot show orphaned sets from a workout that no longer exists.
- **RLS is the backstop.** Every statement is scoped by `auth.uid()`, so a device
  can only ever read or write its own athlete's rows.

## 5. Tables

Run `supabase/schema.sql` in the Supabase SQL editor once.

| Table | Key | Purpose |
|---|---|---|
| `public.profiles` | `id` → `auth.users.id` | display name, DOB, sex, height, weight |
| `public.sync_records` | `(user_id, entity, entity_id)` | one row per entity version; `server_seq bigserial` is the pull cursor |
| `public.processed_mutations` | `(user_id, mutation_id)` | idempotency ledger |

All three cascade on `auth.users` deletion and have RLS enabled with
`auth.uid()` policies.

Use **Settings → Test cloud** in the app to verify the schema and policies are
applied; it reports row counts and distinguishes a missing table from an RLS
rejection.
