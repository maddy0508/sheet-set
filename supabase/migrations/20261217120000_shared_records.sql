begin;
create table sheet_set_private.shared_records(
 owner_id uuid not null references sheet_set_private.operator(owner_id),
 kind text not null check(kind in ('business','profile')),
 record_id text not null,
 payload jsonb not null,
 primary key(owner_id,kind,record_id)
);
alter table sheet_set_private.shared_records enable row level security;
revoke all on sheet_set_private.shared_records from public,anon,authenticated,service_role;
create function public.read_shared_records() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(payload order by kind,record_id),'[]'::jsonb) into result from sheet_set_private.shared_records where owner_id=actor;
 return result;
end $$;
create function public.put_shared_record(p_record jsonb,p_expected jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); k text; rid text; v jsonb; d jsonb; prior jsonb; field text; rate jsonb; rev numeric;
begin
 if actor is null then raise exception 'Operator access required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator access required' using errcode='42501'; end if;
 k:=p_record->>'kind';rid:=p_record->>'id';v:=p_record->'value';
 if jsonb_typeof(p_record) is distinct from 'object' or octet_length(p_record::text)>100000 or jsonb_typeof(v) is distinct from 'object' or k is null or rid is null or v->>'id' is distinct from rid or jsonb_typeof(v->'revision') is distinct from 'number' then raise exception 'Invalid record' using errcode='22023'; end if;
 rev:=(v->>'revision')::numeric;
 if rev<>trunc(rev) or rev<1 or rev>1000000 then raise exception 'Invalid revision' using errcode='22023'; end if;
 if k='business' and rid='business' then
  d:=v->'details';
  if jsonb_typeof(d) is distinct from 'object' or (select count(*) from jsonb_object_keys(d))<>7 then raise exception 'Invalid details' using errcode='22023'; end if;
  foreach field in array array['businessName','abn','address','email','phone','paymentDetails','invoiceTerms'] loop
   if jsonb_typeof(d->field) is distinct from 'string' or length(d->>field)>10000 then raise exception 'Invalid business field' using errcode='22023'; end if;
  end loop;
  if (select count(*) from jsonb_object_keys(v))<>3 then raise exception 'Unexpected fields' using errcode='22023'; end if;
 elsif k='profile' and rid~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then
  if (select count(*) from jsonb_object_keys(v))<>6 or jsonb_typeof(v->'name') is distinct from 'string' or length(btrim(v->>'name')) not between 1 and 160 or jsonb_typeof(v->'coverWidthMm') is distinct from 'number' or (v->>'coverWidthMm')::numeric not between 1 and 10000 or (v->>'coverWidthMm')::numeric<>trunc((v->>'coverWidthMm')::numeric) then raise exception 'Invalid profile' using errcode='22023'; end if;
  foreach field in array array['sheetRateCents','cappingRateCents'] loop
   rate:=v->field;
   if rate is null or jsonb_typeof(rate) not in ('number','null') then raise exception 'Invalid rate' using errcode='22023'; end if;
   if jsonb_typeof(rate)='number' and ((rate#>>'{}')::numeric not between 0 and 999999999 or (rate#>>'{}')::numeric<>trunc((rate#>>'{}')::numeric)) then raise exception 'Invalid rate' using errcode='22023'; end if;
  end loop;
 else raise exception 'Unsupported shared record' using errcode='22023'; end if;
 if (select count(*) from jsonb_object_keys(p_record))<>3 then raise exception 'Unexpected fields' using errcode='22023'; end if;
 select payload into prior from sheet_set_private.shared_records where owner_id=actor and kind=k and record_id=rid;
 if prior=p_record then return jsonb_build_object('status','applied','record',prior); end if;
 if prior is distinct from nullif(p_expected,'null'::jsonb) or (prior is not null and rev<=(prior#>>'{value,revision}')::numeric) then return jsonb_build_object('status','conflict'); end if;
 if prior is null and (select count(*) from sheet_set_private.shared_records where owner_id=actor)>=1001 then raise exception 'Record limit' using errcode='22023'; end if;
 insert into sheet_set_private.shared_records(owner_id,kind,record_id,payload) values(actor,k,rid,p_record) on conflict(owner_id,kind,record_id) do update set payload=excluded.payload;
 return jsonb_build_object('status','applied','record',p_record);
end $$;
revoke all on function public.read_shared_records(),public.put_shared_record(jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_shared_records(),public.put_shared_record(jsonb,jsonb) to authenticated;
commit;
