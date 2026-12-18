begin;
-- Single-operator bounded evidence store. Each request is <= 1 MB raw; only
-- complete SHA-256 verified transfers appear in the owner manifest.
create table sheet_set_private.image_evidence(
 owner_id uuid not null, id uuid not null, job_id uuid not null,
 metadata jsonb not null, size_bytes integer not null check(size_bytes between 1 and 10000000),
 complete boolean not null default false, primary key(owner_id,id),
 foreign key(owner_id,job_id) references public.jobs(owner_id,id)
);
create table sheet_set_private.image_evidence_chunks(
 owner_id uuid not null, evidence_id uuid not null, chunk_index integer not null check(chunk_index between 0 and 9),
 bytes bytea not null check(octet_length(bytes) between 1 and 1000000),
 primary key(owner_id,evidence_id,chunk_index),
 foreign key(owner_id,evidence_id) references sheet_set_private.image_evidence(owner_id,id) on delete cascade
);
alter table sheet_set_private.image_evidence enable row level security;
alter table sheet_set_private.image_evidence_chunks enable row level security;
revoke all on sheet_set_private.image_evidence,sheet_set_private.image_evidence_chunks from public,anon,authenticated,service_role;

create function public.read_image_evidence_manifest() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(metadata order by id),'[]'::jsonb) into result from sheet_set_private.image_evidence where owner_id=actor and complete;
 return result;
end $$;

create function public.put_image_evidence_chunk(p_metadata jsonb,p_index integer,p_base64 text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); eid uuid; jid uuid; sz int; expected int; parts int; old sheet_set_private.image_evidence%rowtype; b bytea; previous bytea; aggregate_bytes bytea; received int;
begin
 if actor is null then raise exception 'Operator access required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator access required' using errcode='42501'; end if;
 if jsonb_typeof(p_metadata) is distinct from 'object' or octet_length(p_metadata::text)>12000 or not(p_metadata ?& array['id','jobId','createdAt','filename','widthPx','heightPx','micrometresPerPixel','sourceName','licence','displayAndMeasureAllowed','aiAllowed','sha256','sizeBytes','mimeType']) or (select count(*) from jsonb_object_keys(p_metadata))<>14 then raise exception 'Invalid image metadata' using errcode='22023'; end if;
 if exists(select 1 from unnest(array['id','jobId','createdAt','filename','sourceName','licence','sha256','mimeType']) k where jsonb_typeof(p_metadata->k) is distinct from 'string') or exists(select 1 from unnest(array['widthPx','heightPx','micrometresPerPixel','sizeBytes']) k where jsonb_typeof(p_metadata->k) is distinct from 'number' or (p_metadata->>k)!~'^[0-9]+$') or p_metadata->'displayAndMeasureAllowed' is distinct from 'true'::jsonb or jsonb_typeof(p_metadata->'aiAllowed') is distinct from 'boolean' then raise exception 'Invalid image permission or metadata' using errcode='22023'; end if;
 eid:=(p_metadata->>'id')::uuid; jid:=(p_metadata->>'jobId')::uuid; sz:=(p_metadata->>'sizeBytes')::int;
 if not exists(select 1 from public.jobs where owner_id=actor and id=jid) or sz not between 1 and 10000000 or length(trim(p_metadata->>'filename')) not between 1 and 255 or length(trim(p_metadata->>'sourceName')) not between 1 and 240 or length(trim(p_metadata->>'licence')) not between 1 and 1000 or (p_metadata->>'sha256')!~'^[0-9a-f]{64}$' or p_metadata->>'mimeType' not in ('image/png','image/jpeg','image/webp') or (p_metadata->>'widthPx')::int not between 1 and 4096 or (p_metadata->>'heightPx')::int not between 1 and 4096 or (p_metadata->>'widthPx')::bigint*(p_metadata->>'heightPx')::bigint>16000000 or (p_metadata->>'micrometresPerPixel')::int not between 1 and 1000000 or greatest((p_metadata->>'widthPx')::bigint,(p_metadata->>'heightPx')::bigint)*(p_metadata->>'micrometresPerPixel')::bigint>1000000000 then raise exception 'Invalid image calibration or job' using errcode='22023'; end if;
 perform (p_metadata->>'createdAt')::timestamptz;
 parts:=(sz+999999)/1000000;
 if p_index is null or p_index<0 or p_index>=parts then raise exception 'Invalid image chunk index' using errcode='22023'; end if;
 expected:=least(1000000,sz-p_index*1000000);
 if p_base64 is null or length(p_base64)<>((expected+2)/3)*4 or p_base64 !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'Invalid image chunk encoding' using errcode='22023'; end if;
 b:=decode(p_base64,'base64');
 if octet_length(b)<>expected then raise exception 'Invalid image chunk size' using errcode='22023'; end if;
 select * into old from sheet_set_private.image_evidence where owner_id=actor and id=eid;
 if found then
  if old.metadata<>p_metadata then return jsonb_build_object('status','conflict'); end if;
 else
  if (select coalesce(sum(size_bytes),0)+sz>200000000 or count(*)>=1000 from sheet_set_private.image_evidence where owner_id=actor) then return jsonb_build_object('status','capacity'); end if;
  insert into sheet_set_private.image_evidence(owner_id,id,job_id,metadata,size_bytes) values(actor,eid,jid,p_metadata,sz);
 end if;
 select bytes into previous from sheet_set_private.image_evidence_chunks where owner_id=actor and evidence_id=eid and chunk_index=p_index;
 if found then
  if previous<>b then return jsonb_build_object('status','conflict'); end if;
 elsif coalesce(old.complete,false) then return jsonb_build_object('status','conflict');
 else
  insert into sheet_set_private.image_evidence_chunks(owner_id,evidence_id,chunk_index,bytes) values(actor,eid,p_index,b);
 end if;
 if coalesce(old.complete,false) then return jsonb_build_object('status','complete'); end if;
 select count(*) into received from sheet_set_private.image_evidence_chunks where owner_id=actor and evidence_id=eid;
 if received=parts then
  select string_agg(bytes,''::bytea order by chunk_index) into aggregate_bytes from sheet_set_private.image_evidence_chunks where owner_id=actor and evidence_id=eid;
  if octet_length(aggregate_bytes)<>sz or encode(sha256(aggregate_bytes),'hex')<>p_metadata->>'sha256' or
     (p_metadata->>'mimeType'='image/png' and substring(aggregate_bytes from 1 for 8)<>decode('89504e470d0a1a0a','hex')) or
     (p_metadata->>'mimeType'='image/jpeg' and substring(aggregate_bytes from 1 for 3)<>decode('ffd8ff','hex')) or
     (p_metadata->>'mimeType'='image/webp' and (substring(aggregate_bytes from 1 for 4)<>decode('52494646','hex') or substring(aggregate_bytes from 9 for 4)<>decode('57454250','hex'))) then
   -- Failed integrity check can never publish a manifest. Remove only this incomplete transfer.
   delete from sheet_set_private.image_evidence where owner_id=actor and id=eid and not complete;
   return jsonb_build_object('status','invalid');
  end if;
  update sheet_set_private.image_evidence set complete=true where owner_id=actor and id=eid;
  return jsonb_build_object('status','complete');
 end if;
 return jsonb_build_object('status','partial');
