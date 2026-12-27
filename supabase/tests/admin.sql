-- Admin panel: only the one owner, with a second factor and a live session, can
-- read or act. Bans bite at once.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('ad100000-0000-0000-0000-000000000001','owner@example.test'),
  ('ad200000-0000-0000-0000-000000000002','other@example.test'),
  ('ad300000-0000-0000-0000-000000000003','bad@example.test');
insert into auth.sessions (id, user_id) values
  ('5e000000-0000-0000-0000-000000000001','ad100000-0000-0000-0000-000000000001'),
  ('5e000000-0000-0000-0000-000000000002','ad200000-0000-0000-0000-000000000002'),
  ('5e000000-0000-0000-0000-000000000003','ad300000-0000-0000-0000-000000000003');
insert into public.admins (user_id) values ('ad100000-0000-0000-0000-000000000001');
insert into public.waitlist (email, first_name, platform, code) values
  ('w1@example.test','One','ios','AAAAAAAAAAA1'), ('w2@example.test','Two','android','AAAAAAAAAAA2');

create function pg_temp.as_user(uid text, aal text, sid text) returns void language sql as $$
  select set_config('test.uid', uid, true),
         set_config('test.jwt', json_build_object('sub', uid, 'aal', aal, 'session_id', sid)::text, true);
$$;
create function pg_temp.refused(q text) returns boolean language plpgsql as $$
begin execute q; return false;
exception when insufficient_privilege then return true; end $$;

do $$
declare
  owner text := 'ad100000-0000-0000-0000-000000000001';
  other text := 'ad200000-0000-0000-0000-000000000002';
  bad   uuid := 'ad300000-0000-0000-0000-000000000003';
  s1 text := '5e000000-0000-0000-0000-000000000001';
  s2 text := '5e000000-0000-0000-0000-000000000002';
  s3 text := '5e000000-0000-0000-0000-000000000003';
  n int; j jsonb; blocked boolean; ids bigint[]; f text;
  calls text[] := array[
    'select public.admin_overview()', 'select public.admin_waitlist()', 'select public.admin_users()',
    'select public.admin_prayers()', 'select public.admin_verifications()', 'select public.admin_circles()',
    'select public.admin_feed()', 'select public.admin_reports()', 'select public.admin_blocks()',
    'select public.admin_push()', 'select public.admin_audit_log()',
    'select * from public.admin_claim_invites(array[1]::bigint[])', 'select public.admin_undo_invites(array[1]::bigint[])',
    'select public.admin_handle_report(1)', 'select public.admin_ban_user(''ad300000-0000-0000-0000-000000000003'')',
    'select public.admin_unban_user(''ad300000-0000-0000-0000-000000000003'')'];
