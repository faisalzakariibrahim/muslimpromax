-- Security hardening: the server, not the app, decides scores, streaks and
-- what a circle sees. See docs/SECURITY.md for the threat model and findings.
--
--   1. Least-privilege table grants (column-level where the app writes).
--   2. Prayer logs only through log_prayer(): validated date, time, status,
--      and Proof Mode "verified" only with a real passing verification.
--   3. Streak, longest streak and Noor score derived in SQL from the logs.
--   4. Period Pause can't be backdated or reopened to bridge missed days.
--   5. Circle feed posts checked against real data; no forged "prayed on
--      time", milestones, or arbitrary text.
--   6. Circles: 50-bit invite codes, rotation, join rate limit (10 failed
--      tries per hour), 50 members per circle, 20 circles per person.
--   7. Profile text limits.
--
-- Safe to run more than once.

-- ===========================================================================
-- 1. Grants. RLS is on everywhere, but table grants are the second wall.
--    Supabase grants ALL on new tables to anon and authenticated by default.
-- ===========================================================================

-- Nothing in the app reads or writes tables while signed out; the waitlist
-- goes through its SECURITY DEFINER functions.
revoke all on all tables in schema public from anon;

-- TRUNCATE ignores RLS; REFERENCES and TRIGGER are never needed by the app.
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Profiles: the derived numbers (noor_score, streaks), timezone (unused;
-- see user_timezones) and period_pause are not client-writable.
revoke insert, update, delete on public.profiles from authenticated;
grant insert (id, username, display_name, avatar_emoji, city, onboarded, mark_color) on public.profiles to authenticated;
grant update (username, display_name, avatar_emoji, city, onboarded, mark_color) on public.profiles to authenticated;

-- Prayer logs: read your own; write only through log_prayer().
revoke insert, update, delete on public.prayers from authenticated;
drop policy if exists "own prayers" on public.prayers;
drop policy if exists "read own prayers" on public.prayers;
create policy "read own prayers" on public.prayers for select to authenticated
  using (user_id = (select auth.uid()));

-- Pauses: start one, end one. Rules are in the trigger below.
revoke insert, update, delete on public.streak_pauses from authenticated;
grant insert (user_id, start_date, reason) on public.streak_pauses to authenticated;
grant update (end_date) on public.streak_pauses to authenticated;

-- Circles: create with a name; rename. The code is made by the server.
revoke insert, update, delete on public.circles from authenticated;
grant insert (name, owner_id) on public.circles to authenticated;
grant update (name) on public.circles to authenticated;

-- Membership: the owner's own first row only; joining is join_circle(),
-- leaving is leave_circle() (which also hands the circle on and tidies up).
revoke insert, update, delete on public.circle_members from authenticated;
grant insert (circle_id, user_id, role) on public.circle_members to authenticated;
drop policy if exists "members leave" on public.circle_members;
drop policy if exists "members join" on public.circle_members;
create policy "members join" on public.circle_members for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = (select auth.uid()))
  );
do $$ begin
  alter table public.circle_members add constraint circle_members_role_known check (role in ('owner', 'member'));
exception when duplicate_object then null; end $$;

-- Feed: insert only; created_at and id are the server's.
revoke insert, update, delete on public.circle_feed from authenticated;
grant insert (circle_id, user_id, kind, payload) on public.circle_feed to authenticated;

revoke insert, update on public.circle_reactions from authenticated;
grant insert (feed_id, circle_id, user_id, kind) on public.circle_reactions to authenticated;

-- Verifications are written only by the verify-prayer function (service role).
revoke insert, update, delete on public.verifications from authenticated;

revoke update on public.member_blocks from authenticated;

-- ===========================================================================
-- 2. Internal helpers. None of these are callable over the API.
-- ===========================================================================

-- The timezone log_prayer() last saw from each person's device. Kept apart
-- from profiles, which circle-mates can read: a timezone hints at location.
create table if not exists public.user_timezones (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  tz         text not null check (char_length(tz) <= 64),
  updated_at timestamptz not null default now()
);
alter table public.user_timezones enable row level security;
revoke all on public.user_timezones from public, anon, authenticated;

-- The person's calendar day.
create or replace function public.user_today(uid uuid)
returns date language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select t.tz from public.user_timezones t where t.user_id = uid), 'UTC'))::date;
$$;

