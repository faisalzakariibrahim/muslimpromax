-- Waitlist: entries can only be looked up by the website's server.
--
-- Before: anyone with the public key could call join_waitlist with someone
-- else's email and get back that person's personal code, then call
-- waitlist_status(code) to see their first name and place in line.
--
-- Now:
--   * join_waitlist and waitlist_status run only for the service role (the
--     waitlist website's server). The site never shows the code of an email
--     that is already on the list; it emails that person their link instead,
--     at most once a day (mark_waitlist_link_resent).
--   * New personal codes are 12 characters (48 bits) instead of 8; existing
--     codes keep working.
--
-- Safe to run more than once.

alter table public.waitlist add column if not exists link_resent_at timestamptz;

-- Claims the right to email someone their link again: true at most once per
-- 24 hours per person. p_undo = true releases a claim when the send failed.
create or replace function public.mark_waitlist_link_resent(p_code text, p_undo boolean default false)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if p_undo then
    update public.waitlist w set link_resent_at = null
    where w.code = v_code and w.link_resent_at is not null;
    return found;
  end if;

  update public.waitlist w set link_resent_at = now()
  where w.code = v_code
    and (w.link_resent_at is null or w.link_resent_at < now() - interval '24 hours');
  return found;
end;
$$;

revoke all on function public.mark_waitlist_link_resent(text, boolean) from public, anon, authenticated;
grant execute on function public.mark_waitlist_link_resent(text, boolean) to service_role;

-- Same as 0008, except new codes are 12 characters.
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
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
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

revoke all on function public.join_waitlist(text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.waitlist_status(text) from public, anon, authenticated;
grant execute on function public.join_waitlist(text, text, text, text, text, text) to service_role;
grant execute on function public.waitlist_status(text) to service_role;
