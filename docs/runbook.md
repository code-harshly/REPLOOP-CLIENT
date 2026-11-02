# REPLOOP — OPERATIONAL RUNBOOK

Covers `server.ts`, the AI Coach proxy. Sync runs device → Supabase and has no
server component; see [sync.md](sync.md).

## 1. Configuration

Loaded from `.env` at startup (see `.env.example`).

| Variable | Required | Notes |
|---|---|---|
| `GEMINI_API_KEY` | for the Coach | never exposed to the app bundle |
| `GEMINI_MODEL` | no | defaults to `gemini-3.5-flash-lite` (low-latency model) |
| `SUPABASE_URL` or `EXPO_PUBLIC_SUPABASE_URL` | for the Coach | validates the signed-in user's access token |
| `SUPABASE_ANON_KEY` or `EXPO_PUBLIC_SUPABASE_ANON_KEY` | for the Coach | public project key; never use a service-role key |
| `PORT` | no | defaults to `3000` |

`GET /v1/health/ready` reports whether the Gemini key and Supabase auth
configuration are present, so a misconfigured deploy is visible in monitoring.

Chat server logs include a request ID and stage timings. If the app times out,
check whether the last log is `verifying Supabase session` or `sending to
Gemini`; the latter also reports the history-turn count and context size, never
the user's prompt or personal data.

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

`POST /v1/chat` takes `{ messages, context? }` and returns a
`text/event-stream` response. Each event is `data: {"text":"..."}`; an error
event is `data: {"error":{"code":"...","message":"..."}}`. It
requires `Authorization: Bearer <Supabase access token>`; the server verifies
the token with Supabase before forwarding a prompt to Gemini. The client sends a
compact, relevant snapshot from its local store only when the user explicitly
asks about their own records. Casual conversation and general fitness questions
do not include that snapshot. The server does not persist prompts or context.
Workout snapshots include the latest completed session separately from the
45-day recent workout history, so a last-workout question can still be answered
when the previous session was more than 45 days ago. The model is instructed to
use that latest-session record rather than infer from another history entry.
For long chats, only the latest 40 messages are sent to Gemini; older messages
remain visible in the app but are omitted from the model context.

Errors before streaming starts return JSON `{ error: { code, message } }`.
After streaming starts, the same error object is sent in an SSE `data:` event.
The status column below applies to pre-stream HTTP errors; an in-stream error
uses HTTP 200 and carries the code in its event. Codes are stable:

| Code | Status | Meaning |
|---|---|---|
| `AUTH_NOT_CONFIGURED` | 503 | server is missing Supabase URL or anon key |
| `UNAUTHORIZED` | 401 | missing, invalid, or expired Supabase access token |
| `API_KEY_MISSING` | 503 | server has no `GEMINI_API_KEY` |
| `INVALID_MESSAGES` | 400 | missing or empty `messages` |
| `NO_USER_MESSAGE` | 400 | no `role: "user"` turn |
| `EMPTY_RESPONSE` | 200 (SSE) | model returned nothing |
| `GEMINI_UNAVAILABLE` | 503 | Gemini remained overloaded after automatic retries |
| `CHAT_FAILED` | 502 | upstream Gemini call failed |

Transient Gemini overload and rate-limit errors while starting a stream are
retried up to twice with increasing delays. If Gemini fails after streaming
starts, the server sends an SSE error event when possible. Wait briefly and
resend the message.

The request body is capped at 256 KB and the injected user-data context is
truncated at 6 KB.

## 4. Privacy, cost and abuse

The chat endpoint requires a valid Supabase access token, but this is not a
per-user rate limit. Before exposing it publicly:

- Add a per-user rate limit at the API or hosting edge.
- Watch spend on the Gemini project. Set a budget alert.
- The Coach sends relevant personal data (profile metrics, meal logs, workout
  sets, weight history, and coach-assigned plans) to Google Gemini. Ensure this
  is disclosed in the privacy policy and user-facing consent before production.
- The context contains recorded evidence, not a complete account of activity.
  The model must not claim a meal or workout change caused weight or strength
  changes.

## 5. Load testing

```bash
k6 run k6/api_load_test.js
API_BASE_URL=https://your-api k6 run k6/api_load_test.js
```

Health, readiness, and request validation are exercised by default. Coach
round-trips are opt-in via `COACH_LOAD=1`, because a 50-VU run against Gemini
measures the upstream quota and your bill, not this server. Set
`COACH_AUTH_TOKEN` to a valid Supabase access token for those authenticated
round-trips.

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
