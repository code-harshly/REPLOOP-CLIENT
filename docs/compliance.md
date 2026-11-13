# REPLOOP — COMPLIANCE & PRIVACY REGISTER

This document records what the app **actually does**. Where a control is
planned but not implemented, it says so — a compliance register that overstates
its coverage is worse than none. Open gaps are listed in §6.

## 1. Consent

Sign-up requires explicit, unselected-by-default agreement to the Terms of
Service, Privacy Policy, and Data Processing. Each acceptance is recorded as a
`ConsentRecord` (`userId`, `type`, `documentVersion`, `acceptedAt`) in the local
store and replicated to the cloud with everything else. The legal texts stay
reachable from Settings after sign-up.

## 2. Age gate (13+)

REPLOOP is a 13+ app. Google Play's Families Policy requires a declared target
audience, and the calorie-safety floors in §4 assume the athlete is at least a
teenager.

- **Date of birth is required at email sign-up** and is validated by
  `validateDob()` in `src/lib/calc.ts`. It rejects malformed input, dates that
  parse but do not exist (`2020-02-31`), future dates, and anyone under 13.
- **Social signup (Apple/Google) leaves DOB optional** to keep the flow
  one-tap: a filled value is validated identically, otherwise the profile is
  created with `dobSet: false` and DOB can be set later in Profile (which
  shares the validator). Until a real DOB is set, age-based protections
  (under-18 maintenance rule, 13+ gate) cannot apply — treat widening social
  rollout to under-18 audiences as blocked on a mandatory DOB step.
- **The gate is enforced in two places**: the sign-up form, and again inside
  `signUpWithEmail()`. A compliance control should not depend on one caller
  validating correctly. `AuthError.UNDER_AGE` is raised from the service.
- **Athlete Profile uses the same validator**, so the gate cannot be bypassed by
  editing the profile instead of signing up. This replaced a weaker inline regex
  that accepted `2020-02-31`.
- Height, weight, and sex are also collected at sign-up and range-checked
  (`validateBodyMetrics()`), because Mifflin-St Jeor needs them. Previously they
  were seeded with a 178 cm / 80 kg / male placeholder, which made an athlete's
  first macro targets describe someone else's body.
- The DOB is stored in the account's own profile and in Supabase user metadata.

**Regional note (GDPR-K):** in jurisdictions requiring parental consent for ages
13–15, an additional verification flow is needed before rollout there. That is
not implemented.

## 3. Data we hold

| Data | Where | Why |
|---|---|---|
| Email, display name, DOB, sex, height, weight | device + Supabase `profiles` | account identity; body metrics drive Mifflin-St Jeor targets |
| Workout sessions, sets, templates | device + Supabase `sync_records` | the product |
| Leaderboard cohort, gym, and opt-in | device + Supabase `profiles` | weekly group rankings |
| Exercise catalog metadata | bundled app data | exercise search, instructions, and workout logging |
| Exercise illustrations | RepDB-hosted WebP loaded on demand and device-cached | optional exercise form reference |
| Food logs, water logs, custom foods, recipes | device + Supabase `sync_records` | the product |
| Consent records | device + Supabase `sync_records` | §1 |
| Coarse steps and sleep | device only | never synced |

Step totals are read from HealthKit on iOS and Health Connect on Android, with
the device pedometer used for live updates while REPLOOP is open. The OS health
permission is read-only. Step and sleep data stay on the device and are not
part of the sync ledger.

Leaderboard participation is opt-in during onboarding and can be withdrawn
from the leaderboard screen. Only opted-in display names, selected profile
photos (when present), and counts of completed workouts for the current
Monday–Sunday week are returned to other opted-in members of the same cohort by
a server-side aggregate. Workout names, sets, and other workout details are not
returned. Gym directory entries are shared and searchable by signed-in users.

The exercise catalog uses the RepDB free-tier dataset and illustrations under
its in-app license. The app displays the required RepDB attribution in
Settings → Legal. Exercise illustrations are fetched only when an exercise's
details are opened and cached by the image component; exercise names and
instructions remain available offline. Paid-tier preview animations are not
used.

## 4. Data subject rights

**Access and portability (Art. 15/20).** Settings → Export Data builds a CSV of
sessions, sets, templates, food logs, water logs, custom foods, and recipes
entirely on-device and opens the system share sheet. It works offline and the
data never transits a server we operate.

**Erasure (Art. 17).** Settings → Delete Account requires typing `DELETE`, then:
1. calls `deleteCloudAccount()`, which deletes the athlete's rows from
   `sync_records`, `processed_mutations`, and `profiles` — RLS scopes every
   statement to the signed-in `auth.uid()`, so it can only ever delete that one
   account;
2. signs out;
3. awaits `localDb.wipe()`, which clears memory and removes the device copy.

Writes are serialised, so a save already in flight cannot land after the wipe
and put the data back. This is covered by a regression test.

**Known gap:** removing the Supabase **auth identity** itself needs the
service-role key, which cannot ship in the app. App data is deleted immediately;
the login record persists until a trusted server deletes the auth user. All
three tables cascade on `auth.users` deletion, so once that happens nothing
remains. Do not claim full Art. 17 erasure until this is wired up.

## 5. Caloric safety

Implemented in `src/lib/calc.ts` and locked down by tests:

- Under-18s are never given a deficit — a `fat_loss` goal resolves to
  maintenance with a visible note.
- Absolute floors: 1,200 kcal/day (female) and 1,500 kcal/day (male), applied
  after the goal adjustment, also with a visible note.
- Carbs are floored at 0 rather than allowed to go negative when protein and fat
  dominate the target.

## 6. Medical disclaimer

The app states it gives no medical or nutritional diagnosis or treatment. The
disclaimer is shown at sign-up with explicit agreement, is permanently
reachable from Settings, and the Coach's system prompt instructs it to decline
medical questions and refer to a qualified professional.

## 7. Open gaps

These are **not** implemented. Treat them as release blockers for the
corresponding store rather than as done.

1. **Auth identity not deleted** — see §4. All app data goes; the Supabase login
   record persists until a trusted server deletes the auth user.
2. **No cloud-side data export URL.** Play's data-deletion policy wants a web
   URL as well as the in-app path. Export is currently in-app only.
3. **No consent withdrawal flow.** Consent can be given but not withdrawn
   without deleting the account.
4. **No parental-consent flow for ages 13–15** where GDPR-K requires it.
5. **No analytics or crash reporting.** Nothing is collected; keep it that way,
   or update the store privacy labels first.
6. **AI Coach sends personal data to Google.** A first-use consent prompt and
   in-app privacy disclosure now explain that chat messages and relevant logged
   data are sent to Gemini. Confirm the wording and Google's data-handling terms
   are appropriate before enabling the Coach in production; consent withdrawal
   is not yet supported.

### Closed since the last review

- ~~No age gate~~ — sign-up requires a validated DOB, rejects under-13s in both
  the form and `signUpWithEmail()`, and Athlete Profile shares the validator (§2).
- ~~Body metrics seeded with placeholders~~ — height, weight, and sex are now
  collected and range-checked at sign-up, so macro targets describe the athlete
  from day one (§2).
- ~~Account deletion removed nothing~~ — `deleteCloudAccount()` clears
  `sync_records`, `processed_mutations`, and `profiles` under RLS (§4).
- ~~Consent records were device-only~~ — they now sync, so the audit trail
  survives a lost or wiped device (§1).
