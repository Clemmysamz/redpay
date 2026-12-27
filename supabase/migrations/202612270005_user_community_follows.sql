create table if not exists public.user_community_follows (
  user_id uuid not null references public.profiles(id) on delete cascade,
  community_slug text not null check (community_slug ~ '^[a-z0-9-]{1,64}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, community_slug)
);

alter table public.user_community_follows enable row level security;

drop policy if exists "Users read own community follows" on public.user_community_follows;
create policy "Users read own community follows"
  on public.user_community_follows
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users follow communities" on public.user_community_follows;
create policy "Users follow communities"
  on public.user_community_follows
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users unfollow own communities" on public.user_community_follows;
create policy "Users unfollow own communities"
  on public.user_community_follows
  for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.user_community_follows from anon, authenticated;
grant select, insert, delete on public.user_community_follows to authenticated;
