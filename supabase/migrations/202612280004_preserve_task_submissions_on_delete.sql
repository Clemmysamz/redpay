alter table public.user_task_completions
  drop constraint if exists user_task_completions_task_id_fkey;

alter table public.user_task_completions
  add constraint user_task_completions_task_id_fkey
  foreign key (task_id)
  references public.daily_tasks(id)
  on delete restrict;
