-- Run once on the live project, after the prayer-push function is deployed.
-- Each minute, if an alert is due, asks that function to send it.
-- Kept out of migrations/ because it needs pg_cron and pg_net, which the local
-- test database doesn't have.
create extension if not exists pg_cron;
create extension if not exists pg_net;
insert into storage.buckets (id, name, public) values ('voice-lines', 'voice-lines', false) on conflict (id) do nothing;
select cron.schedule('prayer-push', '* * * * *', $$
  select net.http_post(url := 'https://fuyvrcfejiwwqttcqdfa.supabase.co/functions/v1/prayer-push', body := '{}'::jsonb, timeout_milliseconds := 30000)
  where exists (select 1 from public.push_alerts where at <= now())
$$);
