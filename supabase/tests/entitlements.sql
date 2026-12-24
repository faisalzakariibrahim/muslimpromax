-- Plus entitlements: only the webhook writes, people read only their own row,
-- replays and late events change nothing, and expiry ends access.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('e1000000-0000-0000-0000-000000000001','plus@example.test'),
  ('e2000000-0000-0000-0000-000000000002','free@example.test');
do $$
declare n int; ok boolean; blocked boolean;
  a uuid := 'e1000000-0000-0000-0000-000000000001';
  b uuid := 'e2000000-0000-0000-0000-000000000002';
begin
  -- The webhook writes as the service role; here, as the database owner.
  ok := public.apply_entitlement_event(a, true, 'plus:monthly', 'trial', now() + interval '7 days', 'ev1', now() - interval '1 hour');
  assert ok, 'first event not applied';
  ok := public.apply_entitlement_event(a, true, 'plus:monthly', 'trial', now() + interval '7 days', 'ev1', now() - interval '1 hour');
  assert not ok, 'a replayed event was applied twice';
  ok := public.apply_entitlement_event(a, false, null, 'normal', now() - interval '1 day', 'ev0', now() - interval '2 hours');
  assert not ok, 'an older event overwrote a newer one';
  assert public.is_plus(a), 'trial user is not Plus';
  assert not public.is_plus(b), 'user with no row is Plus';
  ok := public.apply_entitlement_event('e9000000-0000-0000-0000-000000000009', true, 'x', 'normal', null, 'ev9', now());
  assert not ok, 'an unknown user got a row';

  -- People: read their own row only, no writes, no RPCs.
  set local role authenticated;
  perform set_config('test.uid', b::text, true);
  select count(*) into n from public.entitlements; assert n = 0, 'someone else''s entitlement is visible';
  assert not public.is_plus(a), 'is_plus answers about another person';
  begin insert into public.entitlements (user_id, is_plus) values (b, true); blocked := false; exception when insufficient_privilege then blocked := true; end;
  assert blocked, 'people can grant themselves Plus';
  begin perform public.apply_entitlement_event(b, true, 'x', 'normal', null, 'evx', now()); blocked := false; exception when insufficient_privilege then blocked := true; end;
  assert blocked, 'people can call the webhook writer';
  perform set_config('test.uid', a::text, true);
  select count(*) into n from public.entitlements; assert n = 1, 'the owner can''t read their own row';
  assert public.is_plus(a), 'the owner can''t ask about themselves';
  begin update public.entitlements set expires_at = null where user_id = a; blocked := false; exception when insufficient_privilege then blocked := true; end;
  assert blocked, 'people can extend their own Plus';
  reset role;

  set local role anon;
  begin perform public.is_plus(a); blocked := false; exception when insufficient_privilege then blocked := true; end;
  assert blocked, 'anonymous callers can ask is_plus';
  reset role;

  -- Cancellation keeps access until expiry; expiration ends it.
  ok := public.apply_entitlement_event(a, true, 'plus:monthly', 'normal', now() + interval '3 days', 'ev2', now());
  assert ok and public.is_plus(a), 'cancelled user lost access before expiry';
  perform public.apply_entitlement_event(a, true, null, 'normal', now() - interval '1 second', 'ev3', now() + interval '1 second');
  assert not public.is_plus(a), 'access outlived expires_at';
  assert (select product_id from public.entitlements where user_id = a) = 'plus:monthly', 'a null product wiped the product id';

  -- Transfer moves an active subscription and revokes the sender.
  perform public.apply_entitlement_event(a, true, 'plus:yearly', 'normal', now() + interval '300 days', 'ev4', now() + interval '2 seconds');
  n := public.transfer_entitlement(array[a], array[b], 'ev5', now() + interval '3 seconds');
  assert n = 1, 'transfer moved nothing';
  assert public.is_plus(b) and not public.is_plus(a), 'transfer did not move Plus';

  delete from auth.users where id = b;
  select count(*) into n from public.entitlements where user_id = b; assert n = 0, 'deleting the account left its entitlement';
  raise notice 'entitlements: all checks passed';
end $$;
