-- Circle reactions: one "Ameen" or "MashaAllah" per member per feed post.
--
-- circle_id is denormalized so RLS and realtime filters don't need a join.
-- The composite foreign key guarantees it matches the post's real circle,
-- so a member of circle A can't attach a reaction to a post in circle B.

alter table public.circle_feed
  add constraint circle_feed_id_circle_key unique (id, circle_id);

create table public.circle_reactions (
  feed_id    uuid not null,
  circle_id  uuid not null,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('ameen', 'masha')),
  created_at timestamptz not null default now(),
  primary key (feed_id, user_id),
  foreign key (feed_id, circle_id) references public.circle_feed (id, circle_id) on delete cascade
);
create index on public.circle_reactions (circle_id);

alter table public.circle_reactions enable row level security;

create policy "reactions read" on public.circle_reactions
  for select to authenticated
  using (public.is_circle_member(circle_id));

-- You can react only as yourself, only inside your circles, and not to your own posts.
create policy "reactions add" on public.circle_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_circle_member(circle_id)
    and not exists (select 1 from public.circle_feed f where f.id = feed_id and f.user_id = auth.uid())
  );

create policy "reactions remove" on public.circle_reactions
  for delete to authenticated
  using (user_id = auth.uid());

-- Live counts. Realtime respects the select policy above for inserts.
alter publication supabase_realtime add table public.circle_reactions;
