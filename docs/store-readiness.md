# REPLOOP — APP STORE & GOOGLE PLAY READINESS

Status against each requirement, with the evidence. Items marked **GAP** are
detailed in [compliance.md §7](compliance.md#7-open-gaps).

## App Store (iOS)

| Guideline | Status | Notes |
|---|---|---|
| **5.1.1(v)** in-app account deletion | **PARTIAL** | Settings → Delete Account removes all app data from Supabase and the device. Removing the auth identity needs a service-role call that is not wired up. |
| **5.1.1(iv)** data use disclosure | OK | Privacy Nutrition Labels declare health & fitness data linked to user ID for sync. No tracking, no ad brokers, no third-party websites. |
| **1.4.1** health & fitness | OK | Disclaimer shown at sign-up with required agreement, and permanently in Settings. The Coach's system prompt also refuses medical questions. |
| **2.1.1** data minimization | OK | Steps and sleep are read for display and never leave the device. |
| **4.8** Sign in with Apple | **N/A** | Only email/password is offered, so the requirement does not currently apply. It returns if social sign-in is added. |
| **2.1** app completeness | OK | No stubbed features — see below. |

## Google Play

| Policy | Status | Notes |
|---|---|---|
| **User Data policy** | OK | Prominent in-app disclosure before collecting workout and dietary data; consent is required and recorded. |
| **Target audience / Families** | OK | Sign-up requires a validated date of birth and rejects under-13s. Declare 13+ in the store listing. |
| **Data deletion** | **PARTIAL** | In-app deletion works. The required web URL does not exist. |
| **Deceptive behaviour / health claims** | OK | Factual tracking only; no therapeutic claims. |
| **Health apps** | OK | Reads pedometer and sleep for display; disclosures are in the store listing. |

## Age gate

Implemented and enforced in two places — the sign-up form and
`signUpWithEmail()` — plus Athlete Profile, so it cannot be bypassed by editing
the profile. `validateDob()` rejects malformed dates, impossible dates such as
`2020-02-31`, future dates, and under-13s. See
[compliance.md §2](compliance.md#2-age-gate-13).

Not implemented: parental consent for ages 13–15, where GDPR-K requires it.

## Pre-submission checklist

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # jest — formulas, date keys, local-store merge/isolation, age gate
```

Then confirm on a real device:

1. Sign up with a DOB that makes you under 13 → expect a clear rejection, and no
   account created.
2. Sign up for real → check the macro targets reflect *your* height, weight, and
   sex, not a default.
3. Log a full workout, log food and water, force-quit and relaunch — data must
   survive.
4. Airplane mode → keep working → reconnect → confirm sync.
5. Diet → Meal Library → New Meal → add and remove ingredients, adjust grams,
   and confirm the totals update before saving.
6. Settings → Export Data produces a real CSV in the share sheet.
7. Settings → Delete Account leaves nothing on device and nothing in Supabase.
