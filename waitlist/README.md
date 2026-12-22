# MuslimProMax waitlist site

The pre-launch landing page: signup form, a personal "place in line" page, and referral links.
It's a Next.js app (`waitlist/` folder) meant for Vercel.

## How it works
- Sign-ups go to the `waitlist` table in Supabase (migration `supabase/migrations/0008_waitlist.sql`).
- The table is private. Visitors can only call two database functions:
  - `join_waitlist`: validates the email, ignores duplicates, and credits the friend who invited them;
  - `waitlist_status`: shows a person their own place in line, nothing about anyone else.
- Place in line: every 3 friends who join with your link moves you up a level; within a level, sign-up order.
- The top 200 (`EARLY_ACCESS` in `lib/supabase.ts`) are told they're in the beta group.
- Spam protection: a hidden honeypot field, input length limits, and a cap of 60 sign-ups a minute.

## Deploy on Vercel
1. New Project, import `faisalzakariibrahim/muslimpromax`, and set **Root Directory** to `waitlist`.
2. Optional environment variables: `NEXT_PUBLIC_SITE_URL` (your final domain, used in link previews).
   `SUPABASE_URL` and `SUPABASE_ANON_KEY` default to the MuslimProMax project.
3. Deploy.

## See who's waiting (Supabase SQL editor)
```sql
select email, first_name, platform, city, country, referrals, created_at
from waitlist order by referrals / 3 desc, created_at, id;
```
Beta invite list (top 200, iPhone only):
```sql
select email, first_name from waitlist where platform = 'ios'
order by referrals / 3 desc, created_at, id limit 200;
```

## Confirmation emails (once the domain is verified in Resend)
The `confirmation_sent_at` column is ready. Once the domain is set up, add the email
send in `app/api/join/route.ts` after a successful join, then set that column.
