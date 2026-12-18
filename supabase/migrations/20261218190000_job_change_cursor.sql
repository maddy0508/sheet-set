begin;
create sequence sheet_set_private.job_change_sequence as bigint;
alter table public.jobs add column sync_revision bigint;
update public.jobs set sync_revision=nextval('sheet_set_private.job_change_sequence');
alter table public.jobs alter column sync_revision set not null;
create unique index jobs_sync_revision on public.jobs(owner_id,sync_revision);
revoke all on sequence sheet_set_private.job_change_sequence from public,anon,authenticated,service_role;
create function sheet_set_private.assign_job_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 -- All authorised writes to a job already lock this singleton. Allocate only
 -- while holding it, so a lower cursor cannot commit after a higher one.
 perform 1 from sheet_set_private.operator where owner_id=new.owner_id for update;
 new.sync_revision:=nextval('sheet_set_private.job_change_sequence');
 return new;
end $$;
revoke all on function sheet_set_private.assign_job_change() from public,anon,authenticated,service_role;
create trigger job_change_cursor before insert or update on public.jobs
for each row execute function sheet_set_private.assign_job_change();

create function public.read_job_page(p_after text,p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 if p_after is null or p_after !~ '^(0|[1-9][0-9]{0,18})$' or p_limit is null or p_limit not between 1 and 100 then raise exception 'Invalid job cursor' using errcode='22023'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('cursor',r.sync_revision::text,'record',jsonb_build_object(
 'job',jsonb_build_object('id',r.id,'customerId',r.customer_id,'propertyId',r.property_id,'status',r.status,'revision',r.revision,'notes',r.notes,'createdAt',r.created_at,'activity',r.activity),
 'customer',jsonb_build_object('id',r.customer_id,'name',r.name),
 'property',jsonb_build_object('id',r.property_id,'address',r.address))) order by r.sync_revision),'[]'::jsonb)
 into result from (
  select j.*,c.name,p.address from public.jobs j
  join public.customers c on c.owner_id=j.owner_id and c.id=j.customer_id
  join public.properties p on p.owner_id=j.owner_id and p.id=j.property_id
  where j.owner_id=actor and j.sync_revision>p_after::bigint
  order by j.sync_revision limit p_limit
 ) r;
 if octet_length(result::text)>16000000 then raise exception 'Job page limit exceeded' using errcode='22023'; end if;
 return result;
end $$;
revoke all on function public.read_job_page(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.read_job_page(text,integer) to authenticated;
commit;
