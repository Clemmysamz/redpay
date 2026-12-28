begin;

alter table public.notifications
  add column if not exists message text,
  add column if not exists notification_type text,
  add column if not exists data jsonb not null default '{}'::jsonb;

do $$
begin
  if exists (
    select 1
    from pg_attribute
    where attrelid = 'public.notifications'::regclass
      and attname = 'body'
      and not attisdropped
  ) then
    execute 'update public.notifications set message = coalesce(message, body)';
  end if;

  if exists (
    select 1
    from pg_attribute
    where attrelid = 'public.notifications'::regclass
      and attname = 'type'
      and not attisdropped
  ) then
    execute 'update public.notifications set notification_type = coalesce(notification_type, type)';
  end if;
end;
$$;

update public.notifications
set message = coalesce(message, ''),
    notification_type = coalesce(notification_type, 'general'),
    data = coalesce(data, '{}'::jsonb);

alter table public.notifications
  alter column message set not null,
  alter column notification_type set not null,
  alter column data set default '{}'::jsonb,
  alter column data set not null;

create or replace function public.review_task_completion(p_completion_id uuid, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  completion_row public.user_task_completions;
  task_title text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  select c, t.title
    into completion_row, task_title
  from public.user_task_completions c
  join public.daily_tasks t on t.id = c.task_id
  where c.id = p_completion_id
  for update of c;

  if completion_row.id is null or completion_row.status <> 'pending' then
    raise exception 'Pending task submission not found';
  end if;

  update public.user_task_completions
  set status = p_decision,
      claimed_at = case when p_decision = 'approved' then now() else null end
  where id = p_completion_id
  returning * into completion_row;

  if p_decision = 'approved' then
    insert into public.wallets (user_id)
    values (completion_row.user_id)
    on conflict (user_id) do nothing;

    update public.wallets
    set verified_earnings = coalesce(verified_earnings, 0) + completion_row.reward,
        withdrawable_balance = coalesce(withdrawable_balance, 0) + completion_row.reward,
        updated_at = now()
    where user_id = completion_row.user_id;
    insert into public.wallet_transactions
      (user_id, type, amount, balance_type, description, reference, status, metadata)
    values
      (completion_row.user_id, 'task_reward', completion_row.reward,
       'withdrawable_balance', 'Approved task: ' || task_title,
       'TASK-' || completion_row.id::text, 'completed',
       jsonb_build_object('task_id', completion_row.task_id, 'completion_id', completion_row.id));
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_decision || '_task_completion', 'user_task_completion',
          p_completion_id::text, jsonb_build_object('user_id', completion_row.user_id));

  return to_jsonb(completion_row);
end;
$$;

create or replace function public.notify_referral_wallet_credit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  transaction_row jsonb := to_jsonb(new);
  transaction_type text;
  transaction_status text;
  transaction_id text;
  user_id uuid;
  amount numeric;
  reference text;
begin
  transaction_type := coalesce(transaction_row->>'transaction_type', transaction_row->>'type');
  transaction_status := transaction_row->>'status';

  if coalesce(transaction_type, '') <> 'referral_reward'
     or coalesce(transaction_status, '') not in ('successful', 'completed') then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and coalesce(to_jsonb(old)->>'status', '') in ('successful', 'completed') then
    return new;
  end if;

  transaction_id := transaction_row->>'id';
  user_id := nullif(transaction_row->>'user_id', '')::uuid;
  amount := nullif(transaction_row->>'amount', '')::numeric;
  reference := transaction_row->>'reference';

  insert into public.notifications (
    user_id,
    title,
    message,
    notification_type,
    data
  )
  values (
    user_id,
    'Referral reward credited',
    'A referral reward of NGN ' ||
      coalesce(to_char(amount, 'FM999,999,999,990.00'), '0.00') ||
      ' has been credited to your wallet.',
    'reward',
    jsonb_build_object(
      'eventId', 'referral-reward:' || transaction_id,
      'transactionId', transaction_id,
      'reference', reference,
      'amount', amount,
      'transactionType', transaction_type,
      'metadata', coalesce(transaction_row->'metadata', '{}'::jsonb)
    )
  );

  return new;
end;
$$;

drop trigger if exists wallet_transactions_notify_referral_reward
  on public.wallet_transactions;
create trigger wallet_transactions_notify_referral_reward
  after insert or update of status on public.wallet_transactions
  for each row
  execute function public.notify_referral_wallet_credit();

revoke all on function public.notify_referral_wallet_credit() from public, anon, authenticated;
notify pgrst, 'reload schema';

commit;
