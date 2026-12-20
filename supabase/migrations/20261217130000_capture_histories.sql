begin;
create table sheet_set_private.capture_histories(
 owner_id uuid not null,job_id uuid not null,kind text not null check(kind in ('roof','location')),payload jsonb not null,
 primary key(owner_id,job_id,kind),
 foreign key(owner_id,job_id) references public.jobs(owner_id,id)
);
alter table sheet_set_private.capture_histories enable row level security;
revoke all on sheet_set_private.capture_histories from public,anon,authenticated,service_role;
create function public.read_capture_histories() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(payload order by job_id,kind),'[]'::jsonb) into result from sheet_set_private.capture_histories where owner_id=actor;
 if octet_length(result::text)>16000000 then raise exception 'Capture snapshot limit' using errcode='22023'; end if;
 return result;
end $$;
create function public.put_capture_history(p_history jsonb,p_expected jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); jid uuid; k text; prior jsonb; item jsonb; seq bigint; n int;
begin
 if actor is null then raise exception 'Operator access required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator access required' using errcode='42501'; end if;
 if jsonb_typeof(p_history) is distinct from 'object' or octet_length(p_history::text)>1000000 or jsonb_typeof(p_history->'rows') is distinct from 'array' then raise exception 'Invalid capture history' using errcode='22023'; end if;
 jid:=(p_history->>'jobId')::uuid;k:=p_history->>'kind';n:=jsonb_array_length(p_history->'rows');
 if jid is null or k is null or k not in ('roof','location') or n not between 1 and 100 or (select count(*) from jsonb_object_keys(p_history))<>3 or not exists(select 1 from public.jobs where owner_id=actor and id=jid) then raise exception 'Invalid capture owner or identity' using errcode='22023'; end if;
 for item,seq in select value,ordinality from jsonb_array_elements(p_history->'rows') with ordinality loop
  if jsonb_typeof(item) is distinct from 'object' or (item->>'jobId')::uuid is distinct from jid or (item->>'id')::uuid is null or item->'revision' is distinct from to_jsonb(seq) then raise exception 'Invalid capture sequence' using errcode='22023'; end if;
  if k='roof' and (item->>'source' is distinct from 'manual-field' or item->>'frame' is distinct from 'local-mm' or item->>'status' is distinct from 'draft' or item ?| array['imageEvidenceId','aiOutline','proposalJson','proposalSource'] or jsonb_typeof(item->'measurement') is distinct from 'object' or jsonb_typeof(item->'vertices') is distinct from 'array') then raise exception 'Unsupported roof source' using errcode='22023'; end if;
  if k='location' and (coalesce(item->>'source','') not in ('manual-locator','vicmap-address') or item->>'crs' is distinct from 'EPSG:4326' or jsonb_typeof(item->'latitude') is distinct from 'number' or jsonb_typeof(item->'longitude') is distinct from 'number' or (item->>'latitude')::numeric not between -44 and -10 or (item->>'longitude')::numeric not between 112 and 154) then raise exception 'Invalid locator' using errcode='22023'; end if;
 end loop;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_history->'rows'))<>n then raise exception 'Duplicate capture IDs' using errcode='22023'; end if;
 select payload into prior from sheet_set_private.capture_histories where owner_id=actor and job_id=jid and kind=k;
 if prior=p_history then return jsonb_build_object('status','applied'); end if;
 if prior is distinct from nullif(p_expected,'null'::jsonb) then return jsonb_build_object('status','conflict'); end if;
 if prior is not null and (n<=jsonb_array_length(prior->'rows') or exists(select 1 from jsonb_array_elements(prior->'rows') with ordinality as x(value,idx) where x.value is distinct from (p_history->'rows'->((x.idx-1)::int)))) then return jsonb_build_object('status','conflict'); end if;
 insert into sheet_set_private.capture_histories(owner_id,job_id,kind,payload) values(actor,jid,k,p_history) on conflict(owner_id,job_id,kind) do update set payload=excluded.payload;
 return jsonb_build_object('status','applied');
end $$;
revoke all on function public.read_capture_histories(),public.put_capture_history(jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_capture_histories(),public.put_capture_history(jsonb,jsonb) to authenticated;
commit;
