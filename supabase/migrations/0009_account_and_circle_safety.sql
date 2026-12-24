-- Account deletion, leaving a circle, and reporting or hiding a member.

-- ---------------------------------------------------------------------------
-- 1. Period Pause is private. Circle members may read each other's profile row,
--    so the pause must never be written there; it lives in streak_pauses,
--    which only its owner can read.
-- ---------------------------------------------------------------------------
update public.profiles set period_pause = false where period_pause;
alter table public.profiles
  add constraint profiles_pause_stays_private check (period_pause = false);

-- ---------------------------------------------------------------------------
-- 2. Leaving. A circle outlives its owner: it passes to whoever has been in it
--    longest, and is removed only when nobody is left.
-- ---------------------------------------------------------------------------
create function public.remove_from_circle(c uuid, who uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  heir uuid;
  names text[];
begin
  perform 1 from public.circles where id = c for update;

  select m.user_id into heir from public.circle_members m
  where m.circle_id = c and m.user_id <> who
  order by m.joined_at, m.user_id limit 1;

  if heir is null then
    delete from public.circles where id = c;
    return;
  end if;

  -- Their posts and reactions, and nudges from others that carry their name.
  select array_remove(array[p.display_name, p.username], null) into names
  from public.profiles p where p.id = who;
  delete from public.circle_feed f
  where f.circle_id = c
    and (f.user_id = who or (f.kind = 'nudge' and f.payload->>'to' = any (names)));
  delete from public.circle_reactions r where r.circle_id = c and r.user_id = who;
  delete from public.circle_members m where m.circle_id = c and m.user_id = who;

  update public.circles set owner_id = heir where id = c and owner_id = who;
  if found then
    update public.circle_members set role = 'owner' where circle_id = c and user_id = heir;
  end if;
end;
$$;
-- Internal: it trusts its arguments, so only the functions below may call it.
revoke execute on function public.remove_from_circle(uuid, uuid) from public, anon, authenticated;

create function public.leave_circle(circle uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.circle_members m where m.circle_id = circle and m.user_id = uid) then
    return; -- already out
  end if;
  perform public.remove_from_circle(circle, uid);
end;
$$;
revoke execute on function public.leave_circle(uuid) from public, anon;
grant execute on function public.leave_circle(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Deleting your own account. Takes no argument, so it can only ever delete
--    the caller. Everything keyed to the user goes with it (on delete cascade).
-- ---------------------------------------------------------------------------
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  c uuid;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  for c in
    select m.circle_id from public.circle_members m where m.user_id = uid
    union
    select o.id from public.circles o where o.owner_id = uid
    order by 1
  loop
    perform public.remove_from_circle(c, uid);
  end loop;
  delete from auth.users where id = uid;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Reports: written through report_member(), read only by us (dashboard).
-- ---------------------------------------------------------------------------
create table public.member_reports (
  id            bigint generated always as identity primary key,
  reporter_id   uuid references public.profiles(id) on delete set null,
  reported_id   uuid not null references public.profiles(id) on delete cascade,
  reported_name text,            -- as it was shown when reported
  circle_id     uuid references public.circles(id) on delete set null,
  circle_name   text,
  reason        text not null check (reason in ('name', 'harassment', 'impersonation', 'other')),
  note          text check (length(note) <= 500),
  created_at    timestamptz not null default now(),
  handled_at    timestamptz      -- set by hand once dealt with
);
create index on public.member_reports (reporter_id, created_at desc);
create index on public.member_reports (reported_id);
create index on public.member_reports (circle_id);
alter table public.member_reports enable row level security;
revoke all on public.member_reports from anon, authenticated;

create function public.report_member(circle uuid, member uuid, reason text, note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if member = uid
     or not exists (select 1 from public.circle_members m where m.circle_id = circle and m.user_id = uid)
     or not exists (select 1 from public.circle_members m where m.circle_id = circle and m.user_id = member) then
    raise exception 'Not in this circle' using errcode = '42501';
  end if;
  if (select count(*) from public.member_reports r
      where r.reporter_id = uid and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many reports today' using errcode = '53400';
  end if;
  insert into public.member_reports (reporter_id, reported_id, reported_name, circle_id, circle_name, reason, note)
  select uid, member, coalesce(p.display_name, p.username), circle, c.name,
         report_member.reason, nullif(left(trim(report_member.note), 500), '')
  from public.profiles p, public.circles c
  where p.id = member and c.id = circle;
end;
$$;
revoke execute on function public.report_member(uuid, uuid, text, text) from public, anon;
grant execute on function public.report_member(uuid, uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Hiding someone: a private list, seen and changed only by its owner.
-- ---------------------------------------------------------------------------
create table public.member_blocks (
  blocker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index on public.member_blocks (blocked_id);
alter table public.member_blocks enable row level security;
revoke all on public.member_blocks from anon, authenticated;
grant select, insert, delete on public.member_blocks to authenticated;
create policy "own blocks" on public.member_blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));