-- Days some place on Earth calls today or yesterday (UTC-12 .. UTC+14).
create or replace function public.earliest_local_day()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Etc/GMT+12')::date - 1;
$$;
create or replace function public.latest_local_day()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Etc/GMT-14')::date;
$$;

-- Same rule as src/features/prayer/streak.ts: a day counts with >= 4 of 5
-- prayers (on time or late); paused days neither count nor break; today
-- never breaks while it's still in progress.
create or replace function public.compute_streak(uid uuid, today date, min_per_day int default 4)
returns int language plpgsql stable security definer set search_path = '' as $$
declare
  streak int := 0;
  d date := today;
  n int;
begin
  for i in 0..399 loop
    if exists (
      select 1 from public.streak_pauses z
      where z.user_id = uid and d >= z.start_date and (z.end_date is null or d <= z.end_date)
    ) then
      d := d - 1;
      continue;
    end if;
    select count(*) into n from public.prayers p
    where p.user_id = uid and p.local_date = d and p.status in ('on_time', 'late');
    if n >= min_per_day then
      streak := streak + 1;
    elsif i > 0 then
      exit;
    end if;
    d := d - 1;
  end loop;
  return streak;
end;
$$;

-- The shared part of src/features/companion/noor.ts: today's prayers and the
-- streak. Shield counters stay on the device (they never leave it), so the
-- app's own lantern can read a little different from the circle's number.
create or replace function public.compute_noor(uid uuid, today date, streak int)
returns int language sql stable security definer set search_path = '' as $$
  select greatest(0, least(100, round(
    50
    + 8 * count(*) filter (where p.status = 'on_time')
    + 3 * count(*) filter (where p.status = 'late')
    + least(coalesce(streak, 0), 30) * 0.5
  )))::int
  from public.prayers p
  where p.user_id = uid and p.local_date = today;
$$;

-- Writes the derived numbers onto the profile, where circle-mates read them.
create or replace function public.refresh_stats(uid uuid)
returns table (current_streak int, longest_streak int, noor_score int)
language plpgsql security definer set search_path = '' as $$
declare
  today date := public.user_today(uid);
  s int := public.compute_streak(uid, today);
begin
  return query
  update public.profiles p
     set current_streak = s,
         longest_streak = greatest(p.longest_streak, s),
         noor_score = public.compute_noor(uid, today, s)
   where p.id = uid
  returning p.current_streak, p.longest_streak, p.noor_score;
end;
$$;

create or replace function public.prayers_refresh_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_stats(new.user_id);
  return null;
end;
$$;
drop trigger if exists prayers_refresh_stats on public.prayers;
create trigger prayers_refresh_stats after insert or update on public.prayers
  for each row execute function public.prayers_refresh_stats();

revoke execute on function public.user_today(uuid) from public, anon, authenticated;
revoke execute on function public.earliest_local_day() from public, anon, authenticated;
revoke execute on function public.latest_local_day() from public, anon, authenticated;
revoke execute on function public.compute_streak(uuid, date, int) from public, anon, authenticated;
revoke execute on function public.compute_noor(uuid, date, int) from public, anon, authenticated;
revoke execute on function public.refresh_stats(uuid) from public, anon, authenticated;
revoke execute on function public.prayers_refresh_stats() from public, anon, authenticated;

-- ===========================================================================
-- 3. Logging a prayer.
-- ===========================================================================
alter table public.prayers add column if not exists server_received_at timestamptz;
update public.prayers set server_received_at = created_at where server_received_at is null;
alter table public.prayers alter column server_received_at set default now();
alter table public.prayers alter column server_received_at set not null;

