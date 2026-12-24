-- Server-side scores, streaks, pauses, feed checks and circle limits (0011).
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
-- "Today" for someone in Dubai (the timezone the test device reports).
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date $$;
grant usage on schema auth to authenticated, anon;

insert into auth.users (id, raw_user_meta_data)
select md5(n)::uuid, jsonb_build_object('username', n || '_1', 'display_name', initcap(n)) from unnest(array['ed','fay','gus','hal']) n;

-- ---------------------------------------------------------------------------
-- Prayer logs
-- ---------------------------------------------------------------------------
set role authenticated;
select pg_temp.act_as('ed');
select pg_temp.ok(pg_temp.fails($$insert into public.prayers (user_id, name, scheduled_at, local_date, status, verified) values (md5('ed')::uuid, 'isha', now(), current_date, 'on_time', true)$$) = '42501', 'no direct prayer inserts');
select pg_temp.ok(pg_temp.fails($$update public.prayers set verified = true$$) = '42501', 'no direct prayer edits');
select pg_temp.ok(pg_temp.fails($$update public.profiles set current_streak = 99 where id = md5('ed')::uuid$$) = '42501', 'streak is not client-writable');
select pg_temp.ok(pg_temp.fails($$update public.profiles set noor_score = 100 where id = md5('ed')::uuid$$) = '42501', 'Noor is not client-writable');
select pg_temp.ok(pg_temp.fails($$update public.profiles set timezone = 'Mars/Base' where id = md5('ed')::uuid$$) = '42501', 'the profile timezone is not client-writable');
update public.profiles set display_name = 'Ed' where id = pg_temp.id('ed');
select pg_temp.ok(pg_temp.fails($$update public.profiles set display_name = E'Ed\u202Eevil' where id = md5('ed')::uuid$$) = '23514', 'no bidi-override tricks in names');

select pg_temp.ok((select status = 'on_time' and not verified from public.log_prayer('fajr', 'on_time', now() - interval '10 minutes', pg_temp.today(), 'honor', 'Asia/Dubai')), 'an on-time log within 30 minutes stays on time');
select pg_temp.ok(pg_temp.fails('select * from public.user_timezones') = '42501', 'timezones are private');
reset role;
select pg_temp.ok((select tz = 'Asia/Dubai' from public.user_timezones where user_id = pg_temp.id('ed')), 'the device timezone is kept, off the shared profile');
set role authenticated;
select pg_temp.act_as('ed');
select pg_temp.ok((select status = 'late' from public.log_prayer('dhuhr', 'on_time', now() - interval '2 hours', pg_temp.today(), 'honor', 'Asia/Dubai')), 'claimed on time two hours later is recorded late');
select pg_temp.ok((select status = 'on_time' from public.log_prayer('fajr', 'late', now() - interval '10 minutes', pg_temp.today(), 'honor', 'Asia/Dubai')), 'a log is never rewritten');
select pg_temp.ok((select server_received_at > now() - interval '1 minute' from public.prayers where name = 'fajr'), 'the server time is recorded');
select pg_temp.ok(pg_temp.fails($$select public.log_prayer('asr', 'on_time', now() - interval '1 minute', pg_temp.today() + 1, 'honor', 'Asia/Dubai')$$) = '22008', 'no logs for tomorrow');
select pg_temp.ok(pg_temp.fails($$select public.log_prayer('asr', 'on_time', now() - interval '3 days', pg_temp.today() - 3, 'honor', 'Asia/Dubai')$$) = '22008', 'no backfilling past yesterday');
select pg_temp.ok(pg_temp.fails($$select public.log_prayer('asr', 'on_time', now() + interval '1 hour', pg_temp.today(), 'honor', 'Asia/Dubai')$$) = '22008', 'no logging a prayer before it starts');
select pg_temp.ok(pg_temp.fails($$select public.log_prayer('asr', 'on_time', now() - interval '5 days', pg_temp.today(), 'honor', 'Asia/Dubai')$$) = '22008', 'the start time must belong to that day');
select pg_temp.ok(pg_temp.fails($$select public.log_prayer('asr', 'on_time', now(), pg_temp.today(), 'manual', 'Asia/Dubai')$$) = '42501', 'manual verification is not for the app');
select pg_temp.ok((select not verified from public.log_prayer('asr', 'on_time', now() - interval '1 minute', pg_temp.today(), 'proof_ai', 'Asia/Dubai')), 'Proof Mode without a passing check is not verified');

