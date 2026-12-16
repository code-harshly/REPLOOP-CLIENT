# REPLOOP — APP STORE & GOOGLE PLAY READINESS

Status against each requirement, with the evidence. Items marked **GAP** are
detailed in [compliance.md §7](compliance.md#7-open-gaps).

## App Store (iOS)

| Guideline | Status | Notes |
|---|---|---|
| **5.1.1(v)** in-app account deletion | **PARTIAL until production is configured** | Settings → Delete Account calls the authenticated API, which deletes the Supabase auth user and associated data. Verify the production API has `SUPABASE_SERVICE_ROLE_KEY` and test deletion end to end. |
| **5.1.1(iv)** data use disclosure | **GAP** | PostHog receives account-linked funnel events (account ID/email, workout and diet metrics, AI feature use, paywall source, subscription plan/price) plus basic app/device/network metadata when configured. Update App Privacy details before release. |
| **1.4.1** health & fitness | OK | Disclaimer shown at sign-up with required agreement, and permanently in Settings. The Coach's system prompt also refuses medical questions. |
| **2.1.1** data minimization | OK | Steps and sleep are read for display and never leave the device. |
| **4.8** Sign in with Apple | **N/A** | Only email/password is offered, so the requirement does not currently apply. It returns if social sign-in is added. |
| **2.1** app completeness | OK | No stubbed features — see below. |

## Google Play

| Policy | Status | Notes |
|---|---|---|
| **User Data policy** | OK | Prominent in-app disclosure before collecting workout and dietary data; consent is required and recorded. |
| **Data safety** | **GAP** | Declare account-linked PostHog product analytics, the account ID/email, funnel properties, and app/device/network metadata in the Data safety form before release. Analytics is enabled by default and can be disabled in Settings. |
| **Target audience / Families** | OK | Sign-up requires a validated date of birth and rejects under-13s. Declare 13+ in the store listing. |
| **Data deletion** | **PARTIAL until deployed** | In-app deletion is implemented. Publish `https://reploop.space/delete-account`, verify its email-request process is monitored, and enter that URL in Play Console. |
| **Deceptive behaviour / health claims** | OK | Factual tracking only; no therapeutic claims. |
| **Health apps** | OK | Reads pedometer and sleep for display; disclosures are in the store listing. |

## Age gate

Implemented and enforced in two places — the sign-up form and
`signUpWithEmail()` — plus Athlete Profile, so it cannot be bypassed by editing
the profile. `validateDob()` rejects malformed dates, impossible dates such as
`2020-02-31`, future dates, and under-13s. See
[compliance.md §2](compliance.md#2-age-gate-13).

Not implemented: parental consent for ages 13–15, where GDPR-K requires it.
Keep affected jurisdictions out of the launch until the requirement is met.

## Release setup that requires account access

- Configure the Android production keystore and Google Play service account in
  EAS Credentials. `eas.json` uses EAS-managed submission credentials; no
  service-account JSON key belongs in the repository.
- Set production EAS environment variables, including `EXPO_PUBLIC_API_URL`,
  Supabase public configuration, and the production RevenueCat public SDK keys.
- Complete the App Store privacy details and Play Data safety form for PostHog
  analytics and AI Coach data sent to Google Gemini.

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