create or replace function public.log_prayer(
  p_name public.prayer_name,
  p_status public.prayer_status,
  p_scheduled_at timestamptz,
  p_local_date date,
  p_method public.verify_method default 'honor',
  p_tz text default null
)
returns table (id uuid, status public.prayer_status, verified boolean, local_date date, current_streak int, noor_score int)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  tz text;
  today date;
  st public.prayer_status := p_status;
  prev public.prayers;
  saved public.prayers;
  proof uuid;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if p_name is null or p_status is null or p_scheduled_at is null or p_local_date is null then
    raise exception 'missing_field' using errcode = '22004';
  end if;
  if p_method = 'manual' then
    raise exception 'method_not_allowed' using errcode = '42501';
  end if;

  -- One log at a time per person, so the checks below can't be raced.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('log_prayer:' || uid::text, 0));

  -- The device's timezone, if it's a real one. Kept so streaks roll over at
  -- the person's midnight, not UTC's.
  select t.tz into tz from public.user_timezones t where t.user_id = uid;
  if p_tz is not null and length(p_tz) <= 64
     and exists (select 1 from pg_catalog.pg_timezone_names n where n.name = p_tz) then
    if tz is distinct from p_tz then
      insert into public.user_timezones as t (user_id, tz) values (uid, p_tz)
      on conflict (user_id) do update set tz = excluded.tz, updated_at = now();
    end if;
    tz := p_tz;
  end if;
  tz := coalesce(tz, 'UTC');
  today := (now() at time zone tz)::date;

  -- Today or yesterday only: no future days, no backfilling weeks.
  if p_local_date not in (today, today - 1) then
    raise exception 'date_out_of_range' using errcode = '22008';
  end if;
  -- The prayer must have started (5 min clock grace) and belong to that day.
  if p_scheduled_at > now() + interval '5 minutes'
     or (p_scheduled_at at time zone tz)::date not between p_local_date - 1 and p_local_date + 1 then
    raise exception 'time_out_of_range' using errcode = '22008';
  end if;
  -- "On time" means within 30 minutes of the start (2 min grace), by the
  -- server's clock. The start time itself still comes from the device.
  if st = 'on_time' and now() - p_scheduled_at > interval '32 minutes' then
    st := 'late';
  end if;

  select * into prev from public.prayers p
  where p.user_id = uid and p.name = p_name and p.local_date = p_local_date
  for update;

  -- Proof Mode counts only with a passing check from verify-prayer in the
  -- last 15 minutes, and each check vouches for one prayer.
  if p_method = 'proof_ai' and not coalesce(prev.verified, false) then
    select v.id into proof from public.verifications v
    where v.user_id = uid and v.passed and v.method = 'proof_ai'
      and v.created_at > now() - interval '15 minutes'
      and (v.prayer_id is null or v.prayer_id = prev.id)
    order by v.created_at desc
    limit 1
    for update;
  end if;

  if prev.id is null then
    insert into public.prayers as p
      (user_id, name, scheduled_at, prayed_at, status, verified, method, local_date, server_received_at)
    values
      (uid, p_name, p_scheduled_at, now(), st, proof is not null,
       case when proof is not null then 'proof_ai'::public.verify_method else 'honor'::public.verify_method end,
       p_local_date, now())
    returning * into saved;
  elsif proof is not null then
    -- A log is never rewritten: only an honor log upgraded to verified.
    update public.prayers p set verified = true, method = 'proof_ai'
    where p.id = prev.id
    returning * into saved;
  else
    saved := prev;
  end if;

  if proof is not null then
    update public.verifications v set prayer_id = saved.id where v.id = proof;
  end if;

  return query
  select saved.id, saved.status, saved.verified, saved.local_date, pr.current_streak, pr.noor_score
  from public.profiles pr where pr.id = uid;
end;
$$;
revoke execute on function public.log_prayer(public.prayer_name, public.prayer_status, timestamptz, date, public.verify_method, text) from public, anon;
grant execute on function public.log_prayer(public.prayer_name, public.prayer_status, timestamptz, date, public.verify_method, text) to authenticated;

-- The caller's own numbers, fresh (a streak can lapse without a new log).
create or replace function public.my_stats()
returns table (current_streak int, longest_streak int, noor_score int)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  return query select * from public.refresh_stats(uid);
end;
$$;
revoke execute on function public.my_stats() from public, anon;
grant execute on function public.my_stats() to authenticated;

-- ===========================================================================
-- 4. Period Pause rules: start today (or yesterday), at most one open, end
--    once, never reopen or move. Stops backdating a pause over missed days.
-- ===========================================================================
do $$ begin
  alter table public.streak_pauses add constraint streak_pauses_reason_short check (char_length(reason) <= 40);
exception when duplicate_object then null; end $$;

create or replace function public.streak_pauses_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    return new; -- server and dashboard
  end if;
  if tg_op = 'INSERT' then
    if new.start_date not between public.earliest_local_day() and public.latest_local_day()
       or new.end_date is not null then
      raise exception 'pause_out_of_range' using errcode = '22008';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pause:' || new.user_id::text, 0));
    if exists (select 1 from public.streak_pauses z where z.user_id = new.user_id and z.end_date is null) then
      raise exception 'pause_already_on' using errcode = '23505';
    end if;
  else
    if old.end_date is not null
       or new.end_date is null
       or new.end_date < old.start_date
       or new.end_date > public.latest_local_day() then
      raise exception 'pause_out_of_range' using errcode = '22008';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists streak_pauses_guard on public.streak_pauses;
