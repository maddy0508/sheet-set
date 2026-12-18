-- Only for the isolated pre-release migration recovery exercise.
begin;
drop function public.read_job_page(text,integer);
drop trigger job_change_cursor on public.jobs;
drop function sheet_set_private.assign_job_change();
alter table public.jobs drop column sync_revision;
drop sequence sheet_set_private.job_change_sequence;
commit;
do $$ begin
 if not exists(select 1 from public.jobs where revision=7 and notes='Preserve me') then raise exception 'Cursor rollback lost source job';end if;
end $$;
