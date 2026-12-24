-- Waitlist: confirmation emails and a per-IP sign-up limit.
--
-- Both functions are for the waitlist website's server only (service_role).
-- Visitors (anon) and app users (authenticated) cannot call them.
-- Safe to run more than once.

-- 1. Confirmation email bookkeeping ---------------------------------------
-- Claims the right to send someone's confirmation email: sets
-- confirmation_sent_at once and returns true only for the first caller, so a
-- retry or a second server instance can never send it twice.
-- p_undo = true clears it again (used when the send itself failed), so the
-- column always tells the truth about who got the email.
create or replace function public.mark_waitlist_confirmation_sent(p_code text, p_undo boolean default false)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if p_undo then
    update public.waitlist w set confirmation_sent_at = null
    where w.code = v_code and w.confirmation_sent_at is not null;
    return found;
  end if;

  update public.waitlist w set confirmation_sent_at = now()
  where w.code = v_code and w.confirmation_sent_at is null;
  return found;
end;
$$;

revoke all on function public.mark_waitlist_confirmation_sent(text, boolean) from public, anon, authenticated;
grant execute on function public.mark_waitlist_confirmation_sent(text, boolean) to service_role;

-- 2. Per-IP sign-up limit --------------------------------------------------
-- One row per sign-up attempt through the website. Only a keyed SHA-256 hash
-- (HMAC) of the visitor's IP address is stored, never the address itself, and
-- rows are deleted after a day.
create table if not exists public.waitlist_ip_hits (
  id bigint generated always as identity primary key,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index if not exists waitlist_ip_hits_hash_time on public.waitlist_ip_hits (ip_hash, created_at desc);
create index if not exists waitlist_ip_hits_time on public.waitlist_ip_hits (created_at);

alter table public.waitlist_ip_hits enable row level security;
revoke all on public.waitlist_ip_hits from public, anon, authenticated;

-- Records one attempt for this IP hash and returns true if it is within the
-- limit (default: 5 per 10 minutes). Attempts over the limit are not recorded,
-- so a blocked visitor is free again once the window passes.
create or replace function public.waitlist_ip_allowed(
  p_ip_hash text,
  p_limit integer default 5,
  p_window_seconds integer default 600
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_hash text := lower(trim(coalesce(p_ip_hash, '')));
  v_limit integer := greatest(coalesce(p_limit, 5), 1);
  v_window interval := make_interval(secs => least(greatest(coalesce(p_window_seconds, 600), 1), 86400));
begin
  if v_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_ip_hash' using errcode = '22023';
  end if;

  -- Housekeeping: nothing older than a day is ever needed.
  delete from public.waitlist_ip_hits h where h.created_at < now() - interval '1 day';

  -- Serialise attempts from the same IP so parallel requests can't slip past.
  perform pg_advisory_xact_lock(hashtextextended('waitlist_ip:' || v_hash, 0));

  if (select count(*) from public.waitlist_ip_hits h
      where h.ip_hash = v_hash and h.created_at > now() - v_window) >= v_limit then
    return false;
  end if;

  insert into public.waitlist_ip_hits (ip_hash) values (v_hash);
  return true;
end;
$$;

revoke all on function public.waitlist_ip_allowed(text, integer, integer) from public, anon, authenticated;
grant execute on function public.waitlist_ip_allowed(text, integer, integer) to service_role;
