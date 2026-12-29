begin;

create or replace function public.notify_payment_review_decision()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_payment_type text;
  v_decision text;
  v_notification_type text;
  v_event_id text;
  v_payment_label text;
  v_item_name text;
  v_reference text;
  v_admin_note text;
  v_message text;
  v_row jsonb;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  v_row := to_jsonb(new);
  v_decision := lower(btrim(coalesce(new.status, '')));
  if v_decision not in ('approved', 'rejected') then
    return new;
  end if;

  if tg_table_name = 'access_key_payments' then
    v_payment_type := 'access-key';
    v_payment_label := 'access-key';
    if nullif(v_row->>'product_id', '') is not null then
      select name
        into v_item_name
      from public.access_products
      where id = (v_row->>'product_id')::uuid;
    end if;
  elsif tg_table_name = 'payment_submissions' then
    v_payment_type := 'membership';
    v_payment_label := 'membership';
    if nullif(v_row->>'plan_id', '') is not null then
      select plan_name
        into v_item_name
      from public.membership_plans
      where id = (v_row->>'plan_id')::uuid;
    end if;
  else
    raise exception 'Unsupported payment review table: %', tg_table_name;
  end if;

  v_item_name := coalesce(nullif(v_item_name, ''), v_payment_label || ' plan');
  v_reference := coalesce(
    nullif(btrim(v_row->>'payment_reference'), ''),
    nullif(btrim(v_row->>'reference'), ''),
    new.id::text
  );
  v_admin_note := coalesce(
    nullif(btrim(v_row->>'admin_note'), ''),
    nullif(btrim(v_row->>'rejection_reason'), ''),
    ''
  );
  v_notification_type := 'payment_' || v_decision;
  v_event_id := 'payment:' || v_payment_type || ':' || new.id::text || ':' || v_decision;
  v_message := 'Your payment for ' || v_item_name || ' has been ' ||
    case when v_decision = 'approved' then 'approved successfully.' else 'rejected.' end;
  if v_decision = 'rejected' and v_admin_note <> '' then
    v_message := v_message || ' Reason: ' || v_admin_note;
  end if;

  if exists (
    select 1
    from public.notifications as notification
    where notification.user_id = new.user_id
      and notification.notification_type = v_notification_type
      and notification.data->>'eventId' = v_event_id
  ) then
    return new;
  end if;

  insert into public.notifications (
    user_id,
    title,
    message,
    notification_type,
    data
  )
  values (
    new.user_id,
    case
      when v_decision = 'approved' then 'Payment approved'
      else 'Payment rejected'
    end,
    v_message,
    v_notification_type,
    jsonb_build_object(
      'eventId', v_event_id,
      'paymentId', new.id,
      'paymentType', v_payment_type,
      'itemName', v_item_name,
      'reference', v_reference,
      'reason', nullif(v_admin_note, '')
    )
  );

  return new;
end;
$function$;

drop trigger if exists membership_payment_review_notification
  on public.payment_submissions;
create trigger membership_payment_review_notification
  after update of status on public.payment_submissions
  for each row
  execute function public.notify_payment_review_decision();

drop trigger if exists access_key_payment_review_notification
  on public.access_key_payments;
create trigger access_key_payment_review_notification
  after update of status on public.access_key_payments
  for each row
  execute function public.notify_payment_review_decision();

revoke all on function public.notify_payment_review_decision()
  from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
