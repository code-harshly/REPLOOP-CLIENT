# REPLOOP — ARCHITECTURE

## Overview

REPLOOP is an offline-first fitness and nutrition tracker for serious lifters.
The on-device store is the single source of truth for every UI interaction;
the network is never in the read or write path.

```
+---------------------------------------------------------------+
|                      Client Device                             |
|                                                               |
|  app/  (expo-router -> one route hosting the tab shell)       |
|    |                                                          |
|    v                                                          |
|  src/features/  screens (home / workout / diet / coach)       |
|    |                                                          |
|    v                                                          |
|  src/db/localDb.ts   <--- Single source of truth              |
|    |        JSON document in AsyncStorage, namespaced per user |
|    |        + outbox of unsynced mutations                    |
|    v                                                          |
|  src/sync/syncEngine.ts   debounce -> backoff+jitter          |
|    |                                                          |
|    |  supabase-js (auth + PostgREST + RLS)                    |
|    v                                                          |
+---------------------------------------------------------------+
|  Supabase                                                     |
|    auth.users                                                |
|    public.profiles                                           |
|    public.sync_records        (one row per user+entity+id)   |
|    public.processed_mutations (idempotency ledger)           |
+---------------------------------------------------------------+

  Separately, for AI Coach conversations in both apps:

  CLIENTS --POST /v1/chat-----------------> server.ts --> Gemini
  COACH   --POST /v1/coach-chat-----------> (holds GEMINI_API_KEY)
            (Supabase JWT + server-fetched client records)
```

## Why there are two backends

They do different jobs and neither can replace the other:

- **Supabase** owns identity and durable sync. The device talks to it directly
  with the athlete's own JWT; row-level security scopes every query to
  `auth.uid()`. There is no application server in this path.
- **`server.ts`** keeps `GEMINI_API_KEY` out of both mobile bundles and validates
  Supabase JWTs before proxying prompts. The client endpoint receives compact
  context from the signed-in athlete's app. The coach endpoint verifies the
  active link and separate client consent, then retrieves only client records
  permitted by sharing scope through coach-scoped Supabase RLS. Neither chat
  endpoint persists prompts or serves sync routes.

## Core principles

1. **Local-first speed.** Logging a set, starting a rest timer, or recording a
   meal never awaits the network. Writes land in the local store synchronously
   and are persisted on a short debounce.
2. **Strict monochrome.** No colour hues. Information is carried by layout,
   type weight, stroke thickness, and tabular figures.
3. **Deterministic derived values.** PRs (Epley), calorie and macro targets
   (Mifflin-St Jeor), and unit conversions are computed from source data at
   read time, so there is no denormalised cache to drift out of sync.

## The local store

`src/db/localDb.ts` is a single observable class wrapping one JSON document
per user, stored under `reploop_local_db_v1:<userId>` in AsyncStorage.

- **Namespaced per account.** `reploop_active_user_v1` records who is signed in.
  Seed arrays and starter templates are copied per store — sharing them let one
  athlete's edits leak into the next account on the same device.
- **Debounced writes.** Listeners are notified synchronously (the UI never waits
  on disk) while the JSON write is coalesced over 300 ms and flushed when the
  app backgrounds.
- **Serialised writes.** All saves go through a promise chain, so a save already
  in flight cannot land after a `wipe()` and resurrect erased data.
- **Outbox compaction.** Every write appends `{ mutationId, entity, entityId,
  op, payload, createdAt, attempts }`. The server keeps one row per
  `(user, entity, entityId)`, so superseded mutations are dropped as they are
  enqueued — the outbox stays bounded by the athlete's actual row count rather
  than growing for as long as the device is offline.

See [sync.md](sync.md) for the transport and conflict rules.

## Testing

`npm test` covers the parts where a silent regression would corrupt training or
nutrition history: the metabolic and e1RM formulas and their safety floors, the
local-calendar date helpers, and the local store's merge rules, per-account
isolation, and erasure. Nothing renders React Native.

```
npm run typecheck   # tsc --noEmit, with noUnusedLocals/Parameters + noImplicitReturns
npm run lint        # eslint (correctness rules; `any` is a warning)
npm test            # jest
```
