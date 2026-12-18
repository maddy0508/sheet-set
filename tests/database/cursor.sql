-- Existing job has been mutated by jobs.sql; two more rows have identical server timestamps.
insert into public.customers values
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000011','Cursor fixture 1'),
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000012','Cursor fixture 2');
insert into public.properties values
 ('00000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000011','Fixture 1'),
 ('00000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000012','Fixture 2');
insert into public.jobs(owner_id,id,customer_id,property_id,status,created_at,updated_at) values
 ('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000011','30000000-0000-4000-8000-000000000011','draft','2026-12-18T00:00:00Z','2026-12-18T00:00:00Z'),
 ('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000012','20000000-0000-4000-8000-000000000012','30000000-0000-4000-8000-000000000012','draft','2026-12-18T00:00:00Z','2026-12-18T00:00:00Z');
do $$ begin
 if has_function_privilege('anon','public.read_job_page(text,integer)','EXECUTE') or has_function_privilege('service_role','public.read_job_page(text,integer)','EXECUTE') then raise exception 'Cursor RPC exposed';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin begin perform public.read_job_page('0',1);raise exception 'Nonowner pulled jobs';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare first jsonb; second jsonb; third jsonb; begin
 first:=public.read_job_page('0',1);second:=public.read_job_page(first#>>'{0,cursor}',1);third:=public.read_job_page(second#>>'{0,cursor}',1);
 if jsonb_array_length(first)<>1 or jsonb_array_length(second)<>1 or jsonb_array_length(third)<>1 or second#>>'{0,record,job,id}'=third#>>'{0,record,job,id}' or second#>>'{0,record,job,createdAt}'<>third#>>'{0,record,job,createdAt}' or public.read_job_page(third#>>'{0,cursor}',1)<>'[]'::jsonb then raise exception 'Tied timestamp page boundary lost a row';end if;
end $$;
reset role;
select 'Cursor pagination preserves tied timestamps and owner gating' as result;
