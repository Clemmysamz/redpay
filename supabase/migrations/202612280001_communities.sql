create extension if not exists "pgcrypto";

create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,64}$'),
  name text not null,
  description text,
  platform text not null default 'other'
    check (platform in ('whatsapp', 'telegram', 'facebook', 'discord', 'other')),
  join_url text,
  image_url text,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.communities enable row level security;

revoke all on public.communities from anon, authenticated;
grant select on public.communities to anon, authenticated;

drop policy if exists "Published communities are public" on public.communities;
create policy "Published communities are public"
  on public.communities
  for select
  to anon, authenticated
  using (is_published = true);

notify pgrst, 'reload schema';