end $$;

create function public.read_image_evidence_chunk(p_id uuid,p_index integer) returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result text;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 select replace(encode(c.bytes,'base64'),chr(10),'') into result from sheet_set_private.image_evidence_chunks c join sheet_set_private.image_evidence m on m.owner_id=c.owner_id and m.id=c.evidence_id where m.owner_id=actor and m.complete and m.id=p_id and c.chunk_index=p_index;
 return result;
end $$;
revoke all on function public.read_image_evidence_manifest(),public.put_image_evidence_chunk(jsonb,integer,text),public.read_image_evidence_chunk(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.read_image_evidence_manifest(),public.put_image_evidence_chunk(jsonb,integer,text),public.read_image_evidence_chunk(uuid,integer) to authenticated;
CREATE OR REPLACE FUNCTION public.put_capture_history(p_history jsonb, p_expected jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if k='roof' then
   if item->>'frame' is distinct from 'local-mm' or item->>'status' is distinct from 'draft' or jsonb_typeof(item->'measurement') is distinct from 'object' or jsonb_typeof(item->'vertices') is distinct from 'array' then raise exception 'Invalid draft roof' using errcode='22023'; end if;
   if item->>'source'='manual-field' then
    if item ?| array['imageEvidenceId','aiOutline','proposalJson','proposalSource'] then raise exception 'Unexpected manual source metadata' using errcode='22023'; end if;
   elsif item->>'source'='calibrated-image' then
    if jsonb_typeof(item->'imageEvidenceId') is distinct from 'string' or item ?| array['proposalJson','proposalSource'] or not exists(select 1 from sheet_set_private.image_evidence e where e.owner_id=actor and e.job_id=jid and e.id=(item->>'imageEvidenceId')::uuid and e.complete) then raise exception 'Complete image evidence required' using errcode='22023'; end if;
    if item ? 'aiOutline' and (jsonb_typeof(item->'aiOutline') is distinct from 'object' or jsonb_typeof(item#>'{aiOutline,runJson}') is distinct from 'string' or jsonb_typeof(item#>'{aiOutline,candidateIndex}') is distinct from 'number' or (item#>>'{aiOutline,candidateIndex}')!~'^[0-9]+$' or not exists(select 1 from sheet_set_private.image_evidence e where e.owner_id=actor and e.id=(item->>'imageEvidenceId')::uuid and e.metadata->'aiAllowed'='true'::jsonb)) then raise exception 'AI source permission required' using errcode='22023'; end if;
   elsif item->>'source'='imported-model' then
    if item ?| array['imageEvidenceId','aiOutline'] or jsonb_typeof(item->'proposalJson') is distinct from 'string' or length(item->>'proposalJson') not between 1 and 300000 or jsonb_typeof(item->'proposalSource') is distinct from 'string' or length(trim(item->>'proposalSource')) not between 1 and 240 then raise exception 'Original model proposal required' using errcode='22023'; end if;
   else raise exception 'Unsupported roof source' using errcode='22023';
   end if;
  end if;
  if k='location' and (coalesce(item->>'source','') not in ('manual-locator','vicmap-address','gnaf-address') or item->>'crs' is distinct from 'EPSG:4326' or jsonb_typeof(item->'latitude') is distinct from 'number' or jsonb_typeof(item->'longitude') is distinct from 'number' or (item->>'latitude')::numeric not between -44 and -10 or (item->>'longitude')::numeric not between 112 and 154) then raise exception 'Invalid locator' using errcode='22023'; end if;
  if k='location' and item->>'source'='gnaf-address' and (jsonb_typeof(item->'addressId') is distinct from 'string' or item->>'addressId' not like 'olf:%' or length(item->>'addressId')>400 or coalesce(item->>'qualityCode','') not in ('exact','review') or coalesce(jsonb_typeof(item->'propertyId'),'missing') not in ('string','null') or length(item->>'propertyId')>200) then raise exception 'Invalid national address metadata' using errcode='22023'; end if;
 end loop;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_history->'rows'))<>n then raise exception 'Duplicate capture IDs' using errcode='22023'; end if;
 select payload into prior from sheet_set_private.capture_histories where owner_id=actor and job_id=jid and kind=k;
 if prior=p_history then return jsonb_build_object('status','applied'); end if;
 if prior is distinct from nullif(p_expected,'null'::jsonb) then return jsonb_build_object('status','conflict'); end if;
 if prior is not null and (n<=jsonb_array_length(prior->'rows') or exists(select 1 from jsonb_array_elements(prior->'rows') with ordinality as x(value,idx) where x.value is distinct from (p_history->'rows'->((x.idx-1)::int)))) then return jsonb_build_object('status','conflict'); end if;
 insert into sheet_set_private.capture_histories(owner_id,job_id,kind,payload) values(actor,jid,k,p_history) on conflict(owner_id,job_id,kind) do update set payload=excluded.payload;
 return jsonb_build_object('status','applied');
end $function$
;
CREATE OR REPLACE FUNCTION public.put_derived_history(p_history jsonb, p_expected jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    if item->>'algorithm' is distinct from 'convex-strip-v1' or jsonb_typeof(item->'result') is distinct from 'object' or jsonb_typeof(item->'settings') is distinct from 'object' or not exists(select 1 from jsonb_array_elements(roof->'rows') r where r->>'id'=item->>'measurementId' and r->'revision'=item->'measurementRevision' and r->>'source' in ('manual-field','calibrated-image','imported-model')) then raise exception 'Missing supported roof revision' using errcode='22023'; end if;
   else
    select r into source from jsonb_array_elements(p_history->'takeoffs') r where r->>'id'=item->>'takeoffId';
    if source is null or source->>'measurementId' is distinct from item->>'measurementId' or jsonb_typeof(item->'lines') is distinct from 'array' or jsonb_typeof(item->'profile') is distinct from 'object' or jsonb_typeof(item->'manualCharges') is distinct from 'array' or jsonb_typeof(item->'totalCents') is distinct from 'number' or jsonb_typeof(item->'subtotalCents') is distinct from 'number' or jsonb_typeof(item->'taxCents') is distinct from 'number' or (item->>'totalCents')::numeric<>(item->>'subtotalCents')::numeric+(item->>'taxCents')::numeric or (item->>'subtotalCents')::numeric<0 or (item->>'taxCents')::numeric<0 then raise exception 'Invalid estimate reference or totals' using errcode='22023'; end if;
   end if;
  end loop;
 end loop;
 insert into sheet_set_private.derived_histories(owner_id,job_id,payload) values(actor,jid,p_history) on conflict(owner_id,job_id) do update set payload=excluded.payload;
 return jsonb_build_object('status','applied');
end $function$
;
commit;
