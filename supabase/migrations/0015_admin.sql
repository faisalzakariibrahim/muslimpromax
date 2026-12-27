-- Owner-only admin panel (muslimpromax.app/admin).
--
-- The lock is here, not in the web page. Every admin_* function starts with
-- require_admin(), which passes only when the caller
--   1. is the one account in public.admins (a unique index allows one row),
--   2. signed in with a second factor (JWT aal2), and
--   3. still has a live session (signing out ends access at once).
-- The page holds no secret: a bug in it can't read anything the database won't
-- give that account.
--
-- Left out on purpose: Period Pause records and the period_pause flag (health
-- data), push endpoints and keys, and voice/timezone rows.
--
-- The owner row is added by hand, not in this file (it is live data):
--   insert into public.admins (user_id) select id from auth.users where email = '...';
--
-- Safe to run more than once.

create table if not exists public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
create unique index if not exists admins_only_one on public.admins ((true));
alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated;

create table if not exists public.admin_audit (
  id       bigint generated always as identity primary key,
  admin_id uuid not null,
  action   text not null,
  target   text,
  detail   jsonb not null default '{}'::jsonb,
  at       timestamptz not null default now()
);
create index if not exists admin_audit_at on public.admin_audit (at desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from public, anon, authenticated;

-- ---------------------------------------------------------------- the lock

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
     and exists (
       select 1 from auth.sessions s
       where s.user_id = (select auth.uid())
         and s.id::text = (select auth.jwt()) ->> 'session_id'
     );
$$;

create or replace function public.require_admin()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.require_admin() from public, anon, authenticated;

-- Tells the page which screen to show. A caller learns only about themselves.
create or replace function public.admin_whoami()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'owner', exists (select 1 from public.admins a where a.user_id = (select auth.uid())),
    'ready', public.is_admin()
  );
$$;

create or replace function public.admin_log(p_action text, p_target text, p_detail jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.admin_audit (admin_id, action, target, detail)
  values ((select auth.uid()), p_action, p_target, coalesce(p_detail, '{}'::jsonb));
$$;
revoke all on function public.admin_log(text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------- bans

-- A ban must bite now, not when the access token runs out (up to an hour).
create or replace function public.is_banned()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.banned_until is not null and u.banned_until > now()
  );
$$;
revoke all on function public.is_banned() from public, anon;
grant execute on function public.is_banned() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'prayers', 'circles', 'circle_members', 'circle_feed', 'circle_reactions'] loop
    execute format('drop policy if exists "not banned" on public.%I', t);
    execute format('create policy "not banned" on public.%I as restrictive for all to authenticated
      using (not (select public.is_banned())) with check (not (select public.is_banned()))', t);
  end loop;
end $$;

-- log_prayer() and join_circle() run as the owner of the tables and skip RLS.
create or replace function public.refuse_banned()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and public.is_banned() then
    raise exception 'banned' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.refuse_banned() from public, anon, authenticated;
drop trigger if exists refuse_banned on public.prayers;
create trigger refuse_banned before insert or update on public.prayers
  for each row execute function public.refuse_banned();
drop trigger if exists refuse_banned on public.circle_members;
create trigger refuse_banned before insert on public.circle_members
  for each row execute function public.refuse_banned();

create or replace function public.admin_ban_user(p_user uuid, p_days int default null, p_reason text default null)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_admin();
  until_at timestamptz;
begin
  if p_user = me then
    raise exception 'cannot_ban_self' using errcode = '22023';
  end if;
  if p_days is not null and (p_days < 1 or p_days > 3650) then
    raise exception 'bad_days' using errcode = '22023';
  end if;
  until_at := now() + make_interval(days => coalesce(p_days, 36500));
  update auth.users u set banned_until = until_at where u.id = p_user;
  if not found then
    raise exception 'no_such_user' using errcode = 'P0002';
  end if;
  delete from auth.sessions s where s.user_id = p_user;
  perform public.admin_log('ban', p_user::text,
    jsonb_build_object('days', p_days, 'reason', left(coalesce(p_reason, ''), 300)));
  return until_at;
end;
$$;

create or replace function public.admin_unban_user(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update auth.users u set banned_until = null where u.id = p_user;
  if not found then
    raise exception 'no_such_user' using errcode = 'P0002';
  end if;
  perform public.admin_log('unban', p_user::text);
end;
$$;

-- ---------------------------------------------------------------- waitlist

-- Marks people as invited and returns who to email. Already invited people are
-- skipped, so a double click can't email anyone twice.
create or replace function public.admin_claim_invites(p_ids bigint[])
returns table (id bigint, email text, first_name text, platform text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if coalesce(cardinality(p_ids), 0) not between 1 and 50 then
    raise exception 'pick_1_to_50' using errcode = '22023';
  end if;
  perform public.admin_log('invite', null, jsonb_build_object('ids', to_jsonb(p_ids)));
  return query
  update public.waitlist w set beta_invited_at = now()
  where w.id = any (p_ids) and w.beta_invited_at is null
  returning w.id, w.email, w.first_name, w.platform;
end;
$$;

-- Releases the claim for people whose email failed to send.
create or replace function public.admin_undo_invites(p_ids bigint[])
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.require_admin();
  update public.waitlist w set beta_invited_at = null
  where w.id = any (p_ids) and w.beta_invited_at > now() - interval '10 minutes';
  get diagnostics n = row_count;
  perform public.admin_log('invite_undo', null, jsonb_build_object('ids', to_jsonb(p_ids)));
  return n;
end;
$$;

-- ---------------------------------------------------------------- reports

create or replace function public.admin_handle_report(p_id bigint, p_handled boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.member_reports r set handled_at = case when p_handled then now() end where r.id = p_id;
  if not found then
    raise exception 'no_such_report' using errcode = 'P0002';
  end if;
  perform public.admin_log(case when p_handled then 'report_handled' else 'report_reopened' end, p_id::text);
end;
$$;

-- ---------------------------------------------------------------- reading
-- Lists return {total, rows}. Search matches plain text, not patterns.

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'users',            (select count(*) from auth.users),
    'users_7d',         (select count(*) from auth.users u where u.created_at > now() - interval '7 days'),
    'active_7d',        (select count(distinct p.user_id) from public.prayers p where p.server_received_at > now() - interval '7 days'),
    'banned',           (select count(*) from auth.users u where u.banned_until > now()),
    'plus',             (select count(*) from public.entitlements e where e.is_plus and (e.expires_at is null or e.expires_at > now())),
    'waitlist',         (select count(*) from public.waitlist),
    'waitlist_invited', (select count(*) from public.waitlist w where w.beta_invited_at is not null),
    'prayers_24h',      (select count(*) from public.prayers p where p.server_received_at > now() - interval '24 hours'),
    'verified_24h',     (select count(*) from public.verifications v where v.passed and v.created_at > now() - interval '24 hours'),
    'failed_24h',       (select count(*) from public.verifications v where not v.passed and v.created_at > now() - interval '24 hours'),
    'circles',          (select count(*) from public.circles),
    'open_reports',     (select count(*) from public.member_reports r where r.handled_at is null),
    'push_devices',     (select count(*) from public.push_devices),
    'push_overdue',     (select count(*) from public.push_alerts a where a.at < now() - interval '5 minutes'),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day,
        'on_time', (select count(*) from public.prayers p where p.local_date = d.day and p.status = 'on_time'),
        'late',    (select count(*) from public.prayers p where p.local_date = d.day and p.status = 'late')
      ) order by d.day), '[]'::jsonb)
      from (select generate_series(current_date - 13, current_date, interval '1 day')::date as day) d
    )
  );