reset role;
insert into public.verifications (user_id, method, passed, confidence, model) values (pg_temp.id('ed'), 'proof_ai', true, 0.9, 'test');
insert into public.verifications (user_id, method, passed, confidence, model, created_at) values (pg_temp.id('fay'), 'proof_ai', true, 0.9, 'test', now());
insert into public.verifications (user_id, method, passed, confidence, model, created_at) values (pg_temp.id('ed'), 'proof_ai', true, 0.9, 'old', now() - interval '1 hour');
set role authenticated;
select pg_temp.act_as('ed');
select pg_temp.ok((select verified and status = 'late' from public.log_prayer('dhuhr', 'on_time', now() - interval '2 hours', pg_temp.today(), 'proof_ai', 'Asia/Dubai')), 'a passing check upgrades the log, status unchanged');
select pg_temp.ok((select count(*) = 1 from public.verifications where prayer_id is not null), 'the check is tied to that prayer');
select pg_temp.ok((select not verified from public.log_prayer('asr', 'on_time', now() - interval '1 minute', pg_temp.today(), 'proof_ai', 'Asia/Dubai')), 'one check vouches for one prayer; old or other people''s checks do not count');

-- ---------------------------------------------------------------------------
-- Streaks and Noor
-- ---------------------------------------------------------------------------
reset role;
insert into public.prayers (user_id, name, scheduled_at, local_date)
select pg_temp.id('ed'), n::public.prayer_name, now() - make_interval(days => d), pg_temp.today() - d
from unnest(array['fajr','dhuhr','asr','maghrib']) n, generate_series(1, 3) d;
set role authenticated;
select pg_temp.act_as('ed');
select pg_temp.ok((select current_streak = 3 from public.my_stats()), 'three full days make a 3-day streak; today in progress does not break it');
select pg_temp.ok((select current_streak = 4 and noor_score = 50 + 8*2 + 3*2 + 2 from public.log_prayer('maghrib', 'late', now() - interval '1 hour', pg_temp.today(), 'honor', 'Asia/Dubai')), 'a fourth prayer today extends the streak; Noor follows the formula');
select pg_temp.ok((select current_streak = 4 and longest_streak = 4 from public.profiles where id = pg_temp.id('ed')), 'stored on the profile for the circle');

-- ---------------------------------------------------------------------------
-- Period Pause
-- ---------------------------------------------------------------------------
select pg_temp.ok(pg_temp.fails($$insert into public.streak_pauses (user_id, start_date) values (md5('ed')::uuid, current_date - 10)$$) = '22008', 'a pause cannot be backdated over missed days');
insert into public.streak_pauses (user_id, start_date) values (pg_temp.id('ed'), pg_temp.today());
select pg_temp.ok(pg_temp.fails($$insert into public.streak_pauses (user_id, start_date) values (md5('ed')::uuid, current_date)$$) = '23505', 'one open pause at a time');
select pg_temp.ok(pg_temp.fails($$update public.streak_pauses set start_date = current_date - 30$$) = '42501', 'a pause start cannot move');
update public.streak_pauses set end_date = pg_temp.today();
select pg_temp.ok(pg_temp.fails($$update public.streak_pauses set end_date = null$$) = '22008', 'an ended pause cannot reopen');
select pg_temp.ok(pg_temp.fails($$delete from public.streak_pauses$$) = '42501', 'pauses are not deleted from the app');

-- ---------------------------------------------------------------------------
-- Circles and the feed
-- ---------------------------------------------------------------------------
select pg_temp.ok(pg_temp.fails($$insert into public.circles (name, owner_id, invite_code) values ('Mine', md5('ed')::uuid, 'AAAAAA')$$) = '42501', 'the app cannot choose an invite code');
insert into public.circles (name, owner_id) values ('  Brothers ', pg_temp.id('ed'));
insert into public.circle_members (circle_id, user_id, role) select id, pg_temp.id('ed'), 'owner' from public.circles;
select pg_temp.ok((select invite_code ~ '^[2-9A-HJ-NP-Z]{10}$' and name = 'Brothers' from public.circles), 'new codes are 10 unambiguous characters');
select pg_temp.ok(pg_temp.fails($$update public.circles set invite_code = 'A'$$) = '42501', 'the owner cannot set a guessable code');

