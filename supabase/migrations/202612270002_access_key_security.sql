begin;

alter table public.access_keys enable row level security;
alter table public.access_key_payments enable row level security;
alter table public.access_products enable row level security;

drop policy if exists "Users view own access keys" on public.access_keys;
create policy "Users view own access keys"
  on public.access_keys
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.get_current_admin_role() in ('admin', 'owner')
  );

drop policy if exists "Users view own access key payments" on public.access_key_payments;
create policy "Users view own access key payments"
  on public.access_key_payments
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.get_current_admin_role() in ('admin', 'owner')
  );

drop policy if exists "Administrators manage access products" on public.access_products;
create policy "Administrators manage access products"
  on public.access_products
  for all
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'))
  with check (public.get_current_admin_role() in ('admin', 'owner'));

create or replace function public.validate_withdrawal_key(p_user_id uuid, p_code text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    auth.uid() = p_user_id
    and exists (
      select 1
      from public.access_keys
      where user_id = p_user_id
        and code = upper(btrim(p_code))
        and status = 'active'
        and uses_remaining > 0
        and uses_remaining <= uses_total
        and (valid_until is null or valid_until > now())
    );
$$;

revoke all on public.access_keys from anon;
revoke all on public.access_key_payments from anon;
revoke all on public.access_products from anon;
grant select on public.access_keys to authenticated;
grant select on public.access_key_payments to authenticated;

commit;
