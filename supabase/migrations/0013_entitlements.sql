-- MuslimProMax Plus: the server's record of who is subscribed.
-- Written only by the revenuecat-webhook Edge Function (service role), read by
-- the owner (the app) and by server code through public.is_plus().

create table public.entitlements (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  is_plus         boolean not null default false,
  product_id      text,
  period_type     text not null default 'normal' check (period_type in ('trial', 'normal')),
  -- Access ends here. Null only for a grant with no end date.
  expires_at      timestamptz,
  updated_at      timestamptz not null default now(),
  -- The RevenueCat event that last changed this row. Older or repeated events are ignored.
  source_event_id text,
  source_event_at timestamptz
);

alter table public.entitlements enable row level security;
revoke all on public.entitlements from public, anon, authenticated;
grant select on public.entitlements to authenticated;
grant all on public.entitlements to service_role;

-- People can read their own row and nothing else. No client writes at all.
create policy entitlements_select_own on public.entitlements
  for select to authenticated using (user_id = (select auth.uid()));

-- Apply one webhook event. Returns false when the event is a replay, is older
-- than the one already applied, or names a user that no longer exists.
create function public.apply_entitlement_event(
  p_user uuid, p_is_plus boolean, p_product text, p_period text,
  p_expires timestamptz, p_event_id text, p_event_at timestamptz
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  applied boolean;
begin
  if p_user is null or p_event_id is null or p_event_at is null then
    raise exception 'user, event id and event time are required' using errcode = '22023';
  end if;
  insert into public.entitlements as e
    (user_id, is_plus, product_id, period_type, expires_at, updated_at, source_event_id, source_event_at)
  values
    (p_user, p_is_plus, p_product, coalesce(p_period, 'normal'), p_expires, now(), p_event_id, p_event_at)
  on conflict (user_id) do update set
    is_plus         = excluded.is_plus,
    product_id      = coalesce(excluded.product_id, e.product_id),
    period_type     = excluded.period_type,
    expires_at      = excluded.expires_at,
    updated_at      = now(),
    source_event_id = excluded.source_event_id,
    source_event_at = excluded.source_event_at
  where e.source_event_at is null
     or (excluded.source_event_at >= e.source_event_at
         and excluded.source_event_id is distinct from e.source_event_id)
  returning true into applied;
  return coalesce(applied, false);
exception when foreign_key_violation then
  return false;
end $$;

-- TRANSFER: a store purchase moved from one app account to another (for
-- example after "Restore purchases" while signed in as someone else). The
-- receiving accounts get the sending account's subscription; the senders lose it.
create function public.transfer_entitlement(
  p_from uuid[], p_to uuid[], p_event_id text, p_event_at timestamptz
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  src public.entitlements;
  target uuid;
  moved integer := 0;
begin
  select * into src from public.entitlements e
  where e.user_id = any (coalesce(p_from, '{}'))
  order by e.is_plus desc, e.expires_at desc nulls first
  limit 1;

  if found and src.is_plus then
    foreach target in array coalesce(p_to, '{}') loop
      if public.apply_entitlement_event(target, true, src.product_id, src.period_type, src.expires_at, p_event_id, p_event_at) then
        moved := moved + 1;
      end if;
    end loop;
  end if;

  foreach target in array coalesce(p_from, '{}') loop
    if not target = any (coalesce(p_to, '{}')) then
      perform public.apply_entitlement_event(target, false, null, 'normal', coalesce(src.expires_at, p_event_at), p_event_id, p_event_at);
    end if;
  end loop;
  return moved;
end $$;

revoke all on function public.apply_entitlement_event(uuid, boolean, text, text, timestamptz, text, timestamptz) from public, anon, authenticated;
revoke all on function public.transfer_entitlement(uuid[], uuid[], text, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_entitlement_event(uuid, boolean, text, text, timestamptz, text, timestamptz) to service_role;
grant execute on function public.transfer_entitlement(uuid[], uuid[], text, timestamptz) to service_role;

-- Is this person Plus right now? For server code (verify-prayer) and policies.
-- A signed-in person may only ask about themselves; the service role (and
-- trusted database sessions) may ask about anyone.
create function public.is_plus(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select e.is_plus and (e.expires_at is null or e.expires_at > now())
    from public.entitlements e
    where e.user_id = uid
      and (uid = (select auth.uid()) or current_setting('role') not in ('anon', 'authenticated'))
  ), false)
$$;

revoke all on function public.is_plus(uuid) from public, anon;
grant execute on function public.is_plus(uuid) to authenticated, service_role;