end;
$$;

create or replace function public.admin_waitlist(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with ranked as (
      select w.*, row_number() over (order by (w.referrals / 3) desc, w.created_at, w.id) as place from public.waitlist w
    ), hit as (
      select * from ranked r
      where q = '' or position(q in lower(concat_ws(' ', r.email, r.first_name, r.city, r.country, r.platform))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.place) from (
        select h.id, h.place, h.email, h.first_name, h.platform, h.city, h.country, h.referrals,
               h.created_at, h.confirmation_sent_at, h.beta_invited_at
        from hit h order by h.place limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

create or replace function public.admin_users(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select u.id, u.email, u.created_at, u.last_sign_in_at,
             case when u.banned_until > now() then u.banned_until end as banned_until,
             p.username, p.display_name, p.city, p.noor_score, p.current_streak, p.longest_streak, p.onboarded
      from auth.users u left join public.profiles p on p.id = u.id
      where q = '' or u.id::text = q
         or position(q in lower(concat_ws(' ', u.email, p.username, p.display_name, p.city))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select h.*,
          (select count(*) from public.prayers y where y.user_id = h.id) as prayers,
          (select max(y.server_received_at) from public.prayers y where y.user_id = h.id) as last_prayer_at,
          (select count(*) from public.circle_members m where m.user_id = h.id) as circles,
          (select count(*) from public.member_reports r where r.reported_id = h.id) as reports,
          (select count(*) from public.member_blocks b where b.blocked_id = h.id) as blocked_by,
          coalesce((select e.is_plus and (e.expires_at is null or e.expires_at > now()) from public.entitlements e where e.user_id = h.id), false) as is_plus,
          h.id = (select auth.uid()) as is_me
        from hit h order by h.created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

create or replace function public.admin_prayers(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select y.id, y.user_id, coalesce(p.display_name, p.username) as who, y.name, y.status, y.verified, y.method,
             y.local_date, y.scheduled_at, y.prayed_at, y.server_received_at
      from public.prayers y left join public.profiles p on p.id = y.user_id
      where q = '' or y.user_id::text = q
         or position(q in lower(concat_ws(' ', p.username, p.display_name, y.name::text, y.status::text))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.server_received_at desc) from (
        select * from hit order by server_received_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

create or replace function public.admin_verifications(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select v.id, v.user_id, coalesce(p.display_name, p.username) as who, v.passed, round(v.confidence::numeric, 2) as confidence,
             v.model, y.name as prayer, v.created_at
      from public.verifications v
      left join public.profiles p on p.id = v.user_id
      left join public.prayers y on y.id = v.prayer_id
      where q = '' or v.user_id::text = q
         or position(q in lower(concat_ws(' ', p.username, p.display_name, case when v.passed then 'passed' else 'failed' end))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select * from hit order by created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

-- Invite codes are left out: seeing one would be a way into a private circle.
create or replace function public.admin_circles(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select c.id, c.name, c.owner_id, coalesce(p.display_name, p.username) as owner, c.created_at
      from public.circles c left join public.profiles p on p.id = c.owner_id
      where q = '' or position(q in lower(concat_ws(' ', c.name, p.username, p.display_name))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select h.*,
          (select count(*) from public.circle_members m where m.circle_id = h.id) as members,
          (select count(*) from public.circle_feed f where f.circle_id = h.id) as posts,
          (select max(f.created_at) from public.circle_feed f where f.circle_id = h.id) as last_post_at
        from hit h order by h.created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

create or replace function public.admin_feed(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select f.id, f.user_id, coalesce(p.display_name, p.username) as who, c.name as circle, f.kind, f.payload, f.created_at
      from public.circle_feed f
      left join public.profiles p on p.id = f.user_id
      left join public.circles c on c.id = f.circle_id
      where q = '' or f.user_id::text = q
         or position(q in lower(concat_ws(' ', p.username, p.display_name, c.name, f.kind, f.payload::text))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select * from hit order by created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

create or replace function public.admin_reports(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select r.id, r.reporter_id, coalesce(a.display_name, a.username) as reporter,
             r.reported_id, coalesce(b.display_name, b.username, r.reported_name) as reported,
             r.circle_name, r.reason, r.note, r.created_at, r.handled_at,
             exists (select 1 from auth.users u where u.id = r.reported_id and u.banned_until > now()) as reported_banned
      from public.member_reports r
      left join public.profiles a on a.id = r.reporter_id
      left join public.profiles b on b.id = r.reported_id
      where q = '' or position(q in lower(concat_ws(' ', a.username, a.display_name, b.username, b.display_name, r.reported_name, r.circle_name, r.reason, r.note))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by (x.handled_at is not null), x.created_at desc) from (
        select * from hit order by (handled_at is not null), created_at desc
        limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

create or replace function public.admin_blocks(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select m.blocker_id, coalesce(a.display_name, a.username) as blocker,
             m.blocked_id, coalesce(b.display_name, b.username) as blocked, m.created_at
      from public.member_blocks m
      left join public.profiles a on a.id = m.blocker_id
      left join public.profiles b on b.id = m.blocked_id
      where q = '' or position(q in lower(concat_ws(' ', a.username, a.display_name, b.username, b.display_name))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select * from hit order by created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

-- Push health: the service each browser uses and its queue, never the endpoint.
create or replace function public.admin_push(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select d.id, coalesce(p.display_name, p.username) as who,
             split_part(split_part(d.endpoint, '://', 2), '/', 1) as service, d.updated_at,
             (select count(*) from public.push_alerts a where a.device_id = d.id and a.at >= now()) as queued,
             (select min(a.at) from public.push_alerts a where a.device_id = d.id and a.at >= now()) as next_at,
             (select count(*) from public.push_alerts a where a.device_id = d.id and a.at < now() - interval '5 minutes') as overdue
      from public.push_devices d left join public.profiles p on p.id = d.user_id
      where q = '' or position(q in lower(concat_ws(' ', p.username, p.display_name, d.endpoint))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.overdue desc, x.updated_at desc) from (
        select * from hit order by overdue desc, updated_at desc
        limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

create or replace function public.admin_audit_log(p_search text default '', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (
    with hit as (
      select l.id, l.action, l.target, l.detail, l.at from public.admin_audit l
      where q = '' or position(q in lower(concat_ws(' ', l.action, l.target, l.detail::text))) > 0
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.id desc) from (
        select * from hit order by id desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
      ) x), '[]'::jsonb))
  );
end;
$$;

-- ---------------------------------------------------------------- grants
-- Signed-in people may call these; require_admin() turns away everyone but the owner.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'admin_whoami', 'admin_ban_user', 'admin_unban_user', 'admin_claim_invites', 'admin_undo_invites',
      'admin_handle_report', 'admin_overview', 'admin_waitlist', 'admin_users', 'admin_prayers',
      'admin_verifications', 'admin_circles', 'admin_feed', 'admin_reports', 'admin_blocks', 'admin_push', 'admin_audit_log')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
