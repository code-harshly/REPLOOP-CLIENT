# Coach updates in the message box

When a coach assigns a workout template, shares a meal, or sets macro
targets, the client gets a card in the 1:1 chat:

- “Your coach added a new template: Push Day” / “Your coach updated your
  template: …” (re-assigning a same-named template updates the client's
  copy in place — keeping its id so workout history links hold — instead
  of cloning a duplicate, and posts an *updated* card)
- “Your coach added a new meal: Chicken Bowl” / “Your coach updated your meal: …”
- “Your coach updated your macros”

Each card has a **View changes** button that expands the frozen diff inline
(exercise list with set schemes, meal items + totals, or before → after
macro rows). A re-share of a same-named meal reads as an *update*; templates
are deduped at assign time so they always read as *added*.

## How it works

1. **Coach app** (`COACH/src/features/chat/chatService.ts`,
   `notifyClientOfUpdate()`): after a successful assign, inserts a row into
   the shared `public.messages` table with `kind='system'` and a frozen
   snapshot in `meta` (title, lines, macro before/after rows). Best-effort —
   the assigned content itself syncs through the regular outbox regardless.
2. **Coalescing**: if the thread's latest message is an unread system card of
   the same kind less than 10 minutes old (`COACH_UPDATE_COALESCE_MS`), it is
   rewritten in place instead of posting again — 5 rapid macro saves produce
   one card, not five.
3. **Client app** (`CoachChatScreen.tsx`, `CoachUpdateCard`): renders the card
   full-width with a per-kind icon; works over Realtime inserts and history
   fetch with no subscription changes.
4. **Unread dot** (`MyCoachScreen.tsx` + `fetchCoachUnreadCount()`): count
   badge on the coach card; cleared by opening the chat (existing mark-read).

## Setup required

Apply `COACH/supabase/coach_schema_v3.sql` **after** `coach_schema_v2.sql`
in the Supabase SQL editor. It adds `messages.kind` (default `'text'`) and
`messages.meta` (JSONB) plus a partial index. No RLS changes: system rows
are sent by the coach as themselves, which the existing INSERT policy and
sender CHECK already accept; coalescing UPDATEs pass the membership-scoped
update policy. New columns stream over the existing Realtime publication
(replica identity is already full).

## Robustness

`notifyClientOfUpdate()` returns `'sent' | 'coalesced' | 'failed'` and
`console.warn`s failures (check the coach app logs if a card goes missing).
If the v3 columns are unavailable (migration not applied or PostgREST schema
cache stale), it falls back to a plain text row with the same headline, so
the client still sees the update as a normal bubble on any app version. The
assigned content itself always syncs independently through the outbox.

## Call sites

- `CoachWorkoutScreen.handleAssignToClient` → template snapshot: new shares
  post *added*, re-assigning a same-named template refreshes the client's
  copy in place (`updateAssignedTemplateCopy`, id preserved) and posts
  *updated*.
- `CoachDietScreen.handleShareMeal` → recipe snapshot (added vs updated by
  same-name check done *before* the clone is written).
- `ClientDetailScreen.handleSaveTargets` → macro snapshot (before from the
  cached profile, after from the edited values).
