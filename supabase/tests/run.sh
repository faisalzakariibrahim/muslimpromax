#!/bin/bash
# Applies every migration to a throwaway local Postgres and runs the checks. Never touches Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
D=$(mktemp -d "${TMPDIR:-/tmp}/mpmdb.XXXX"); trap 'pg_ctl -D "$D/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"' EXIT
initdb -D "$D/data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$D/data" -o "-k $D -c listen_addresses=''" -l "$D/log" -w start >/dev/null
P=(psql -q -h "$D" -U postgres -d postgres -v ON_ERROR_STOP=1)
"${P[@]}" <<'S'
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}',
  created_at timestamptz default now(), last_sign_in_at timestamptz, banned_until timestamptz);
create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create publication supabase_realtime;
S
for f in migrations/*.sql; do "${P[@]}" -1 -f "$f"; done
for f in tests/*.sql; do "${P[@]}" -t -f "$f" 2>&1 | grep -vE '^\s*$' | sed 's/^psql:[^ ]* NOTICE:  //'; done