create trigger streak_pauses_guard before insert or update on public.streak_pauses
  for each row execute function public.streak_pauses_guard();

create or replace function public.streak_pauses_refresh_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_stats(new.user_id);
  return null;
end;
$$;
drop trigger if exists streak_pauses_refresh_stats on public.streak_pauses;
create trigger streak_pauses_refresh_stats after insert or update on public.streak_pauses
  for each row execute function public.streak_pauses_refresh_stats();

revoke execute on function public.streak_pauses_guard() from public, anon, authenticated;
revoke execute on function public.streak_pauses_refresh_stats() from public, anon, authenticated;

-- ===========================================================================
-- 5. Circle feed: every post is checked against the database, and its payload
--    is rebuilt by the server so nothing else rides along.
-- ===========================================================================
create or replace function public.circle_feed_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  prayer text;
  logged public.prayers;
  days int;
  target text;
  msg text;
begin
  if uid is null then
    return new; -- server and dashboard
  end if;
  new.created_at := now();

  if jsonb_typeof(new.payload) is distinct from 'object' or octet_length(new.payload::text) > 512 then
    raise exception 'bad_payload' using errcode = '22023';
  end if;
  if (select count(*) from public.circle_feed f
      where f.user_id = uid and f.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too_many_posts' using errcode = '53400';
  end if;

  case new.kind
  when 'prayed_on_time', 'prayed_late' then
    prayer := new.payload->>'prayer';
    if prayer is null or prayer not in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha') then
      raise exception 'bad_payload' using errcode = '22023';
    end if;
    select * into logged from public.prayers p
    where p.user_id = uid and p.name = prayer::public.prayer_name
      and p.local_date >= public.user_today(uid) - 1
      and p.status = case when new.kind = 'prayed_on_time' then 'on_time'::public.prayer_status else 'late'::public.prayer_status end
    order by p.local_date desc
    limit 1;
    if logged.id is null then
      raise exception 'not_logged' using errcode = '42501';
    end if;
    if exists (select 1 from public.circle_feed f
               where f.circle_id = new.circle_id and f.user_id = uid and f.kind = new.kind
                 and f.payload->>'prayer' = prayer and f.created_at > now() - interval '18 hours') then
      raise exception 'already_shared' using errcode = '23505';
    end if;
    new.payload := jsonb_build_object('prayer', prayer, 'verified', logged.verified);

  when 'streak_milestone' then
    days := case when jsonb_typeof(new.payload->'days') = 'number' then (new.payload->>'days')::numeric::int end;
    if days is null or days < 1
       or days > (select greatest(r.longest_streak, r.current_streak) from public.refresh_stats(uid) r) then
      raise exception 'not_earned' using errcode = '42501';
    end if;
    if exists (select 1 from public.circle_feed f
               where f.circle_id = new.circle_id and f.user_id = uid and f.kind = 'streak_milestone'
                 and f.payload->>'days' = days::text and f.created_at > now() - interval '30 days') then
      raise exception 'already_shared' using errcode = '23505';
    end if;
    new.payload := jsonb_build_object('days', days);

  when 'join' then
    if exists (select 1 from public.circle_feed f
               where f.circle_id = new.circle_id and f.user_id = uid and f.kind = 'join'
                 and f.created_at > now() - interval '1 day') then
      raise exception 'already_shared' using errcode = '23505';
    end if;
    new.payload := '{}'::jsonb;

  when 'nudge' then
    -- Only a circle-mate's name as the app shows it, never free text.
    target := new.payload->>'to';
    if target is null or not exists (
      select 1 from public.circle_members m join public.profiles p on p.id = m.user_id
      where m.circle_id = new.circle_id and m.user_id <> uid
        and target = coalesce(p.display_name, p.username)
    ) then
      raise exception 'bad_payload' using errcode = '22023';
    end if;
    if (select count(*) from public.circle_feed f
        where f.circle_id = new.circle_id and f.user_id = uid and f.kind = 'nudge'
          and f.created_at > now() - interval '1 hour') >= 5 then
      raise exception 'too_many_posts' using errcode = '53400';
    end if;
    new.payload := jsonb_build_object('to', target);

  when 'dua_request' then
    msg := btrim(coalesce(new.payload->>'text', ''));
    if char_length(msg) > 140 or msg ~ '[[:cntrl:]\u200e\u200f\u202a-\u202e\u2066-\u2069]' then
      raise exception 'bad_payload' using errcode = '22023';
    end if;
    new.payload := case when msg = '' then '{}'::jsonb else jsonb_build_object('text', msg) end;

  else
    raise exception 'unknown_kind' using errcode = '22023';
  end case;
  return new;
end;
$$;
drop trigger if exists circle_feed_guard on public.circle_feed;
create trigger circle_feed_guard before insert on public.circle_feed
  for each row execute function public.circle_feed_guard();
revoke execute on function public.circle_feed_guard() from public, anon, authenticated;

-- Reactions: the server's clock.
create or replace function public.circle_reactions_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    new.created_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists circle_reactions_guard on public.circle_reactions;
create trigger circle_reactions_guard before insert on public.circle_reactions
  for each row execute function public.circle_reactions_guard();
revoke execute on function public.circle_reactions_guard() from public, anon, authenticated;

-- ===========================================================================
-- 6. Circles.
-- ===========================================================================

-- 10 characters from 32 unambiguous symbols (no 0/O, 1/I) = 50 bits.
-- Was 6 hex characters (24 bits, about 16.7 million codes).
create or replace function public.new_invite_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  -- pg_catalog.gen_random_uuid() is a v4 UUID from the strong RNG. Bytes 6
  -- and 8 carry version/variant bits; the ten used here are fully random.
  b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  i int;
  code text := '';
begin
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12] loop
    code := code || substr(a, (get_byte(b, i) & 31) + 1, 1);
  end loop;
  return code;
