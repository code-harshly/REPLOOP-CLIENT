# REPLOOP — SYNC PROTOCOL & CONFLICT RESOLUTION

## 1. Sync Lifecycle
1. **Local Mutation:** User creates, edits, or deletes an entity (workout session, set, template, food log, etc.).
2. **Local Write:** Written directly to local SQLite/IndexedDB.
3. **Outbox Enqueue:** A mutation object `{ mutationId, entity, entityId, op, payload, createdAt, attempts }` is added to the local `outbox`.
4. **Debounced Trigger:** After 2000 ms of idle local writes, or immediately upon app foregrounding or connectivity restoration, the sync engine fires.

## 2. Push Endpoint: `POST /v1/sync/push`
- Sends up to 200 mutations in causal order.
- Each mutation is keyed by a unique client-generated `mutationId`.
- The server checks its `SyncMutation` ledger. If the `mutationId` was already processed, it returns status `already_processed` without re-applying side effects.
- Each applied mutation increments the monotonic `serverSeq`.

## 3. Pull Endpoint: `GET /v1/sync/pull?cursor={serverSeq}&limit=500`
- Retrieves records where `serverSeq > cursor`.
- Soft-deleted records include `deletedAt` (tombstones).
- Keyset pagination ensures deterministic ordering under high concurrency without database offsets.

## 4. Conflict Resolution Strategy
- **Rule 1 (Last-Write-Wins):** Updates resolve by `updatedAt` timestamp. The server clamps any client timestamp exceeding 5 minutes in the future to prevent clock-skew abuse.
- **Rule 2 (Deletes Win):** A delete operation (`deletedAt IS NOT NULL`) supersedes any simultaneous update with equal or older timestamp.
- **Rule 3 (Cascading Deletes):** Deleting a workout session soft-deletes all associated logged sets.
