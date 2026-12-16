# PostHog data warehouse setup report

Created 0 of 4 detected sources in PostHog. The connect pages were shown, but the user did not open any of them, so all 4 still need browser setup.

## What changed in the project
- No application code was modified.
- No credentials were collected or written. Credentials are entered only on the PostHog connect pages.
- Created: this report (`posthog-warehouse-report.md`).
- The data-warehouse-source-setup skill was installed at `.claude/skills/data-warehouse-source-setup/`.

## Source status
| Source | Kind | Opened | Connected |
|---|---|---|---|
| Expo (EAS) | Expo | no | no |
| Google Gemini | Gemini | no | no |
| RevenueCat | RevenueCat | no | no |
| Supabase | Supabase | no | no |

`connectedChecked` was true, so PostHog's source list was read and none of these sources are connected.

## Manual steps
1. In PostHog (project 816219), go to Data warehouse → New source and connect each source above. Enter the credentials on that page.
2. Supabase:
   - Use the `Supabase` source type.
   - Use the **database** password from Supabase → Settings → Database. Do not use an `anon` or `service_role` key.
   - Use the Session-pooler host if PostHog can't reach the direct host.
3. RevenueCat: use a v2 secret key with read scopes.
4. Expo and Gemini: follow the fields shown on each connect page.
5. After saving, pick the tables to sync. Check the Data warehouse page to confirm each source shows as connected.
