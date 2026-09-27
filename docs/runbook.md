# REPLOOP — OPERATIONAL RUNBOOK

Covers `server.ts`, the AI Coach proxy. Sync runs device → Supabase and has no
server component; see [sync.md](sync.md).

## 1. Configuration

Loaded from `.env` at startup (see `.env.example`).

| Variable | Required | Notes |
|---|---|---|
| `GEMINI_API_KEY` | for the Coach | never exposed to the app bundle |
| `GEMINI_MODEL` | no | defaults to `gemini-2.5-flash` |
| `PORT` | no | defaults to `3000` |

`GET /v1/health/ready` reports `gemini: configured | missing`, so a deploy with
no key is visible in monitoring rather than as a user-facing error.

## 2. Health endpoints

- `GET /v1/health/live` — liveness. `200` if the process is responsive.
- `GET /v1/health/ready` — readiness, plus whether the Gemini key loaded and
  which model is in use.

## 3. Endpoints

| Route | Purpose |
|---|---|
| `GET /v1/health/live` | liveness probe |
| `GET /v1/health/ready` | readiness + config echo |
| `POST /v1/chat` | Coach proxy to Gemini |

`POST /v1/chat` takes `{ messages, context? }` and returns `{ content }`.
Errors return `{ error: { code, message } }` with a stable `code`:

| Code | Status | Meaning |
|---|---|---|
| `API_KEY_MISSING` | 503 | server has no `GEMINI_API_KEY` |
| `INVALID_MESSAGES` | 400 | missing or empty `messages` |
| `TOO_MANY_MESSAGES` | 400 | over 40 turns — start a new chat |
| `NO_USER_MESSAGE` | 400 | no `role: "user"` turn |
| `EMPTY_RESPONSE` | 502 | model returned nothing |
| `CHAT_FAILED` | 502 | upstream Gemini call failed |

The request body is capped at 256 KB and the injected user-data context is
truncated at 6 KB, so a long conversation cannot run away with the token budget.

## 4. Cost and abuse

`/v1/chat` is an unauthenticated proxy to a metered API, reachable by anyone who
can reach the host. Before exposing it publicly:

- Put it behind a rate limiter or an auth gate at the edge. There is no
  per-identity throttle in the app today, so the key's exposure is the only
  limit.
- Watch spend on the Gemini project. Set a budget alert.
- The Coach sends the athlete's own summary (recent sessions, today's intake,
  body metrics) to the model — confirm that is acceptable under the privacy
  policy before enabling it in production.

## 5. Load testing

```bash
k6 run k6/api_load_test.js
API_BASE_URL=https://your-api k6 run k6/api_load_test.js
```

Health, readiness, and request validation are exercised by default. Coach
round-trips are opt-in via `COACH_LOAD=1`, because a 50-VU run against Gemini
measures the upstream quota and your bill, not this server.

Thresholds: p95 < 500 ms, error rate < 1%.

## 6. Deployment

```bash
npm ci
npm run typecheck && npm run lint && npm test
npm run api
```

The server is stateless — no database, no session, nothing to migrate. Restart
is always safe.

## 7. Backups

Not applicable to this process. Durable user data lives in Supabase; configure
PITR and backups there, not here.
