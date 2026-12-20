begin;
create function public.read_job_snapshot() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 select jsonb_agg(jsonb_build_object(
 'job',jsonb_build_object('id',j.id,'customerId',j.customer_id,'propertyId',j.property_id,'status',j.status,'revision',j.revision,'notes',j.notes,'createdAt',j.created_at,'activity',j.activity),
 'customer',jsonb_build_object('id',c.id,'name',c.name),
 'property',jsonb_build_object('id',p.id,'address',p.address)) order by j.id)
 into result from public.jobs j join public.customers c on c.owner_id=j.owner_id and c.id=j.customer_id join public.properties p on p.owner_id=j.owner_id and p.id=j.property_id where j.owner_id=actor;
 result:=coalesce(result,'[]'::jsonb);
 if jsonb_array_length(result)>5000 or octet_length(result::text)>16000000 then raise exception 'Job snapshot limit exceeded' using errcode='22023'; end if;
 return result;
end $$;
revoke all on function public.read_job_snapshot() from public,anon,authenticated,service_role;
grant execute on function public.read_job_snapshot() to authenticated;
commit;