end;
$$;
revoke execute on function public.new_invite_code() from public, anon, authenticated;

do $$ begin
  alter table public.circles add constraint circles_name_length check (char_length(btrim(name)) between 1 and 60);
exception when duplicate_object then null; end $$;

alter table public.circles alter column invite_code drop default;

-- New circles: a server-made code, and at most 10 owned per person.
create or replace function public.circles_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  code text;
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null
       and (select count(*) from public.circles c where c.owner_id = new.owner_id) >= 10 then
      raise exception 'too_many_circles' using errcode = '53400';
    end if;
    loop
      code := public.new_invite_code();
      exit when not exists (select 1 from public.circles c where c.invite_code = code);
    end loop;
    new.invite_code := code;
  end if;
  new.name := btrim(new.name);
  return new;
end;
$$;
drop trigger if exists circles_guard on public.circles;
create trigger circles_guard before insert or update on public.circles
  for each row execute function public.circles_guard();
revoke execute on function public.circles_guard() from public, anon, authenticated;

-- Replace every old 6-character code (3 circles at the time of writing,
-- each with only its owner, so no outstanding invite is lost in practice).
update public.circles set invite_code = public.new_invite_code() where char_length(invite_code) <> 10;

-- At most 50 people in a circle and 20 circles per person.
create or replace function public.circle_members_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.circles c where c.id = new.circle_id for update;
  if (select count(*) from public.circle_members m where m.circle_id = new.circle_id) >= 50 then
    raise exception 'circle_full' using errcode = '53300';
  end if;
  if (select count(*) from public.circle_members m where m.user_id = new.user_id) >= 20 then
    raise exception 'too_many_circles' using errcode = '53400';
  end if;
  if (select auth.uid()) is not null then
    new.joined_at := now(); -- who inherits a circle goes by this
  end if;
  return new;
end;
$$;
drop trigger if exists circle_members_guard on public.circle_members;
create trigger circle_members_guard before insert on public.circle_members
  for each row execute function public.circle_members_guard();
revoke execute on function public.circle_members_guard() from public, anon, authenticated;

-- Failed and successful joins, for the rate limit. Server-only.
create table if not exists public.circle_join_attempts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  succeeded  boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists circle_join_attempts_user_created on public.circle_join_attempts (user_id, created_at desc);
alter table public.circle_join_attempts enable row level security;
revoke all on public.circle_join_attempts from public, anon, authenticated;

