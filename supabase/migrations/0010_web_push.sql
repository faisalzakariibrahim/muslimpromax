-- Prayer alerts for the website when it is closed.
-- A browser saves its notification address and the times of its coming alerts.
-- Not saved: location, the person's name, or which prayer a time belongs to.

create table public.push_devices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  updated_at timestamptz not null default now()
);
create index push_devices_user on public.push_devices (user_id, updated_at desc);

create table public.push_alerts (
  device_id uuid not null references public.push_devices (id) on delete cascade,
  at        timestamptz not null,
  primary key (device_id, at)
);
create index push_alerts_at on public.push_alerts (at);

-- The server's own signing keys: one row, made by the prayer-push function.
create table public.push_keys (
  id          boolean primary key default true check (id),
  public_key  text not null,
  private_jwk jsonb not null
);

-- Only the functions below and the server touch these tables.
alter table public.push_devices enable row level security;
alter table public.push_alerts enable row level security;
alter table public.push_keys enable row level security;
revoke all on public.push_devices, public.push_alerts, public.push_keys from public, anon, authenticated;

-- Replaces this browser's coming alerts. An empty list keeps it quiet.
create function public.save_push_alerts(endpoint text, alerts timestamptz[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  device uuid;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  -- Only real browser push services, so the server can't be sent elsewhere.
  if length(save_push_alerts.endpoint) > 1000 or save_push_alerts.endpoint !~
     '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then
    raise exception 'Unknown push service' using errcode = '22023';
  end if;
  if coalesce(cardinality(alerts), 0) > 320 then
    raise exception 'Too many alerts' using errcode = '22023';
  end if;

  insert into public.push_devices as d (user_id, endpoint) values (uid, save_push_alerts.endpoint)
  on conflict on constraint push_devices_endpoint_key do update set user_id = uid, updated_at = now()
  returning d.id into device;

  delete from public.push_alerts a where a.device_id = device;
  insert into public.push_alerts (device_id, at)
  select distinct device, t from unnest(alerts) t
  where t > now() and t < now() + interval '35 days';

  -- Five browsers each is plenty; the longest unused goes first.
  delete from public.push_devices d where d.id in (
    select x.id from public.push_devices x where x.user_id = uid order by x.updated_at desc, x.id offset 5
  );
end;
$$;
revoke execute on function public.save_push_alerts(text, timestamptz[]) from public, anon;
grant execute on function public.save_push_alerts(text, timestamptz[]) to authenticated;

create function public.remove_push_device(endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_devices d where d.endpoint = remove_push_device.endpoint and d.user_id = (select auth.uid());
$$;
revoke execute on function public.remove_push_device(text) from public, anon;
grant execute on function public.remove_push_device(text) to authenticated;

-- Hands over what is due and removes it in one step, so nothing is sent twice.
-- Anything over ten minutes late is dropped.
create function public.take_due_push()
returns table (device_id uuid, endpoint text) language sql security definer set search_path = '' as $$
  with due as (
    delete from public.push_alerts a where a.at <= now() returning a.device_id, a.at
  )
  select distinct d.id, d.endpoint from due join public.push_devices d on d.id = due.device_id
  where due.at > now() - interval '10 minutes';
$$;
revoke execute on function public.take_due_push() from public, anon, authenticated;
grant execute on function public.take_due_push() to service_role;
