-- Prayer voice: one row per clip-set generation, for a per-user daily cap.
-- Written only by the prayer-voice Edge Function (service role); users have no access.
create table if not exists public.voice_generations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists voice_generations_user_created on public.voice_generations (user_id, created_at desc);
alter table public.voice_generations enable row level security;
revoke all on public.voice_generations from anon, authenticated;
