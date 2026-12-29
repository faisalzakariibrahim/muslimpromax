# MuslimProMax waitlist site

The pre-launch landing page: signup form, a personal "place in line" page, referral links,
a confirmation email, and the privacy policy (also used as the app's store privacy policy URL).
It's a Next.js app (`waitlist/` folder) meant for Vercel, on **muslimpromax.app**.

## How it works
- Sign-ups go to the `waitlist` table in Supabase (migrations `0008_waitlist.sql` and `0012_waitlist_email_and_limits.sql`).
- The table is private. Visitors can only call two database functions:
  - `join_waitlist`: validates the email, ignores duplicates, and credits the friend who invited them;
  - `waitlist_status`: shows a person their own place in line, nothing about anyone else.
- The website's server (never the browser) also calls two functions with the service-role key:
  - `mark_waitlist_confirmation_sent`: records the confirmation email once, so nobody gets it twice;
  - `waitlist_ip_allowed`: the per-IP sign-up limit.
- Place in line: every 3 friends who join with your link moves you up a level; within a level, sign-up order.
- The top 200 (`EARLY_ACCESS` in `lib/supabase.ts`) are told they're in the beta group.

### Confirmation email
- Sent from `MuslimProMax <hello@mail.muslimpromax.app>` through Resend's API, once, after a **new** sign-up
  (not when someone re-enters an email that's already on the list).
- It goes out after the page has answered (Next's `after`), so sign-ups are never slowed down, and a failed
  email never fails a sign-up. If sending fails, `confirmation_sent_at` is cleared again.
- Replies go to `CONTACT_EMAIL` (default `hello@muslimpromax.app`), which is also the removal address in the
  footer and on `/privacy`. Make sure that inbox exists (step 4 below).
- Template: `lib/email.ts` (HTML + plain text). Preview it with `npm test`, or render it in a scratch script.
- Without `RESEND_API_KEY` **and** `SUPABASE_SERVICE_ROLE_KEY`, emails are skipped and the site works as before
  (one warning in the logs).

### Spam protection
- A hidden honeypot field and input length limits.
- **Per IP: 5 sign-ups per 10 minutes.** The server stores only a keyed SHA-256 hash (HMAC) of the IP, never the
  IP itself, and deletes rows after a day. Visitors over the limit get a friendly "wait a few minutes" message (429).
  Needs `SUPABASE_SERVICE_ROLE_KEY`; if the check can't run, sign-ups go through (fail open).
- A cap of 60 new sign-ups a minute across everyone (in `join_waitlist`).
- Every waitlist function is server-only (migration 0014), so the per-IP limit can't be skipped, and nobody can
  look up someone else's code: an email already on the list gets its link by email (max once a day), never on screen.
- Status pages (`/w/CODE`): 30 lookups per 10 minutes per IP, so codes can't be guessed there either.

## Environment variables (Vercel → Project → Settings → Environment Variables)
| Name | Where | Value |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Production | `https://muslimpromax.app` (link previews, sitemap, invite links). Defaults to that. |
| `RESEND_API_KEY` | Production, **sensitive** | The Resend API key (sending access, `mail.muslimpromax.app` only). |
| `SUPABASE_SERVICE_ROLE_KEY` | Production, **sensitive**, **required** | Supabase → Project Settings → API keys → `service_role` / secret key. Every waitlist lookup is server-only (0014), so sign-ups are off without it. **Never** prefix it with `NEXT_PUBLIC_`. |
| `CONTACT_EMAIL` | Production | Optional. Removal and reply address. Defaults to `hello@muslimpromax.app`. |
| `IP_HASH_SECRET` | Production, sensitive | Optional. Key for hashing IPs; defaults to the service-role key. Any long random string. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | | Optional. Default to the MuslimProMax project. |

`/privacy`, `robots.txt` and `sitemap.xml` are built ahead of time, so **redeploy after changing env vars**.

## Hosting now: Hostinger
The site is deployed from branch `claude/sdk-57-upgrade`, folder `waitlist`, to a Hostinger Node.js website
(temporary address `close-rosybrown-gnu-28.hostingersite.com`). Pushes to that branch redeploy it. Set environment
variables in hPanel (the website → Node.js → Environment variables), then redeploy: `NEXT_PUBLIC_*` values are baked
in at build time. The `mail.muslimpromax.app` sending domain is verified in Resend, with its records in Hostinger DNS.
Where the steps below say Vercel or Cloudflare, use Hostinger.

## Go live checklist
Do these in order. Your DNS for muslimpromax.app is on Cloudflare.

**Domain layout (decided):** `muslimpromax.app` is this waitlist (Vercel). The Expo **web app** moves to
`app.muslimpromax.app` (Hostinger, `website/server.js`). Old app links on the root (`/join/CODE`,
`/auth-callback`, `/terms`, `/delete-account`) forward there automatically (`next.config.mjs`), so invites
already shared keep working.

**0. Database.** Done: `0012` and `0014` are applied on the live project.

**0b. Move the web app to `app.muslimpromax.app` first** (so nothing is offline in between):
1. Hostinger → your Node.js site → add the domain `app.muslimpromax.app` (or change the site's domain to it).
2. Cloudflare → DNS: add the record Hostinger asks for on `app` (usually a CNAME or A record), **DNS only**.
3. Supabase → Authentication → URL Configuration: set **Site URL** to `https://app.muslimpromax.app` and add
   `https://app.muslimpromax.app/auth-callback` to **Redirect URLs** (keep `muslimpromax://auth-callback` for the apps).
4. Rebuild and redeploy the web app (`EXPO_PUBLIC_WEB_URL` now defaults to `https://app.muslimpromax.app`).
5. Check https://app.muslimpromax.app opens and email sign-in works there.

**1. Vercel project.**
1. Vercel → Add New → Project → import `faisalzakariibrahim/muslimpromax`.
2. **Root Directory: `waitlist`**. Framework: Next.js (auto). Leave build settings as they are.
3. Settings → Git → Production Branch: the branch you deploy from (e.g. `main`).
4. Deploy once to get a `*.vercel.app` address and check the page loads.

**2. Domain on Vercel + Cloudflare DNS.**
1. Vercel → Project → Settings → Domains → add `muslimpromax.app`, then add `www.muslimpromax.app` and choose
   "Redirect to muslimpromax.app".
2. Vercel shows the records it wants. Usually:
   - `muslimpromax.app`: **A** record, name `@`, value `76.76.21.21` (use the exact value Vercel shows);
   - `www`: **CNAME**, value `cname.vercel-dns.com` (or the project-specific value Vercel shows).
3. In Cloudflare → DNS → Records: delete or edit any existing `@` / `www` A, AAAA or CNAME records that point
   elsewhere (e.g. the current web app host), then add the records above with **Proxy status: DNS only (grey cloud)**.
   Vercel issues the HTTPS certificate itself; the orange-cloud proxy gets in its way.
4. Cloudflare → SSL/TLS: if you ever turn the proxy on, the mode must be **Full (strict)**, never Flexible.
5. Wait until Vercel shows both domains as "Valid Configuration".

**3. Resend (sending domain `mail.muslimpromax.app`).**
1. resend.com → Domains → Add Domain → `mail.muslimpromax.app` (pick the region closest to most users).
2. Resend lists DNS records. Add each one in Cloudflare exactly as shown, all **DNS only (grey cloud)**. Typically:
   - **TXT** `resend._domainkey.mail` (DKIM, a long `p=...` value);
   - **MX** `send.mail` → `feedback-smtp.<region>.amazonses.com`, priority 10 (bounces);
   - **TXT** `send.mail` → `v=spf1 include:amazonses.com ~all` (SPF).
   Cloudflare adds `.muslimpromax.app` to names for you; paste names as Resend shows them, without the domain twice.
3. Add DMARC (recommended; Gmail and Yahoo expect it): **TXT** `_dmarc.mail` →
   `v=DMARC1; p=none; rua=mailto:hello@muslimpromax.app`. After a few weeks of clean reports you can move to `p=quarantine`.
   If you already have a DMARC record on `_dmarc` (the root domain), it covers `mail.` too unless you add this one.
4. Back in Resend, click **Verify**. Wait until every record shows "Verified".
5. Resend → API Keys → Create: permission **Sending access**, domain **mail.muslimpromax.app** only. Copy it once.

**4. A real inbox for replies and removals.** Emails tell people to reply or write to `hello@muslimpromax.app`.
`hello@mail.muslimpromax.app` cannot receive mail, so set up the root address, for example
Cloudflare → Email → Email Routing → enable, then add a rule `hello@muslimpromax.app` → your own inbox
(Cloudflare adds its MX/TXT records on the root; they don't clash with Resend's records on `mail.`).
If you use another address, set `CONTACT_EMAIL`.

**5. Vercel env vars.** Add `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_SITE_URL=https://muslimpromax.app`
(Production; mark the keys Sensitive). Then Deployments → latest → **Redeploy**.

**6. Test.**
1. Open https://muslimpromax.app, join with an address you can read, and a first name.
2. You should land on your place-in-line page and get the email within a minute. Check it in Gmail and Apple Mail,
   and that "Show original" in Gmail says SPF, DKIM and DMARC: PASS.
3. Join again with the same email: the page says you're already on the list (no code shown) and you get a
   "Your MuslimProMax waitlist link" email, at most once a day.
4. In Supabase: `select email, confirmation_sent_at from waitlist order by id desc limit 5;` shows the time it was sent.
5. Vercel → Project → Logs: no `[waitlist]` warnings. A warning about a missing key means step 5 isn't done.
6. Check https://muslimpromax.app/privacy, /robots.txt and /sitemap.xml load, then put
   `https://muslimpromax.app/privacy` in Google Play Console (App content → Privacy policy) and App Store Connect.

## Admin panel (`/admin`)
For the owner only: waitlist, users, prayers, Proof checks, circles and feed, reports, blocks, push health and an
activity log. It can send beta invites, ban and unban users, and close reports.

**The lock is in the database** (migration `0015_admin.sql`), not in the page. Every admin function needs all of:
1. the single account listed in `public.admins` (a unique index allows only one row);
2. an authenticator code (second factor) on top of the emailed code;
3. a live session: signing out, or closing the tab, ends access.

The page uses no service-role key. It never shows Period Pause (health) records, push endpoints or keys, or circle
invite codes. Banning signs the person out and blocks their reads and writes at once.

**Set up (once):**
1. Apply `supabase/migrations/0015_admin.sql`, then name the owner (SQL editor):
   `insert into public.admins (user_id) select id from auth.users where email = 'YOUR EMAIL';`
2. Supabase → Authentication → Multi-Factor: **TOTP** enabled (it is by default).
3. Open `/admin` **straight away**, sign in, and scan the QR code. Until you do, whoever can read your email could
   set up the authenticator first.
4. To send invites, add to Vercel: `IOS_INVITE_URL` (TestFlight public link) and/or `ANDROID_INVITE_URL` (Play
   testing opt-in link). `RESEND_API_KEY` is shared with the confirmation email. Play internal testing also needs each
   address in the tester list: tick people, then **Copy emails**.

Lost the authenticator? Supabase dashboard → Authentication → Users → your account → remove the factor, then repeat step 3.

## Tests
```
npm test        # vitest: email rendering and escaping, the join route (mocked network), privacy text in sync
npm run build
```
`lib/appPrivacy.ts` is a copy of the app's privacy text (`src/features/legal/content.ts`). The test fails when they
differ: change the app's file, then copy it over.

## See who's waiting (Supabase SQL editor)
```sql
select email, first_name, platform, city, country, referrals, created_at, confirmation_sent_at
from waitlist order by referrals / 3 desc, created_at, id;
```
Beta invite list (top 200, iPhone only):
```sql
select email, first_name from waitlist where platform = 'ios'
order by referrals / 3 desc, created_at, id limit 200;
```
People whose confirmation email didn't go out (for example, joined before emails were switched on):
```sql
select email, first_name, code from waitlist where confirmation_sent_at is null order by id;
```