insert into public.circle_feed (circle_id, user_id, kind, payload)
select id, pg_temp.id('ed'), 'prayed_on_time', '{"prayer":"fajr","verified":true,"extra":"x"}' from public.circles;
select pg_temp.ok((select payload = '{"prayer":"fajr","verified":false}' from public.circle_feed where kind = 'prayed_on_time'), 'a shared prayer carries the server''s truth only');
select pg_temp.ok(pg_temp.fails($$insert into public.circle_feed (circle_id, user_id, kind, payload) select id, md5('ed')::uuid, 'prayed_on_time', '{"prayer":"fajr"}' from public.circles$$) = '23505', 'the same prayer is shared once');
select pg_temp.ok(pg_temp.fails($$insert into public.circle_feed (circle_id, user_id, kind, payload) select id, md5('ed')::uuid, 'prayed_on_time', '{"prayer":"isha"}' from public.circles$$) = '42501', 'no sharing a prayer that was not logged');
select pg_temp.ok((select status = 'late' from public.log_prayer('isha', 'late', now() - interval '1 minute', pg_temp.today(), 'honor', 'Asia/Dubai')), 'isha logged late');
select pg_temp.ok(pg_temp.fails($$insert into public.circle_feed (circle_id, user_id, kind, payload) select id, md5('ed')::uuid, 'prayed_on_time', '{"prayer":"isha"}' from public.circles$$) = '42501', 'a late prayer cannot be shared as on time');
select pg_temp.ok(pg_temp.fails($$insert into public.circle_feed (circle_id, user_id, kind, payload) select id, md5('ed')::uuid, 'streak_milestone', '{"days":100}' from public.circles$$) = '42501', 'no unearned milestones');
insert into public.circle_feed (circle_id, user_id, kind, payload) select id, pg_temp.id('ed'), 'streak_milestone', '{"days":3}' from public.circles;
select pg_temp.ok(pg_temp.fails($$insert into public.circle_feed (circle_id, user_id, kind, payload) select id, md5('ed')::uuid, 'announcement', '{}' from public.circles$$) = '22023', 'unknown kinds are refused');
select pg_temp.ok(pg_temp.fails($$insert into public.circle_feed (circle_id, user_id, kind, payload) select id, md5('ed')::uuid, 'nudge', '{"to":"Visit evil.example"}' from public.circles$$) = '22023', 'a nudge names a circle-mate, not free text');
select pg_temp.ok(pg_temp.fails($$insert into public.circle_feed (circle_id, user_id, kind, payload, created_at) select id, md5('ed')::uuid, 'join', '{}', now() + interval '1 year' from public.circles$$) = '42501', 'no pinning posts with a future date');

-- Joining. Non-members can't read circles, so the codes come from temp tables.
reset role;
create temp table cid as select id, invite_code from public.circles where owner_id = md5('ed')::uuid;
grant select on cid to authenticated;
set role authenticated;
select pg_temp.act_as('fay');
select pg_temp.ok((select count(*) = 0 from public.circles), 'non-members cannot list circles');
select pg_temp.ok(pg_temp.fails($$select * from public.circle_leaderboard((select id from cid))$$) = '42501', 'non-members cannot see a leaderboard');
select pg_temp.ok(pg_temp.fails($$insert into public.circle_members (circle_id, user_id, role) select id, md5('fay')::uuid, 'member' from cid$$) = '42501', 'no joining around join_circle');
select pg_temp.ok((select count(*) = 0 from public.join_circle('ZZZZZZZZZZ')), 'an unknown code finds nothing');
select pg_temp.ok((select count(*) = 0 from generate_series(1, 9) g, lateral public.join_circle('WRONG' || g || 'XXXX') j), 'nine more misses');
select pg_temp.ok(pg_temp.fails($$select * from public.join_circle((select invite_code from cid))$$) = '53400', 'after 10 misses in an hour, even the right code is locked out');

select pg_temp.act_as('gus');
select pg_temp.ok((select count(*) = 1 from public.join_circle((select lower(substr(invite_code, 1, 5) || ' ' || substr(invite_code, 6)) from cid))), 'the right code joins, in any case, with spaces');
select pg_temp.ok((select count(*) = 2 from public.circle_leaderboard((select id from cid))), 'members see the leaderboard');
select pg_temp.ok((select current_streak = 3 from public.circle_leaderboard((select id from cid)) where user_id = md5('ed')::uuid), 'with fresh server numbers (today is paused, so 3)');
select pg_temp.ok(pg_temp.fails($$select public.rotate_invite_code((select id from cid))$$) = '42501', 'only the owner rotates the code');

select pg_temp.act_as('ed');
select pg_temp.ok((select public.rotate_invite_code((select id from cid)) <> (select invite_code from cid)), 'the owner can rotate the code');
select pg_temp.act_as('hal');
select pg_temp.ok((select count(*) = 0 from public.join_circle((select invite_code from cid))), 'the old code stops working');

-- Size cap
reset role;
insert into auth.users (id) select md5('filler' || g)::uuid from generate_series(1, 48) g;
insert into public.circle_members (circle_id, user_id) select (select id from cid), md5('filler' || g)::uuid from generate_series(1, 48) g;
create temp table newcode as select invite_code from public.circles where owner_id = md5('ed')::uuid;
grant select on newcode to authenticated;
set role authenticated;
select pg_temp.act_as('hal');
select pg_temp.ok(pg_temp.fails($$select * from public.join_circle((select invite_code from newcode))$$) = '53300', 'a circle holds at most 50 people');

-- Signed out
set role anon;
select pg_temp.ok(pg_temp.fails('select * from public.prayers') = '42501', 'signed-out callers cannot read tables');
select pg_temp.ok(pg_temp.fails($$select * from public.log_prayer('fajr', 'on_time', now(), current_date)$$) = '42501', 'signed-out callers cannot log');
reset role;
\echo 'server authority: all checks passed'
