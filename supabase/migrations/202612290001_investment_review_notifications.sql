begin;

create or replace function public.admin_review_investment_order(
  p_order_id uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_order public.investment_orders%rowtype;
  v_new_status text;
  v_decision text;
begin
  if not public.is_redpay_admin() then
    raise exception 'Administrator permission required';
  end if;

  select *
    into v_order
  from public.investment_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Investment order not found';
  end if;

  if v_order.status <> 'payment_submitted' then
    raise exception 'This investment is not awaiting payment review';
  end if;

  if p_approve and v_order.payment_proof_path is null then
    raise exception 'Payment proof is required before approval';
  end if;

  v_new_status := case when p_approve then 'active' else 'rejected' end;
  v_decision := case when p_approve then 'approved' else 'rejected' end;

  update public.investment_orders
  set status = v_new_status,
      starts_at = case when p_approve then now() else null end,
      matures_at = case
        when p_approve then now() + make_interval(days => v_order.duration_days)
        else null
      end,
      admin_note = coalesce(p_note, ''),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = p_order_id;

  insert into public.notifications (
    user_id,
    title,
    message,
    notification_type,
    data
  )
  values (
    v_order.user_id,
    case
      when p_approve then 'Investment request approved'
      else 'Investment request rejected'
    end,
    case
      when p_approve then
        'Your investment order for ' || v_order.plan_name || ' has been approved.'
      else
        'Your investment order for ' || v_order.plan_name || ' was rejected.' ||
          case
            when nullif(btrim(p_note), '') is not null
              then ' Reason: ' || btrim(p_note)
            else ''
          end
    end,
    case
      when p_approve then 'investment_approved'
      else 'investment_rejected'
    end,
    jsonb_build_object(
      'eventId', 'investment:' || v_order.id::text || ':' || v_decision,
      'investmentOrderId', v_order.id,
      'orderId', v_order.id,
      'investmentId', v_order.id,
      'planName', v_order.plan_name,
      'reference', coalesce(nullif(btrim(v_order.payment_reference), ''), v_order.id::text),
      'reason', case
        when p_approve then null
        else nullif(btrim(p_note), '')
      end,
      'decision', v_decision,
      'status', v_new_status,
      'principalNgn', v_order.principal_ngn
    )
  );

  return jsonb_build_object(
    'id', p_order_id,
    'status', v_new_status,
    'decision', v_decision,
    'plan_name', v_order.plan_name
  );
end;
$function$;

notify pgrst, 'reload schema';

commit;
