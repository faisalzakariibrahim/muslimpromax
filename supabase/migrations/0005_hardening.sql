-- Hardening pass from the Supabase security/performance advisors, plus two
-- functional fixes found while applying the schema to a fresh project.

-- ---------------------------------------------------------------------------
-- 1. Live circle feed: the app subscribes to circle_feed inserts.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.circle_feed;

-- ---------------------------------------------------------------------------
-- 2. SECURITY DEFINER functions: pin search_path, limit who can call them.
-- ---------------------------------------------------------------------------
alter function public.is_circle_member(uuid) set search_path = '';
alter function public.handle_new_user() set search_path = '';

-- Trigger-only; never callable over the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- Used inside RLS policies, which run as the signed-in user.
revoke execute on function public.is_circle_member(uuid) from public, anon;
grant execute on function public.is_circle_member(uuid) to authenticated;

-- Do the current user and `other` share any circle?
create or replace function public.shares_circle(other uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1
    from public.circle_members a
    join public.circle_members b on b.circle_id = a.circle_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;
revoke execute on function public.shares_circle(uuid) from public, anon;
grant execute on function public.shares_circle(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Joining by invite code. Non-members can't read circles (by design), so
--    the client can't look a circle up by code. This validates the code and
--    adds the caller as a plain member, server-side.
-- ---------------------------------------------------------------------------
create or replace function public.join_circle(code text)
returns public.circles language plpgsql security definer set search_path = '' as $$
declare
  c public.circles;
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  select * into c from public.circles where invite_code = upper(trim(code));
  if not found then
    raise exception 'Circle not found' using errcode = 'P0002';
  end if;
  insert into public.circle_members (circle_id, user_id, role)
  values (c.id, uid, 'member')
  on conflict (circle_id, user_id) do nothing;
  return c;
end;
$$;
revoke execute on function public.join_circle(text) from public, anon;
grant execute on function public.join_circle(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Policies: wrap auth.uid() in a subquery (evaluated once, not per row)
--    and close the gaps below.
-- ---------------------------------------------------------------------------

-- Profiles: you, and people you share a circle with. Was: every signed-in user.
drop policy "profiles read"   on public.profiles;
drop policy "profiles insert" on public.profiles;
drop policy "profiles update" on public.profiles;
create policy "profiles read"   on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_circle(id));
create policy "profiles insert" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy "own prayers"       on public.prayers;
drop policy "own pauses"        on public.streak_pauses;
drop policy "own verifications" on public.verifications;
create policy "own prayers"       on public.prayers       for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own pauses"        on public.streak_pauses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own verifications" on public.verifications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy "circles read"   on public.circles;
drop policy "circles insert" on public.circles;
drop policy "circles update" on public.circles;
create policy "circles read"   on public.circles for select to authenticated
  using (public.is_circle_member(id) or owner_id = (select auth.uid()));
create policy "circles insert" on public.circles for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "circles update" on public.circles for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Membership: direct inserts are only the owner adding themselves to their
-- own new circle. Everyone else joins through join_circle(). Was: anyone could
-- add themselves to any circle id, with any role (including 'owner').
drop policy "members join"  on public.circle_members;
drop policy "members leave" on public.circle_members;
create policy "members join"  on public.circle_members for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = (select auth.uid()))
  );
create policy "members leave" on public.circle_members for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy "feed write" on public.circle_feed;
create policy "feed write" on public.circle_feed for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_circle_member(circle_id));

drop policy "reactions add"    on public.circle_reactions;
drop policy "reactions remove" on public.circle_reactions;
create policy "reactions add" on public.circle_reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_circle_member(circle_id)
    and not exists (select 1 from public.circle_feed f where f.id = feed_id and f.user_id = (select auth.uid()))
  );
create policy "reactions remove" on public.circle_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. Indexes for foreign keys (cascading deletes and joins).
-- ---------------------------------------------------------------------------
create index if not exists circle_feed_user_id_idx           on public.circle_feed (user_id);
create index if not exists circle_reactions_feed_circle_idx  on public.circle_reactions (feed_id, circle_id);
create index if not exists circle_reactions_user_id_idx      on public.circle_reactions (user_id);
create index if not exists circles_owner_id_idx              on public.circles (owner_id);
create index if not exists verifications_prayer_id_idx       on public.verifications (prayer_id);
create index if not exists verifications_user_id_idx         on public.verifications (user_id);
