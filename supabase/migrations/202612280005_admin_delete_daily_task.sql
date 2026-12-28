create or replace function public.admin_delete_daily_task(p_task_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  deleted_submissions integer;
  deleted_task uuid;
begin
  delete from public.user_task_completions
  where task_id = p_task_id;

  get diagnostics deleted_submissions = row_count;

  delete from public.daily_tasks
  where id = p_task_id
  returning id into deleted_task;

  if deleted_task is null then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'success', true,
    'deleted_task_id', deleted_task,
    'deleted_submissions', deleted_submissions
  );
end;
$$;

revoke all on function public.admin_delete_daily_task(uuid)
  from public, anon, authenticated;

grant execute on function public.admin_delete_daily_task(uuid)
  to service_role;

notify pgrst, 'reload schema';
