# REPLOOP — COMPLIANCE & PRIVACY REGISTER

## 1. GDPR & CCPA Compliance
- **Opt-In Consent:** Checkboxes for Terms of Service, Privacy Policy, and Data Processing are unselected by default. Consent records store `userId`, `type`, `documentVersion`, `acceptedAt`, and `ip`.
- **Right to Access & Portability:** Complete export of all user-generated workout logs, templates, custom foods, and nutritional entries in standard CSV format (`/v1/me/export`).
- **Right to Erasure (Article 17 GDPR):** `DELETE /me` irreversibly deletes all user records from Postgres and clears local device caches.

## 2. Age Gate (13+ Requirement)
- Date of Birth (DOB) is gathered during signup and evaluated immediately.
- Users under age 13 are strictly rejected.
- **Regional Note (GDPR-K):** In jurisdictions requiring parental consent for ages 13–15, additional verification workflows should be engaged prior to rollout in those regions.

## 3. Caloric Safety Safeguards
- Under-18 users (ages 13–17) are blocked from receiving a caloric deficit; fat loss goals default to maintenance.
- Absolute safety floors are enforced: 1,200 kcal/day for females and 1,500 kcal/day for males.

## 4. Medical Disclaimer
- App states prominently that it provides no medical or nutritional diagnoses or treatment.
- Explicit agreement is required during onboarding and permanently accessible in Settings.
