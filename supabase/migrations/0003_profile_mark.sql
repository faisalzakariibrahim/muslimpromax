-- The color "mark" a user picks in onboarding; shown as their avatar to their circle.
-- Constrained to a #RRGGBB hex so other members' apps only ever render a color.
alter table public.profiles
  add column if not exists mark_color text not null default '#E6C178'
  constraint profiles_mark_color_hex check (mark_color ~ '^#[0-9A-Fa-f]{6}$');
