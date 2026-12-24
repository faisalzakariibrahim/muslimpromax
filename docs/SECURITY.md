# MuslimProMax security review

Review date: 2026-12-24. Scope: Supabase schema and RLS (migrations 0001–0010 as
applied to project `fuyvrcfejiwwqttcqdfa`), the three Edge Functions, and the
client code that talks to Supabase. Fixes are in migration
`supabase/migrations/0011_server_authority.sql`, the Edge Functions, and the
client files listed under each finding.

Live state was read (read-only) on 2026-12-24: policies, table grants, function
ACLs, Supabase security advisors, and row counts. Nothing was changed on the
live project.

## Threat model

**Assets.** Prayer logs and the numbers built from them (streak, Noor score,
"verified" badges), which circle-mates see and rank by. Circle membership and
the feed. Profile data visible to circle-mates (name, colour, emoji). Period
Pause, which is private by design. The waitlist (emails, names, cities).
Paid third-party API budgets (Anthropic for Proof Mode, ElevenLabs for voice
alerts). The web-push signing key.

**Actors.**

| Actor | Has | Can reach |
|---|---|---|
| Anonymous internet | the publishable key (it ships in every app and in `eas.json`) | PostgREST as `anon`, `join_waitlist`, `waitlist_status`, `prayer-push` |
| Signed-in user (the main adversary) | their own JWT; anyone can sign up | PostgREST as `authenticated` with any request the API allows, not only what the app sends; the three Edge Functions |
| Circle-mate | membership of a shared circle | other members' profile rows, the circle feed, reactions |
| Server | service role key (Edge Functions only), `postgres` | everything |

The key assumption: **the app is not a security boundary.** Anyone with an
account can call PostgREST directly with arbitrary payloads, so every rule
must hold in the database or an Edge Function.

**Data paths (after 0011).**

| Data | Read | Write |
|---|---|---|
| `profiles` | own row; rows of people you share a circle with | own row, only `username, display_name, avatar_emoji, city, onboarded, mark_color`. Streak/Noor written by the server only |
| `prayers` | own rows | **only `log_prayer()`** |
| `streak_pauses` | own rows | insert a pause starting today/yesterday; set its end date once (trigger-checked) |
| `user_timezones` | server only | `log_prayer()` |
| `verifications` | own rows | `verify-prayer` (service role) |
| `circles` | members and owner | insert `(name, owner_id)`; owner renames. Codes made by the server |
| `circle_members` | members of the same circle | owner's own first row; everyone else via `join_circle()`; leaving via `leave_circle()` |
| `circle_join_attempts` | server only | `join_circle()` |
| `circle_feed` | members | insert `(circle_id, user_id, kind, payload)`, checked and rebuilt by a trigger |
| `circle_reactions` | members | insert/delete own, members only, not on own posts |
| `member_blocks` | own list | own list |
| `member_reports` | server only (dashboard) | `report_member()` |
| `waitlist` | server only | `join_waitlist()` |
| `voice_generations`, `push_*` | server only | Edge Functions and `save_push_alerts()` |

## Findings

