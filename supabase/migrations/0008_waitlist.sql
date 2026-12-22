-- Pre-launch waitlist with referral boost.
-- The table is private: the public can only call join_waitlist() and
-- waitlist_status(), which never return anyone else's details.

create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  first_name text,
  platform text check (platform in ('ios', 'android', 'other')),
  city text,
  country text,
  code text not null unique,                       -- personal referral / status code
  referred_by text references public.waitlist (code) on delete set null,
  referrals integer not null default 0,
  created_at timestamptz not null default now(),
  confirmation_sent_at timestamptz,                -- set once confirmation emails are on
  beta_invited_at timestamptz                      -- set when sent a TestFlight invite
);
create unique index if not exists waitlist_email_lower on public.waitlist (lower(email));
create index if not exists waitlist_rank on public.waitlist ((referrals / 3) desc, created_at, id);
create index if not exists waitlist_referred_by on public.waitlist (referred_by);

alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;

-- Place in line: every 3 friends who join move you up a tier; ties keep sign-up order.
create or replace function public.waitlist_position(p_id bigint)
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer + 1
  from public.waitlist w, public.waitlist me
  where me.id = p_id
    and ((w.referrals / 3) > (me.referrals / 3)
         or ((w.referrals / 3) = (me.referrals / 3) and (w.created_at, w.id) < (me.created_at, me.id)));
$$;
revoke all on function public.waitlist_position(bigint) from public, anon, authenticated;

create or replace function public.join_waitlist(
  p_email text,
  p_first_name text default null,
  p_platform text default null,
  p_city text default null,
  p_country text default null,
  p_ref text default null
)
returns table (code text, "position" integer, referrals integer, total integer, already_joined boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_row public.waitlist;
  v_ref text := upper(nullif(trim(coalesce(p_ref, '')), ''));
  v_code text;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'invalid_email' using errcode = '22023';
  end if;

  -- Crude flood guard: at most 60 new sign-ups a minute across everyone.
  if (select count(*) from public.waitlist w where w.created_at > now() - interval '1 minute') >= 60 then
    raise exception 'busy' using errcode = '53400';
  end if;

  select * into v_row from public.waitlist w where lower(w.email) = v_email;
  if found then
    return query select v_row.code, public.waitlist_position(v_row.id), v_row.referrals,
      (select count(*)::integer from public.waitlist), true;
    return;
  end if;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.waitlist w where w.code = v_code);
  end loop;

  if v_ref is not null and not exists (select 1 from public.waitlist w where w.code = v_ref) then
    v_ref := null;
  end if;

  insert into public.waitlist (email, first_name, platform, city, country, code, referred_by)
  values (
    v_email,
    nullif(left(trim(coalesce(p_first_name, '')), 40), ''),
    case when p_platform in ('ios', 'android', 'other') then p_platform end,
    nullif(left(trim(coalesce(p_city, '')), 80), ''),
    nullif(left(trim(coalesce(p_country, '')), 80), ''),
    v_code,
    v_ref
  )
  returning * into v_row;

  if v_ref is not null then
    update public.waitlist w set referrals = w.referrals + 1 where w.code = v_ref;
  end if;

  return query select v_row.code, public.waitlist_position(v_row.id), v_row.referrals,
    (select count(*)::integer from public.waitlist), false;
end;
$$;

-- Status by personal code: own place in line only, never other people's details.
create or replace function public.waitlist_status(p_code text)
returns table (first_name text, "position" integer, referrals integer, total integer)
language sql stable security definer set search_path = ''
as $$
  select w.first_name, public.waitlist_position(w.id), w.referrals,
    (select count(*)::integer from public.waitlist)
  from public.waitlist w
  where w.code = upper(trim(p_code));
$$;

revoke all on function public.join_waitlist(text, text, text, text, text, text) from public;
revoke all on function public.waitlist_status(text) from public;
grant execute on function public.join_waitlist(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.waitlist_status(text) to anon, authenticated;
