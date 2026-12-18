begin;
create table sheet_set_private.derived_histories(
 owner_id uuid not null,job_id uuid not null,payload jsonb not null,
 primary key(owner_id,job_id),foreign key(owner_id,job_id) references public.jobs(owner_id,id)
);
alter table sheet_set_private.derived_histories enable row level security;
revoke all on sheet_set_private.derived_histories from public,anon,authenticated,service_role;
create function public.read_derived_histories() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(payload order by job_id),'[]'::jsonb) into result from sheet_set_private.derived_histories where owner_id=actor;
 if octet_length(result::text)>16000000 then raise exception 'Derived snapshot limit' using errcode='22023'; end if;
 return result;
end $$;
create function public.put_derived_history(p_history jsonb,p_expected jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); jid uuid; prior jsonb; roof jsonb; item jsonb; seq bigint; k text; n int; source jsonb;
begin
 if actor is null then raise exception 'Operator access required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator access required' using errcode='42501'; end if;
 if jsonb_typeof(p_history) is distinct from 'object' or octet_length(p_history::text)>1000000 or jsonb_typeof(p_history->'takeoffs') is distinct from 'array' or jsonb_typeof(p_history->'estimates') is distinct from 'array' or (select count(*) from jsonb_object_keys(p_history))<>3 then raise exception 'Invalid derived history' using errcode='22023'; end if;
 jid:=(p_history->>'jobId')::uuid;
 if jid is null or not exists(select 1 from public.jobs where owner_id=actor and id=jid) then raise exception 'Unknown job' using errcode='22023'; end if;
 select payload into roof from sheet_set_private.capture_histories where owner_id=actor and job_id=jid and kind='roof';
 if roof is null then raise exception 'Missing source roof' using errcode='22023'; end if;
 select payload into prior from sheet_set_private.derived_histories where owner_id=actor and job_id=jid;
 if prior=p_history then return jsonb_build_object('status','applied'); end if;
 if prior is distinct from nullif(p_expected,'null'::jsonb) then return jsonb_build_object('status','conflict'); end if;
 foreach k in array array['takeoffs','estimates'] loop
  n:=jsonb_array_length(p_history->k);
  if n>100 or (k='takeoffs' and n=0) then raise exception 'Revision limit' using errcode='22023'; end if;
  if prior is not null and (n<jsonb_array_length(prior->k) or exists(select 1 from jsonb_array_elements(prior->k) with ordinality as x(value,idx) where x.value is distinct from (p_history->k->((x.idx-1)::int)))) then return jsonb_build_object('status','conflict'); end if;
  if (select count(distinct value->>'id') from jsonb_array_elements(p_history->k))<>n then raise exception 'Duplicate revision' using errcode='22023'; end if;
  for item,seq in select value,ordinality from jsonb_array_elements(p_history->k) with ordinality loop
   if jsonb_typeof(item) is distinct from 'object' or (item->>'jobId')::uuid is distinct from jid or (item->>'id')::uuid is null or item->'revision' is distinct from to_jsonb(seq) or item->>'status' is distinct from 'draft' then raise exception 'Invalid revision' using errcode='22023'; end if;
   if k='takeoffs' then
    if item->>'algorithm' is distinct from 'convex-strip-v1' or jsonb_typeof(item->'result') is distinct from 'object' or jsonb_typeof(item->'settings') is distinct from 'object' or not exists(select 1 from jsonb_array_elements(roof->'rows') r where r->>'id'=item->>'measurementId' and r->'revision'=item->'measurementRevision' and r->>'source'='manual-field') then raise exception 'Missing supported roof revision' using errcode='22023'; end if;
   else
    select r into source from jsonb_array_elements(p_history->'takeoffs') r where r->>'id'=item->>'takeoffId';
    if source is null or source->>'measurementId' is distinct from item->>'measurementId' or jsonb_typeof(item->'lines') is distinct from 'array' or jsonb_typeof(item->'profile') is distinct from 'object' or jsonb_typeof(item->'manualCharges') is distinct from 'array' or jsonb_typeof(item->'totalCents') is distinct from 'number' or jsonb_typeof(item->'subtotalCents') is distinct from 'number' or jsonb_typeof(item->'taxCents') is distinct from 'number' or (item->>'totalCents')::numeric<>(item->>'subtotalCents')::numeric+(item->>'taxCents')::numeric or (item->>'subtotalCents')::numeric<0 or (item->>'taxCents')::numeric<0 then raise exception 'Invalid estimate reference or totals' using errcode='22023'; end if;
   end if;
  end loop;
 end loop;
 insert into sheet_set_private.derived_histories(owner_id,job_id,payload) values(actor,jid,p_history) on conflict(owner_id,job_id) do update set payload=excluded.payload;
 return jsonb_build_object('status','applied');
end $$;
revoke all on function public.read_derived_histories(),public.put_derived_history(jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_derived_histories(),public.put_derived_history(jsonb,jsonb) to authenticated;
commit;
