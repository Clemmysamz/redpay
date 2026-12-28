begin;

create table public.user_onboarding_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  community_status text not null default 'pending'
    check (community_status in ('pending', 'completed', 'skipped')),
  earnings_completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint user_onboarding_earnings_requires_community
    check (not earnings_completed or community_status <> 'pending'),
  constraint user_onboarding_completion_timestamp_matches_status
    check (earnings_completed = (completed_at is not null))
);

alter table public.user_onboarding_state enable row level security;

create policy "Users can read their own onboarding state"
  on public.user_onboarding_state
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.user_onboarding_state from anon, authenticated;
grant select on public.user_onboarding_state to authenticated;

create or replace function public.complete_my_onboarding_stage(
  p_stage text,
  p_skipped boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  onboarding_state public.user_onboarding_state;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_stage is null or p_stage not in ('community', 'earnings') then
    raise exception 'Invalid onboarding stage' using errcode = '22023';
  end if;

  if p_skipped is null then
    raise exception 'Invalid onboarding completion state' using errcode = '22023';
  end if;

  if p_stage = 'earnings' and p_skipped then
    raise exception 'The earnings guide cannot be skipped through this action'
      using errcode = '22023';
  end if;

  insert into public.user_onboarding_state (user_id)
  values (current_user_id)
  on conflict (user_id) do nothing;

  select *
  into onboarding_state
  from public.user_onboarding_state
  where user_id = current_user_id
  for update;

  if p_stage = 'community' then
    if onboarding_state.community_status = 'pending' then
      update public.user_onboarding_state
      set
        community_status = case when p_skipped then 'skipped' else 'completed' end,
        updated_at = now()
      where user_id = current_user_id
      returning * into onboarding_state;
    end if;
  else
    if onboarding_state.community_status = 'pending' then
      raise exception 'Complete or skip the community step first'
        using errcode = '55000';
    end if;

    update public.user_onboarding_state
    set
      earnings_completed = true,
      completed_at = coalesce(completed_at, now()),
      updated_at = now()
    where user_id = current_user_id
    returning * into onboarding_state;
  end if;

  return jsonb_build_object(
    'communityStatus', onboarding_state.community_status,
    'earningsCompleted', onboarding_state.earnings_completed,
    'completedAt', onboarding_state.completed_at
  );
end;
$$;

revoke all on function public.complete_my_onboarding_stage(text, boolean)
  from public, anon;
grant execute on function public.complete_my_onboarding_stage(text, boolean)
  to authenticated;

commit;
