-- Add optional capture provenance without rewriting prior evidence or grants.
create or replace function public.put_image_evidence_chunk(p_metadata jsonb,p_index integer,p_base64 text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); eid uuid; jid uuid; sz int; expected int; parts int; old sheet_set_private.image_evidence%rowtype; b bytea; previous bytea; aggregate_bytes bytea; received int; capture jsonb; capture_date text;
begin
 if actor is null then raise exception 'Operator access required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator access required' using errcode='42501'; end if;
 if jsonb_typeof(p_metadata) is distinct from 'object' or octet_length(p_metadata::text)>12000 or not(p_metadata ?& array['id','jobId','createdAt','filename','widthPx','heightPx','micrometresPerPixel','sourceName','licence','displayAndMeasureAllowed','aiAllowed','sha256','sizeBytes','mimeType']) or (select count(*) from jsonb_object_keys(p_metadata))<>14+(case when p_metadata ? 'capture' then 1 else 0 end) then raise exception 'Invalid image metadata' using errcode='22023'; end if;
 if exists(select 1 from unnest(array['id','jobId','createdAt','filename','sourceName','licence','sha256','mimeType']) k where jsonb_typeof(p_metadata->k) is distinct from 'string') or exists(select 1 from unnest(array['widthPx','heightPx','micrometresPerPixel','sizeBytes']) k where jsonb_typeof(p_metadata->k) is distinct from 'number' or (p_metadata->>k)!~'^[0-9]+$') or p_metadata->'displayAndMeasureAllowed' is distinct from 'true'::jsonb or jsonb_typeof(p_metadata->'aiAllowed') is distinct from 'boolean' then raise exception 'Invalid image permission or metadata' using errcode='22023'; end if;
 eid:=(p_metadata->>'id')::uuid; jid:=(p_metadata->>'jobId')::uuid; sz:=(p_metadata->>'sizeBytes')::int;
 if not exists(select 1 from public.jobs where owner_id=actor and id=jid) or sz not between 1 and 10000000 or length(trim(p_metadata->>'filename')) not between 1 and 255 or length(trim(p_metadata->>'sourceName')) not between 1 and 240 or length(trim(p_metadata->>'licence')) not between 1 and 1000 or (p_metadata->>'sha256')!~'^[0-9a-f]{64}$' or p_metadata->>'mimeType' not in ('image/png','image/jpeg','image/webp') or (p_metadata->>'widthPx')::int not between 1 and 4096 or (p_metadata->>'heightPx')::int not between 1 and 4096 or (p_metadata->>'widthPx')::bigint*(p_metadata->>'heightPx')::bigint>16000000 or (p_metadata->>'micrometresPerPixel')::int not between 1 and 1000000 or greatest((p_metadata->>'widthPx')::bigint,(p_metadata->>'heightPx')::bigint)*(p_metadata->>'micrometresPerPixel')::bigint>1000000000 then raise exception 'Invalid image calibration or job' using errcode='22023'; end if;
 perform (p_metadata->>'createdAt')::timestamptz;
 if p_metadata ? 'capture' then
  capture:=p_metadata->'capture';
  if jsonb_typeof(capture) is distinct from 'object' or capture='{}'::jsonb then raise exception 'Invalid image capture metadata' using errcode='22023'; end if;
  if exists (select 1 from jsonb_object_keys(capture) k where k not in ('providerImageId','capturedOn','horizontalAccuracyMm','limitations')) then raise exception 'Unknown image capture metadata' using errcode='22023'; end if;
  if capture ? 'providerImageId' and (jsonb_typeof(capture->'providerImageId') is distinct from 'string' or length(trim(capture->>'providerImageId')) not between 1 and 120) then raise exception 'Invalid provider image ID' using errcode='22023'; end if;
  if capture ? 'limitations' and (jsonb_typeof(capture->'limitations') is distinct from 'string' or length(trim(capture->>'limitations')) not between 1 and 500) then raise exception 'Invalid image limitations' using errcode='22023'; end if;
  if capture ? 'capturedOn' then
   capture_date:=capture->>'capturedOn';
   if jsonb_typeof(capture->'capturedOn') is distinct from 'string' or capture_date!~'^\d{4}-\d{2}-\d{2}$' or to_char(capture_date::date,'YYYY-MM-DD')<>capture_date then raise exception 'Invalid image capture date' using errcode='22023'; end if;
  end if;
  if capture ? 'horizontalAccuracyMm' then
   if jsonb_typeof(capture->'horizontalAccuracyMm') is distinct from 'number' or (capture->>'horizontalAccuracyMm') !~ '^[0-9]{1,7}$' then raise exception 'Invalid horizontal accuracy' using errcode='22023'; end if;
   if (capture->>'horizontalAccuracyMm')::int not between 1 and 1000000 then raise exception 'Invalid horizontal accuracy' using errcode='22023'; end if;
  end if;
 end if;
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
