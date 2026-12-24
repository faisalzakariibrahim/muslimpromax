-- Two people, each with their own browser: nobody can see or stop the other's alerts.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values ('b1000000-0000-0000-0000-000000000001','one@example.test'), ('b2000000-0000-0000-0000-000000000002','two@example.test');
do $$
declare n int; blocked boolean;
  one text := 'https://fcm.googleapis.com/fcm/send/one'; two text := 'https://web.push.apple.com/two';
begin
  set local role authenticated;
  perform set_config('test.uid', 'b1000000-0000-0000-0000-000000000001', true);
  perform public.save_push_alerts(one, array[now() + interval '1 hour', now() + interval '1 hour', now() - interval '1 day', now() + interval '90 days']);
  perform set_config('test.uid', 'b2000000-0000-0000-0000-000000000002', true);
  perform public.save_push_alerts(two, array[now() + interval '1 hour', now() + interval '2 hours']);
  perform public.remove_push_device(one);

  begin perform 1 from public.push_devices; blocked := false; exception when insufficient_privilege then blocked := true; end;
  assert blocked, 'people can read push_devices';
  begin perform 1 from public.push_keys; blocked := false; exception when insufficient_privilege then blocked := true; end;
  assert blocked, 'people can read the signing keys';
  begin perform public.take_due_push(); blocked := false; exception when insufficient_privilege then blocked := true; end;
  assert blocked, 'people can take the due alerts';
  begin perform public.save_push_alerts('https://evil.example/x', '{}'); blocked := false; exception when invalid_parameter_value then blocked := true; end;
  assert blocked, 'any web address is accepted';
  begin perform public.save_push_alerts('https://evil.example/fcm.googleapis.com/', '{}'); blocked := false; exception when invalid_parameter_value then blocked := true; end;
  assert blocked, 'a lookalike address is accepted';
  perform set_config('test.uid', '', true);
  begin perform public.save_push_alerts(two, '{}'); blocked := false; exception when invalid_authorization_specification then blocked := true; end;
  assert blocked, 'works without signing in';

  reset role;
  select count(*) into n from public.push_alerts a join public.push_devices d on d.id = a.device_id where d.endpoint = one;
  assert n = 1, 'past, repeated or far-off times were kept, or someone else removed them: ' || n;

  update public.push_alerts a set at = now() - interval '1 minute' from public.push_devices d where d.id = a.device_id and d.endpoint = one;
  select count(*) into n from public.take_due_push(); assert n = 1, 'the due alert was not handed over';
  select count(*) into n from public.take_due_push(); assert n = 0, 'an alert was handed over twice';
  insert into public.push_alerts select id, now() - interval '1 hour' from public.push_devices where endpoint = one;
  select count(*) into n from public.take_due_push(); assert n = 0, 'a stale alert was sent';

  delete from auth.users where id = 'b2000000-0000-0000-0000-000000000002';
  select count(*) into n from public.push_devices where endpoint = two; assert n = 0, 'deleting the account left the browser behind';
  raise notice 'web push: all checks passed';
end $$;
