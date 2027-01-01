# Social login setup — Apple (iPhone) + Google (Android + iPhone)

Code status: **implemented** in `src/features/auth/` (shared by the CLIENTS and
COACH apps — those trees are hardlinked/symlinked, so one implementation
serves both). What remains is **cloud configuration** below; until it is done
the buttons render but sign-in fails with the provider's error message.

Behavior summary:

- iPhone: official black **Sign in with Apple** button (native sheet, no
  password) **and** a Google button. Both buttons exist on iOS because App
  Store Review requires Apple login wherever any third-party login exists.
- Android: Google button only (native Apple sign-in does not exist there).
- The same button handles login **and** signup — Supabase creates the account
  on first use.
- Compliance is preserved: on the signup tab the consent switch (Terms +
  Privacy, data processing, medical disclaimer) must pass **before** the
  provider sheet opens. Name comes from the provider; DOB is optional for
  social signup (a filled value is still validated, otherwise it can be set
  later in Profile) — email signup keeps requiring it.

## 1. Supabase Auth — enable both providers

Supabase Dashboard → Authentication → Providers:

1. Enable **Apple**:
   - Apple Developer → Identifiers → create a **Services ID**
     (e.g. `com.reploop.fitness.signin`; one per app if you ship Coach
     separately, e.g. `com.reploop.coach.signin`).
   - Services ID → enable **Sign in with Apple**, add domain +
     return URL from the Supabase Apple provider page.
   - Create a **Key** (Sign in with Apple capability), download `.p8`,
     note Key ID + Team ID.
   - Paste Services ID, Team ID, Key ID, `.p8` into Supabase.
2. Enable **Google**:
   - Google Cloud Console → APIs & Services → Credentials → **OAuth client ID**
     (Web application) → paste Client ID + Client Secret into Supabase.
   - No extra native SDK is used: the app opens Google in the system browser
     and exchanges the PKCE code. The app configures Supabase Auth for PKCE;
     only the Web client is needed for auth to work.
3. Authentication → URL Configuration → **Redirect URLs**: add
   - `reploop://auth/callback` (CLIENTS prod/dev-client)
   - `reploop-coach://auth/callback` (COACH prod/dev-client)
   - your `exp://…` development URLs while testing in Expo Go
     (the exact value is `Linking.createURL('auth/callback')` output —
     log `getSocialRedirectUrl()` if unsure).

## 2. Apple Developer — capability

- The `com.reploop.fitness` / `com.reploop.coach` App IDs need the
  **Sign in with Apple** capability (EAS usually enables this automatically;
  `ios.usesAppleSignIn: true` is already set in both `app.json` files).
- Rebuild with EAS after changing capabilities.

## 3. Google Cloud — Android consent screen

- OAuth consent screen: app name, support email, scopes `openid email profile`.
- If you later switch to one-tap native Google sign-in you will additionally
  need Android OAuth clients with the release **SHA-1**; the current browser
  flow does not.

## 4. Test

1. `npx expo start`, open a **development build** (recommended — native Apple
   sheet is unreliable in Expo Go on simulators; use a physical iPhone).
2. Welcome screen → **Continue with Google** → returning users sign in directly.
   First-time Google accounts accept the consent prompt, then continue to
   onboarding; optional profile details can be completed later in Settings.
3. Login tab → **Continue with Google** on a second install → straight to the
   dashboard (cloud profile pulled first, same ordering as email login).
4. Login tab with a Google account that has never signed in → "Almost done"
   step → enter DOB/consents → dashboard.
5. iPhone → Apple button → same three paths.

## 5. Files changed

- `app/index.tsx` and `src/features/welcome/ReploopOnboarding.tsx` — welcome
  screen starts Google signup directly; new social users continue to onboarding.
- `src/components/ui/GoogleLogo.tsx` — shared multicolor Google mark used by
  both welcome and auth buttons.
- `src/features/auth/authService.ts` — `signInWithApple()`,
  `signInWithGoogle()`, `isAppleAuthAvailable()`, `getSocialRedirectUrl()`.
  Native modules are lazy-required so Jest/service imports never load them.
- `src/features/auth/AuthModal.tsx` — divider + Apple/Google buttons, signup
  gate, "Almost done" details step.
- `app.json` (both apps) — `ios.usesAppleSignIn: true`, `expo-web-browser`
  plugin. `package.json` (both) — `expo-apple-authentication`,
  `expo-auth-session`, `expo-web-browser`, `expo-crypto`.
- COACH-only repairs found while wiring this up (its auth screen was already
  broken before this change): added missing `GlassSwitch` to
  `COACH/src/components/ui/BasicComponents.tsx`, fixed a missing
  `coachProfile: null` fallback in `COACH/src/db/coachDb.ts`, and mapped
  AsyncStorage to `COACH/src/test/asyncStorageMock.ts` in
  `COACH/jest.config.cjs` (dual-copy native-module crash, same pattern as
  the existing NetInfo mock).