begin
  assert (select count(*) from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
          where ns.nspname = 'public' and p.proname like 'admin\_%' and p.proname not in ('admin_log', 'admin_whoami')) = cardinality(calls),
    'an admin function is missing from this test';
  begin insert into public.admins (user_id) values (other::uuid); blocked := false; exception when unique_violation then blocked := true; end;
  assert blocked, 'a second admin could be added';

  set local role authenticated;
  -- Another user (even with a second factor), the owner without one, and the owner on a signed-out session.
  foreach f in array calls loop
    perform pg_temp.as_user(other, 'aal2', s2);
    assert pg_temp.refused(f), 'another user ran: ' || f;
    perform pg_temp.as_user(owner, 'aal1', s1);
    assert pg_temp.refused(f), 'the owner ran without a second factor: ' || f;
    perform pg_temp.as_user(owner, 'aal2', s2);
    assert pg_temp.refused(f), 'a session that is not the owner''s ran: ' || f;
  end loop;
  perform pg_temp.as_user(other, 'aal2', s2);
  assert public.admin_whoami() = '{"owner": false, "ready": false}', 'whoami is wrong for another user';
  assert pg_temp.refused('select * from public.admins'), 'the admin list is readable';
  assert pg_temp.refused('select * from public.admin_audit'), 'the audit log is readable';
  assert pg_temp.refused('insert into public.admins (user_id) values (''' || other || ''')'), 'a user made themselves admin';
  assert pg_temp.refused('select public.admin_log(''x'', ''y'')'), 'a user can write the audit log';
  assert pg_temp.refused('select public.is_admin()'), 'is_admin is callable';

  set local role anon;
  foreach f in array calls loop
    assert pg_temp.refused(f), 'signed-out caller ran: ' || f;
  end loop;

  -- The owner.
  set local role authenticated;
  perform pg_temp.as_user(owner, 'aal2', s1);
  assert public.admin_whoami() = '{"owner": true, "ready": true}', 'the owner is not recognised';
  j := public.admin_overview();
  assert (j->>'users')::int >= 3 and jsonb_array_length(j->'days') = 14, 'overview is wrong';
  j := public.admin_users('bad@example');
  assert (j->>'total')::int = 1 and not (j->'rows'->0 ? 'period_pause'), 'user search is wrong or leaks health data';
  assert (public.admin_users('%')->>'total')::int = 0, 'search treats % as a wildcard';
  assert (public.admin_waitlist('w1@')->'rows'->0->>'email') = 'w1@example.test', 'waitlist search is wrong';
  perform public.admin_prayers(), public.admin_verifications(), public.admin_feed(), public.admin_reports(),
          public.admin_blocks(), public.admin_push();
  assert not exists (select 1 from jsonb_array_elements(public.admin_circles()->'rows') r where r ? 'invite_code'), 'invite codes are exposed';

  select array_agg((r->>'id')::bigint) into ids from jsonb_array_elements(public.admin_waitlist('@example.test')->'rows') r;
  select count(*) into n from public.admin_claim_invites(ids); assert n = 2, 'invite claim failed';
  select count(*) into n from public.admin_claim_invites(ids); assert n = 0, 'a double click would invite twice';
  assert public.admin_undo_invites(ids[1:1]) = 1, 'undo failed';

  begin perform public.admin_ban_user(owner::uuid); blocked := false; exception when invalid_parameter_value then blocked := true; end;
  assert blocked, 'the owner can lock themselves out';

  -- A user who works normally, is banned, and then can't.
  perform pg_temp.as_user(bad::text, 'aal1', s3);
  insert into public.circles (name, owner_id) values ('Before ban', bad);
  select count(*) into n from public.profiles where id = bad; assert n = 1, 'user can''t read their profile';
  perform pg_temp.as_user(owner, 'aal2', s1);
  perform public.admin_ban_user(bad, null, 'spam');
  assert (public.admin_users(bad::text)->'rows'->0->>'banned_until') is not null, 'ban not shown';
  perform pg_temp.as_user(bad::text, 'aal1', s3);
  select count(*) into n from public.profiles; assert n = 0, 'a banned user can still read';
  assert pg_temp.refused('insert into public.circles (name, owner_id) values (''x'', ''' || bad || ''')'), 'a banned user can create a circle';
  assert pg_temp.refused(format('select public.log_prayer(''fajr'', ''on_time'', now(), (now() at time zone ''UTC'')::date, ''honor'', ''UTC'')')),
    'a banned user can log a prayer';
  reset role;
  assert not exists (select 1 from auth.sessions where user_id = bad), 'a banned user kept their session';

  set local role authenticated;
  perform pg_temp.as_user(owner, 'aal2', s1);
  perform public.admin_unban_user(bad);
  perform pg_temp.as_user(bad::text, 'aal1', s3);
  select count(*) into n from public.profiles where id = bad; assert n = 1, 'unban did not restore access';

  -- Signing out ends admin access even while the token is still valid.
  reset role;
  delete from auth.sessions where id = s1::uuid;
  set local role authenticated;
  perform pg_temp.as_user(owner, 'aal2', s1);
  assert pg_temp.refused('select public.admin_overview()'), 'a signed-out token still works';
  reset role;
  assert (select count(*) from public.admin_audit where action in ('ban', 'unban', 'invite', 'invite_undo')) = 5, 'actions are not audited';
  raise notice 'admin: all checks passed';
end $$;
