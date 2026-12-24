-- Runs against a throwaway database (see supabase/tests/run.sh). Any failed check aborts.
\set ON_ERROR_STOP on
create function pg_temp.ok(pass boolean, what text) returns void language plpgsql as $$
begin
  if pass is not true then raise exception 'FAILED: %', what; end if;
  raise notice 'ok  %', what;
end $$;
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('test.uid', case when who = '' then '' else md5(who)::uuid::text end, false);
$$;
create function pg_temp.id(who text) returns uuid language sql as $$ select md5(who)::uuid $$;
create function pg_temp.fails(cmd text) returns text language plpgsql as $$
begin execute cmd; return null; exception when others then return sqlstate; end $$;
grant usage on schema auth to authenticated, anon;

insert into auth.users (id, raw_user_meta_data)
select md5(n)::uuid, jsonb_build_object('username', n, 'display_name', initcap(n)) from unnest(array['amina','bilal','cem','dina']) n;
insert into public.circles (id, name, owner_id) values (md5('fam')::uuid, 'Family', md5('amina')::uuid), (md5('solo')::uuid, 'Solo', md5('amina')::uuid), (md5('other')::uuid, 'Other', md5('dina')::uuid);
insert into public.circle_members (circle_id, user_id, role, joined_at) values
  (md5('fam')::uuid, md5('amina')::uuid, 'owner', now() - interval '3 day'),
  (md5('fam')::uuid, md5('cem')::uuid, 'member', now() - interval '1 day'),
  (md5('fam')::uuid, md5('bilal')::uuid, 'member', now() - interval '2 day'),
  (md5('solo')::uuid, md5('amina')::uuid, 'owner', now()),
  (md5('other')::uuid, md5('dina')::uuid, 'owner', now());
insert into public.circle_feed (circle_id, user_id, kind, payload) values
  (md5('fam')::uuid, md5('amina')::uuid, 'join', '{}'), (md5('fam')::uuid, md5('bilal')::uuid, 'join', '{}'),
  (md5('fam')::uuid, md5('bilal')::uuid, 'nudge', '{"to":"Amina"}'), (md5('fam')::uuid, md5('bilal')::uuid, 'nudge', '{"to":"Cem"}');
insert into public.prayers (user_id, name, scheduled_at, local_date) values (md5('amina')::uuid, 'fajr', now(), current_date), (md5('bilal')::uuid, 'fajr', now(), current_date);
insert into public.streak_pauses (user_id, start_date) values (md5('amina')::uuid, current_date);
insert into public.voice_generations (user_id) values (md5('amina')::uuid);

-- Reports
set role authenticated;
select pg_temp.act_as('bilal');
select public.report_member(pg_temp.id('fam'), pg_temp.id('amina'), 'name', '  rude name  ');
select pg_temp.ok(pg_temp.fails($$select public.report_member(md5('other')::uuid, md5('dina')::uuid, 'name')$$) = '42501', 'cannot report into a circle you are not in');
select pg_temp.ok(pg_temp.fails($$select public.report_member(md5('fam')::uuid, md5('bilal')::uuid, 'name')$$) = '42501', 'cannot report yourself');
select pg_temp.ok(pg_temp.fails($$select public.report_member(md5('fam')::uuid, md5('amina')::uuid, 'nonsense')$$) = '23514', 'reason must be a known one');
select pg_temp.ok(pg_temp.fails('select * from public.member_reports') = '42501', 'nobody can read reports from the app');
-- Blocks
insert into public.member_blocks (blocked_id) values (pg_temp.id('cem'));
select pg_temp.ok((select count(*) from public.member_blocks) = 1, 'you see your own hidden list');
select pg_temp.ok(pg_temp.fails($$insert into public.member_blocks values (md5('cem')::uuid, md5('amina')::uuid)$$) = '42501', 'cannot hide on behalf of someone else');
select pg_temp.act_as('cem');
select pg_temp.ok((select count(*) from public.member_blocks) = 0, 'the hidden person is not told');
-- Internal function and private pause
select pg_temp.ok(pg_temp.fails($$select public.remove_from_circle(md5('fam')::uuid, md5('bilal')::uuid)$$) = '42501', 'nobody can remove another member');
select pg_temp.ok(pg_temp.fails($$update public.profiles set period_pause = true$$) in ('23514', '42501'), 'a pause can never land on the shared profile');
-- Leaving
select pg_temp.act_as('dina');
select public.leave_circle(pg_temp.id('fam'));
reset role;
select pg_temp.ok((select count(*) from public.circle_members where circle_id = md5('fam')::uuid) = 3, 'leaving a circle you are not in changes nothing');
select pg_temp.ok((select reported_name = 'Amina' and circle_name = 'Family' and note = 'rude name' from public.member_reports), 'a report keeps the name and circle');
set role authenticated;
select pg_temp.act_as('dina');
select public.leave_circle(pg_temp.id('other'));
reset role;
select pg_temp.ok(not exists (select 1 from public.circles where id = md5('other')::uuid), 'the last one out closes the circle');

-- Deleting
set role authenticated;
select pg_temp.act_as('');
select pg_temp.ok(pg_temp.fails('select public.delete_my_account()') = '28000', 'must be signed in to delete');
select pg_temp.act_as('amina');
select public.delete_my_account();
reset role;
select pg_temp.ok(not exists (select 1 from auth.users where id = md5('amina')::uuid), 'the sign-in is gone');
select pg_temp.ok((select count(*) from auth.users) = 3, 'nobody else is deleted');
select pg_temp.ok(not exists (select 1 from public.profiles where id = md5('amina')::uuid)
  and not exists (select 1 from public.streak_pauses) and not exists (select 1 from public.voice_generations)
  and (select array_agg(user_id) from public.prayers) = array[md5('bilal')::uuid], 'profile, prayers, pauses and voice records are gone; others keep theirs');
select pg_temp.ok((select owner_id from public.circles where id = md5('fam')::uuid) = md5('bilal')::uuid
  and (select role from public.circle_members where user_id = md5('bilal')::uuid) = 'owner', 'her circle passes to the longest-standing member');
select pg_temp.ok(not exists (select 1 from public.circles where id = md5('solo')::uuid), 'a circle with nobody left is removed');
select pg_temp.ok((select array_agg(kind || coalesce(payload->>'to','') order by kind) from public.circle_feed) = array['join','nudgeCem'], 'her posts and her name in nudges are gone; the rest stays');
select pg_temp.ok(not exists (select 1 from public.member_reports), 'reports about a deleted person go too');
set role anon;
select pg_temp.ok(pg_temp.fails('select public.delete_my_account()') = '42501', 'signed-out callers are refused');
