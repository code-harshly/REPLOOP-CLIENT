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
| `SUPABASE_SERVICE_ROLE_KEY` | for permanent account deletion | server-only; required by `DELETE /v1/account`, never expose to the app |
| `PORT` | no | defaults to `3000` |

The mobile app also needs `EXPO_PUBLIC_API_URL` set to this API's public HTTPS
URL in the EAS build environment. Without it, the AI Coach and in-app account
deletion endpoint cannot be reached from a native build.

Apply the current `supabase/ai_chat_limits.sql` to the same Supabase project
before deploying this version of the API. Re-apply it after updates; it adds
the usage-warning state and replaces the token-reservation RPC. Chat quota
enforcement fails closed if the migration is missing or unavailable.

`GET /v1/health/ready` reports whether the Gemini key and Supabase auth
configuration are present, plus whether server-side account deletion is
configured, so a misconfigured deploy is visible in monitoring.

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
| `DELETE /v1/account` | authenticated permanent account deletion |
| `POST /v1/chat` | Coach proxy to Gemini |

`DELETE /v1/account` verifies the caller's Supabase access token, deletes the
account's profile picture and Supabase auth identity using the server-only
service-role key, and returns success only after deletion. The mobile app does
not sign out or wipe local data if the endpoint fails.

`POST /v1/chat` takes `{ messages, context? }` and returns a
`text/event-stream` response. Each event is `data: {"text":"..."}`; an error
event is `data: {"error":{"code":"...","message":"..."}}`. It
requires `Authorization: Bearer <Supabase access token>`; the server verifies
the token with Supabase before forwarding a prompt to Gemini. The client sends a
compact, relevant snapshot from its local store only when the user explicitly
asks about their own records. Casual conversation and general fitness questions
do not include that snapshot. The server does not persist prompts or context.
The server also enforces authenticated-account quotas in Supabase: 10 requests
per minute, 100 requests per UTC day, a 4,000-token input ceiling per request,
25,000 reserved tokens per UTC day, and 500,000 reserved tokens per UTC month.
The 160-token output allowance is reserved for each request before it reaches
Gemini, so quota accounting is conservative. The user is alerted once when
daily and monthly usage first reaches 50%, 75%, and 90%; daily alerts reset at
UTC midnight and monthly alerts reset at the start of the UTC month. The monthly
token ceiling is a budget proxy for the ₹200 plan, not an exact INR invoice cap;
actual provider cost depends on the selected model, billing tier, and exchange
rate.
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
| `INPUT_TOKEN_LIMIT` | 413 | prompt and history exceed 4,000 tokens |
| `TOKEN_COUNT_UNAVAILABLE` | 503 | Gemini could not count prompt tokens; generation is blocked |
| `RATE_LIMITED` | 429 | more than 10 chat requests in a minute |
| `DAILY_REQUEST_LIMIT` | 429 | more than 100 chat requests in a UTC day |
| `DAILY_TOKEN_LIMIT` | 429 | daily reserved-token allowance is exhausted |
| `MONTHLY_TOKEN_LIMIT` | 429 | monthly reserved-token allowance is exhausted |
| `USAGE_LIMITS_NOT_CONFIGURED` | 503 | server is missing Supabase URL or anon key |
| `USAGE_LIMITS_UNAVAILABLE` | 503 | Supabase quota check failed; generation is blocked |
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

Per-account rate and reserved-token limits are enforced in Supabase; they do
not prevent someone from creating multiple accounts. Before exposing the API
publicly:

- Watch spend on the Gemini project and set a provider-side budget alert. The
  per-account monthly token ceiling is a conservative proxy, not a hard INR
  billing cap.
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

The server stores no sessions or prompts; quota counters are durable in
Supabase. Apply the current `supabase/ai_chat_limits.sql` before deploying.
Restarting the API is safe.

## 7. Android release credentials

Use EAS-managed credentials for production builds and submissions. In the
client project, run `eas credentials --platform android` and configure the
production Android keystore plus the Google Play service-account key. The
service-account key is stored in EAS Credentials; do not commit a JSON key or a
production keystore. The EAS production build profile produces an AAB. Verify
the configured key matches the Play app's upload certificate before the first
submission.

## 8. Backups

Not applicable to this process. Durable user data lives in Supabase; configure
PITR and backups there, not here.
