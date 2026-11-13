# Reploop - Fitness & Diet Tracker

Offline-first, data-dense workout and diet tracker for serious lifters.

## Architecture in one paragraph

REPLOOP is an **offline-first mobile app**. All user data lives in a local
store on the device and is written synchronously, so the UI never waits on the
network. Every write also appends a mutation to an outbox, which a background
sync engine drains to Supabase (auth + Postgres) whenever connectivity allows.
Conflict resolution is last-write-wins with deletes winning ties, cascading to
child rows. The only server this repo runs is a tiny AI Coach proxy that holds
the Gemini API key — see [docs/architecture.md](docs/architecture.md).

## Running the app (iOS / Android)

This repository is an **Expo** project. There is no web build.

### Prerequisites
- Node.js 18+
- Expo Go app on your physical mobile device, or an iOS Simulator / Android Emulator

### Commands
```bash
npm install

# Start the Metro dev server, then scan the QR code with Expo Go
npm run expo:start

# Or launch straight into a simulator/emulator
npm run expo:android
npm run expo:ios      # macOS only
```

### Quality gates
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # jest (logic + local-store merge rules)
```

### Running the AI Coach API

The Coach sends prompts to `/v1/chat` so the Gemini key never enters the app
bundle. It runs as a small standalone Express process:

```bash
cp .env.example .env   # then fill in GEMINI_API_KEY
npm run api            # listens on :3000
```

Point the app at it with `EXPO_PUBLIC_API_URL` (e.g. your machine's LAN IP on a
physical device, `http://localhost:3000` on a simulator). Everything except the
Coach works fully offline with this unset.

The API also handles permanent account deletion. Configure
`SUPABASE_SERVICE_ROLE_KEY` only in the hosted API server's private environment
(never in an Expo/mobile environment); the app calls the API with the signed-in
user's session. The API readiness response reports whether deletion is
configured.

For an EAS preview APK, the API must be deployed at a public HTTPS URL; a
localhost or private LAN URL only works while the device can reach that
computer. Set `EXPO_PUBLIC_API_URL` in the EAS `preview` environment to that
URL before building with `eas build --platform android --profile preview`.

### Splash screen testing notes

- The production splash is configured dark (`backgroundColor: #000000`,
  `userInterfaceStyle: "dark"`, `assets/splash.png` is a white logo on a
  pure-black canvas).
- **Expo Go caveat:** when opening the project in the Expo Go client, the
  first thing you see is Expo Go's own Metro bundle-download overlay
  ("Loading from …:8081"), which renders the app icon/title on Expo Go's
  native loading canvas. On phones with the system in Light Mode this
  overlay appears **white** — that is Expo Go chrome, not our splash, and
  it cannot be recolored from `app.json`.
- To verify the true native dark splash, use a Development Build or a
  standalone build instead of Expo Go:
```bash
# Local Android development build (device/emulator attached)
npx expo run:android

# Or a cloud development build
eas build --profile development --platform android
```
  Then connect it with `npx expo start --dev-client`.

## Project layout

```
app/            Expo Router entry — one route hosting the tab shell
src/features/   Screens, grouped by tab (home / workout / diet / coach)
src/components/ Design system: primitives, charts, modals, nav
src/db/         localDb.ts — the on-device store (source of truth)
src/sync/       Outbox sync engine + Supabase transport
src/lib/        Pure helpers: calc, dates, config, Supabase client
server.ts       AI Coach proxy (holds GEMINI_API_KEY)
supabase/       Postgres schema for the sync ledger (run in SQL Editor)
docs/           Architecture, sync protocol, compliance, runbook
```

### Public profile pictures

Apply the client schema and the coach schema migrations through
`COACH/supabase/coach_schema_v7.sql`, then run
`CLIENTS/supabase/profile_pictures.sql` and
`CLIENTS/supabase/leaderboard_profile_photos.sql` in the same Supabase project's
SQL Editor. The profile-picture migration creates a public-read
`profile-pictures` bucket; signed-in users can upload or remove files only in
their own user-ID folder. The leaderboard migration returns a participant's
chosen photo only to opted-in members of the same leaderboard cohort.