-- Returns the circle, or no rows for an unknown code. Not raising on a miss
-- keeps the failed attempt recorded (an exception would roll it back).
drop function if exists public.join_circle(text);
create function public.join_circle(code text)
returns setof public.circles language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  clean text := upper(regexp_replace(coalesce(code, ''), '\s', '', 'g'));
  c public.circles;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('join_circle:' || uid::text, 0));
  if (select count(*) from public.circle_join_attempts a
      where a.user_id = uid and not a.succeeded and a.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_attempts' using errcode = '53400', hint = 'Wait an hour, then try again.';
  end if;
  delete from public.circle_join_attempts a where a.user_id = uid and a.created_at < now() - interval '1 day';

  if clean ~ '^[A-Z0-9]{6,12}$' then
    select * into c from public.circles x where x.invite_code = clean;
  end if;
  if c.id is null then
    insert into public.circle_join_attempts (user_id, succeeded) values (uid, false);
    return;
  end if;

  insert into public.circle_members (circle_id, user_id, role)
  values (c.id, uid, 'member')
  on conflict (circle_id, user_id) do nothing;
  insert into public.circle_join_attempts (user_id, succeeded) values (uid, true);
  return next c;
end;
$$;
revoke execute on function public.join_circle(text) from public, anon;
grant execute on function public.join_circle(text) to authenticated;

-- The owner can replace a code that was shared too widely.
create or replace function public.rotate_invite_code(circle uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  code text;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.circles c where c.id = circle and c.owner_id = uid) then
    raise exception 'Not your circle' using errcode = '42501';
  end if;
  loop
    code := public.new_invite_code();
    exit when not exists (select 1 from public.circles c where c.invite_code = code);
  end loop;
  update public.circles c set invite_code = code where c.id = circle;
  return code;
end;
$$;
revoke execute on function public.rotate_invite_code(uuid) from public, anon;
grant execute on function public.rotate_invite_code(uuid) to authenticated;

-- Leaderboard with fresh numbers for every member (stored ones go stale
-- when someone stops opening the app). Members only.
create or replace function public.circle_leaderboard(circle uuid)
returns table (user_id uuid, username text, display_name text, avatar_emoji text, noor_score int, current_streak int)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.circle_members m where m.circle_id = circle and m.user_id = uid) then
    raise exception 'Not in this circle' using errcode = '42501';
  end if;
  return query
  select m.user_id, p.username, p.display_name, p.avatar_emoji,
         public.compute_noor(m.user_id, t.today, s.streak), s.streak
  from public.circle_members m
  join public.profiles p on p.id = m.user_id
  cross join lateral (select public.user_today(m.user_id) as today) t
  cross join lateral (select public.compute_streak(m.user_id, t.today) as streak) s
  where m.circle_id = circle
  order by 5 desc, 6 desc, p.username;
end;
$$;
revoke execute on function public.circle_leaderboard(uuid) from public, anon;
grant execute on function public.circle_leaderboard(uuid) to authenticated;

-- ===========================================================================
-- 7. Profile text: what circle-mates see. NOT VALID keeps old rows; every
--    new write is checked. Blocks control and bidi-override characters
--    (used to spoof names), not any script.
-- ===========================================================================
do $$ begin
  alter table public.profiles add constraint profiles_display_name_clean
    check (display_name is null or (char_length(display_name) <= 40
      and display_name !~ '[[:cntrl:]\u200e\u200f\u202a-\u202e\u2066-\u2069]')) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_username_clean
    check (char_length(username) between 3 and 30 and username ~ '^[A-Za-z0-9_.]+$') not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_city_short check (city is null or char_length(city) <= 80) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_avatar_short check (avatar_emoji is null or char_length(avatar_emoji) <= 8) not valid;
exception when duplicate_object then null; end $$;

-- Sign-up metadata is chosen by whoever signs up, so the new-profile trigger
-- keeps only what passes the rules above, and never fails a sign-up over a
-- taken or odd username (it falls back to muslim_xxxxxxxx).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uname text := new.raw_user_meta_data->>'username';
  dname text := left(btrim(new.raw_user_meta_data->>'display_name'), 40);
begin
  if uname is null or uname !~ '^[A-Za-z0-9_.]{3,30}$'
     or exists (select 1 from public.profiles p where p.username = uname) then
    uname := 'muslim_' || substr(new.id::text, 1, 8);
  end if;
  if dname = '' or dname ~ '[[:cntrl:]\u200e\u200f\u202a-\u202e\u2066-\u2069]' then
    dname := null;
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, uname, dname)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ===========================================================================
-- 8. Backfill the derived numbers from the logs.
-- ===========================================================================
do $$ begin perform public.refresh_stats(p.id) from public.profiles p; end $$;