Severity is for this app's context (a social accountability app with paid AI
calls), before the fix.

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | Clients wrote prayer logs directly: any status, any date, `verified = true` | Fixed (0011) |
| 2 | High | Clients wrote their own streak and Noor score (`profiles` UPDATE on every column), which circle-mates see and rank by | Fixed (0011) |
| 3 | Medium | Circle feed accepted any kind, any payload, any `created_at`: forged "prayed on time, verified", fake milestones, free-text "nudges", posts pinned to the top with a future date | Fixed (0011) |
| 4 | Medium | Invite codes were 6 hex characters (24 bits) with unlimited `join_circle` attempts: circles could be enumerated and joined | Fixed (0011) |
| 5 | Medium | `join_waitlist()` returns an existing person's personal code to anyone who submits their email; `waitlist_status()` then returns their first name and place | Open: owned by the waitlist-email work (0012), see below |
| 6 | Medium | Period Pause could be inserted with any start date, deleted, or reopened, so a pause could be backdated over missed days to keep a streak | Fixed (0011) |
| 7 | Medium | `prayer-voice` counted a generation only after it succeeded, so parallel requests all passed the 8/day check | Fixed (Edge Function) |
| 8 | Low | `verify-prayer` had an hourly cap (20) but no daily cap; body read before any size check | Fixed (Edge Function); burst race remains, see below |
| 9 | Low | `anon` held full table grants (SELECT/INSERT/UPDATE/DELETE/TRUNCATE) on every app table; only RLS policies stopped it | Fixed (0011) |
| 10 | Low | `authenticated` held TRUNCATE, REFERENCES, TRIGGER; TRUNCATE is not subject to RLS (PostgREST doesn't expose it, so not reachable today) | Fixed (0011) |
| 11 | Low | No limits on circle size, circles per person, circle name length, display-name content (bidi-override spoofing) | Fixed (0011) |
| 12 | Low | Sign-up trigger trusted `raw_user_meta_data` username (chosen by whoever signs up); a taken username made the sign-up fail | Fixed (0011) |
| 13 | Low | The sign-in callback screen displayed `error_description` from the link, so a crafted link could show any text inside the app | Fixed (`app/auth-callback.tsx`) |
| 14 | Low | `prayer-push` POST is unauthenticated (by design; it can only send what is already due) | Mitigated: optional `PUSH_CRON_SECRET` |
| 15 | Low | Circle owner could set the invite code to anything (e.g. `A`) | Fixed (0011) |
| 16 | Info | Leaked Password Protection is off (advisor) | Owner action |
| 17 | Info | "On time" still depends on the prayer start time the device sends | Accepted, documented |

### 1. Prayer logs (High) — fixed

Before: policy `own prayers` was `FOR ALL` with `user_id = auth.uid()`, and
`authenticated` had INSERT/UPDATE. A user could insert 400 days of "on time,
verified, proof_ai" logs and post them to their circles.

After (`0011` §1, §3):
- INSERT/UPDATE/DELETE on `prayers` revoked from `authenticated`; the policy is
  now SELECT-only.
- `log_prayer(p_name, p_status, p_scheduled_at, p_local_date, p_method, p_tz)`
  (SECURITY DEFINER, `search_path = ''`, checks `auth.uid()`):
  - `p_local_date` must be today or yesterday in the device's timezone
    (validated against `pg_timezone_names`; any real zone is within
    UTC−12..UTC+14, so this can't open more than "today or yesterday" anywhere).
  - `p_scheduled_at` may not be more than 5 minutes in the future and must fall
    within a day of `p_local_date`.
  - `on_time` is downgraded to `late` if the server's clock is more than 32
    minutes past the start (30-minute rule + 2 minutes grace).
  - One log per prayer per day (existing unique key). An existing log is never
    rewritten; the only change allowed is honor → verified.
  - `verified` only if `verify-prayer` recorded a passing `proof_ai` check for
    this user in the last 15 minutes that hasn't vouched for another prayer.
    The check is then tied to the prayer (`verifications.prayer_id`), so one
    photo verifies one prayer. `manual` is refused.
  - `prayed_at` and the new `server_received_at` are the server's time.
  - Serialised per user with an advisory lock.
- Client: `src/features/prayer/prayerLog.ts` (`logPrayer` → RPC, sends the
  device timezone), `app/verify.tsx` and `app/(tabs)/index.tsx` use the
  server's status/verified for the celebration screen.

### 2. Streak and Noor score (High) — fixed

Before: `recomputeStreak()` computed the streak on the device and wrote
`profiles.current_streak`; any column of your own profile was writable,
including `noor_score` and `longest_streak`, and the circle leaderboard ranked
by those columns.

After (`0011` §1, §2):
- Column-level grants on `profiles`: only `username, display_name,
  avatar_emoji, city, onboarded, mark_color` are writable by the app.
- `compute_streak()` reimplements `streakFromDays` (≥4 of 5 prayers, paused
  days skipped, today never breaks) in SQL; `compute_noor()` is the shared part
  of `computeNoor` (today's on-time/late prayers + streak bonus). Triggers on
  `prayers` and `streak_pauses` write the results to the profile.
- `my_stats()` returns the caller's fresh numbers; `circle_leaderboard(circle)`
  computes every member's numbers live (members only), so stale stored values
  don't matter.
- Device-only Noor inputs (shield bypasses, minutes in blocked apps) never
  leave the phone, so the circle's Noor number leaves them out. The app's own
  lantern still includes them. This is a deliberate privacy trade-off.
- The timezone is kept in a server-only table `user_timezones`, not on
  `profiles`, because circle-mates can read profile rows and a timezone hints
  at location.
- Client: `recomputeStreak()` calls `my_stats`; `leaderboard()` calls
  `circle_leaderboard`.

### 3. Circle feed forgery (Medium) — fixed

`circle_feed_guard` (BEFORE INSERT, SECURITY DEFINER) for API callers:
- Kind must be one the app renders: `join`, `prayed_on_time`, `prayed_late`,
  `streak_milestone`, `nudge`, `dua_request`. Payload ≤ 512 bytes, an object.
- `prayed_*`: needs a matching log (today/yesterday, right status). The payload
  is rebuilt from the log, so `verified` is the server's value. One share per
  prayer per circle per 18 h.
- `streak_milestone`: `days` ≤ the server's longest streak; once per 30 days.
- `nudge`: `to` must be the shown name of another member of that circle (no
  free text); 5 per hour per circle.
- `dua_request`: ≤ 140 characters, no control or bidi-override characters.
- 60 posts per hour per person. `created_at` is set by the server and is not in
  the INSERT column grant. Reactions also get the server's `created_at`.

### 4. Invite codes and joining (Medium) — fixed

- Codes: 10 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (50 bits), from
  `gen_random_uuid()` bytes (strong RNG). Made by a BEFORE INSERT trigger; the
  app can't supply one (column grant) or change it (UPDATE granted on `name`
  only). The 3 existing 6-character codes are rotated by the migration (each of
  those circles had only its owner).
- `rotate_invite_code(circle)` lets an owner replace a leaked code.
- `join_circle(code)` now `RETURNS SETOF circles`: zero rows for an unknown
  code (not an exception, so the failed attempt stays recorded in
  `circle_join_attempts`). After 10 misses in an hour the account is locked out
  of joining for the rest of that hour (`53400 too_many_attempts`), even with a
  right code. Serialised per user with an advisory lock so parallel guesses
  can't race the counter.
- Caps: 50 members per circle (`53300 circle_full`), 20 memberships and 10
  owned circles per person, circle name 1–60 characters.
- Enumeration: non-members still can't read `circles`, `circle_members`, the
  feed, or the leaderboard (now an RPC that checks membership).
  `is_circle_member()` and `shares_circle()` stay callable by `authenticated`
  because RLS policies use them; they only answer about the caller.
- Direct `DELETE` on `circle_members` is gone; leaving goes through
  `leave_circle()`, which hands the circle on and tidies the feed.
- Client: `src/features/circle/circle.ts`, `invite.ts` (accepts 10- and legacy
  6-character codes), `AddCircle.tsx`.

Guessing math: with 50-bit codes and 10 misses per account-hour, an attacker
with 1,000 scripted accounts and 100,000 circles would expect one hit after
about 1.1 million hours.

### 5. Waitlist email → personal code (Medium) — open

`join_waitlist(p_email)` called with an email that is already on the list
returns that person's `code`; `waitlist_status(code)` returns their first name
and position. Anyone who knows (or guesses) an email learns whether it's on
the list and can read its owner's first name and referral standing. Codes are
8 hex characters (32 bits) and `waitlist_status` has no rate limit.

Not changed here because the waitlist-email work (migration 0012) owns those
functions. Recommended fix for 0012: for an existing email return
`already_joined = true` with no code (send the code by email instead), and
rate-limit `waitlist_status`, or lengthen the codes.

### 6. Period Pause backdating (Medium) — fixed

`streak_pauses_guard`: a new pause starts on a day that is today or yesterday
somewhere on Earth, with no end date; one open pause at a time; the end date
is set once, not before the start, not in the future, and can't be cleared.
`start_date` isn't in the UPDATE grant; DELETE is revoked. Reason ≤ 40
characters. Client treats "already on" (23505) as success.

### 7–8. Edge Function cost limits — fixed / partly open

- `prayer-voice`: the generation is recorded before calling ElevenLabs and
  removed if nothing was produced, so concurrent requests can't all pass the
  8/day check.
- `verify-prayer`: added a 60/day cap next to the 20/hour cap, and a
  `Content-Length` check before reading the body.
  **Still open:** the count is of rows inserted after the model call, so a
  burst of parallel requests can exceed the hourly cap once. Fix: insert a
  pending verification row first (or a reservation table like
  `voice_generations`) and update it with the result. Left for the payments
  agent, who is editing this function for Plus gating.
- All three functions: auth is required where it should be (`verify-prayer`,
  `prayer-voice` check the JWT via `auth.getUser`); error bodies are fixed codes
  (`model_error`, `tts_error`, `server_error`), details go to logs only. CORS is
  `*` without credentials (bearer token in a header, no cookies), which is fine.
  `prayer-voice` never speaks request text; the name comes from the profile and
  is filtered to letters.

### 9–10. Grants — fixed

`anon` has no table privileges in `public` after 0011. `authenticated` has no
TRUNCATE/REFERENCES/TRIGGER, and only the INSERT/UPDATE/DELETE each table needs
(column-level where the app writes). Note: Supabase's default privileges still
grant ALL on *new* tables to `anon` and `authenticated`; every new migration
must `enable row level security` and revoke what it doesn't need (0007, 0008,
0010 already do).

### 11–12. Profile text and sign-up — fixed

`display_name` ≤ 40 characters with no control or bidi-override characters
(U+200E/F, U+202A–E, U+2066–9), any script allowed; `username`
`^[A-Za-z0-9_.]{3,30}$`; `city` ≤ 80; `avatar_emoji` ≤ 8. Added `NOT VALID`, so
existing rows (all compliant today) aren't rechecked but every write is.
`handle_new_user()` now sanitises metadata and falls back to `muslim_xxxxxxxx`
instead of failing a sign-up.

### 13. Reflected text on the sign-in callback — fixed

`app/auth-callback.tsx` shows only fixed messages.

### 14. prayer-push — mitigated

Set `PUSH_CRON_SECRET` as a function secret and add the same value as an
`x-cron-secret` header in the cron job (`supabase/live/push_schedule.sql`), and
only the scheduler can trigger sends. Without it, behaviour is unchanged.

### 17. "On time" trust (accepted)

The server clamps "on time" by its own clock, but the prayer start time comes
from the device (prayer times depend on location, which the server doesn't
have and shouldn't). A user can still claim a prayer started a minute ago. The
damage is limited to their own on-time count. A stronger check would need the
user's coordinates on the server; we chose not to collect them.

## Checked and fine

- **Secrets in the client:** only the Supabase URL and publishable key
  (`sb_publishable_…`) are in `eas.json`, `.env.production` and the bundle.
  No service-role, Anthropic or ElevenLabs key is in the repo. Nothing to
  rotate.
- **Tokens:** sessions are stored with `src/lib/secureStorage.ts` (Keychain /
  Keystore, chunked). The web build uses localStorage (documented there).
- **Auth flow:** PKCE for email links, nonce for Apple sign-in; the callback
  only exchanges the code.
- **Logging:** no tokens, emails or names are logged in the app or functions.
- **SECURITY DEFINER functions:** all have `search_path = ''`, check
  `auth.uid()`, and have EXECUTE revoked from `public`/`anon` unless meant to be
  public (`join_waitlist`, `waitlist_status`). Internal helpers have EXECUTE
  revoked from `authenticated` too.
- **Advisors:** "RLS enabled, no policy" on `member_reports`, `push_*`,
  `voice_generations`, `waitlist`, plus the new `circle_join_attempts` and
  `user_timezones`, is intentional: server-only tables. "Signed-in users can
  execute SECURITY DEFINER function" warnings are the intended RPC surface.

## Owner actions

1. **Enable Leaked Password Protection** in the Supabase Dashboard's
   Authentication settings (password security), as described at
   https://supabase.com/docs/guides/auth/password-security. Advisor
   `auth_leaked_password_protection`. It may need a paid plan. The app signs in
   with email links and Apple, so this matters only if passwords are ever
   turned on.
2. **Apply migration 0011** (see order below), then deploy `verify-prayer`,
   `prayer-voice` and `prayer-push`.
3. Optional: set `PUSH_CRON_SECRET` and update the cron job header (finding 14).
4. Ship the app update together with 0011: older builds write prayers
   directly and will get permission errors until updated (pre-launch, so this
   only affects test devices).
5. No keys were exposed; nothing to rotate.

## Applying

Order: `0011_server_authority.sql` after 0010 and before 0012/0013. It is
idempotent (tested applying twice). It backfills `prayers.server_received_at`
from `created_at`, rotates the three 6-character invite codes, and recomputes
every profile's streak and Noor. One existing `verified` prayer (2026-12-16
05:35 UTC) has no matching passing verification; it was left as is.

Tests: `supabase/tests/run.sh` applies all migrations to a throwaway local
Postgres and runs `supabase/tests/*.sql` (77 checks, including
`server_authority.sql` for this migration). `initdb` refuses to run as root;
run it as an unprivileged user.
