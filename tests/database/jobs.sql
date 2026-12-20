\set ON_ERROR_STOP on
insert into sheet_set_private.operator (owner_id) values ('00000000-0000-4000-8000-000000000001');
create function pg_temp.assert_true(value boolean, description text) returns void language plpgsql as $$
begin if value is distinct from true then raise exception 'FAIL: %',description; end if; end $$;
select pg_temp.assert_true(not has_function_privilege('anon','public.apply_job_mutation(jsonb)','EXECUTE'),'anonymous RPC denied');
select pg_temp.assert_true(not has_function_privilege('anon','public.current_sheet_set_operator()','EXECUTE'),'anonymous identity denied');
select pg_temp.assert_true(not has_function_privilege('service_role','public.apply_job_mutation(jsonb)','EXECUTE'),'service role RPC not exposed');
select pg_temp.assert_true(not has_table_privilege('authenticated','public.jobs','INSERT'),'direct job writes denied');
select pg_temp.assert_true(not has_table_privilege('authenticated','sheet_set_private.mutation_receipts','SELECT'),'receipts private');
select pg_temp.assert_true(not has_table_privilege('anon','public.jobs','SELECT'),'anonymous reads denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select pg_temp.assert_true(public.current_sheet_set_operator()='00000000-0000-4000-8000-000000000001'::uuid,'operator verified');
do $$
declare
  create_payload jsonb := '{"id":"10000000-0000-4000-8000-000000000001","type":"job.create","version":1,"customer":{"id":"20000000-0000-4000-8000-000000000001","name":"Example"},"property":{"id":"30000000-0000-4000-8000-000000000001","address":"Example Street"},"job":{"id":"40000000-0000-4000-8000-000000000001","customerId":"20000000-0000-4000-8000-000000000001","propertyId":"30000000-0000-4000-8000-000000000001","status":"draft","notes":"","createdAt":"2026-12-17T00:00:00Z"}}';
  update_payload jsonb;
  answer jsonb;
begin
  answer := public.apply_job_mutation(create_payload);
  perform pg_temp.assert_true(answer->>'status'='applied' and (answer->>'revision')::int=0,'create acknowledged');
  perform pg_temp.assert_true(public.apply_job_mutation(create_payload)=answer,'exact retry returns original receipt');
  perform pg_temp.assert_true((select count(*)=1 from public.jobs),'retry creates only one job');
  begin
    perform public.apply_job_mutation(jsonb_set(create_payload,'{job,notes}','"changed"'));
    raise exception 'FAIL: reused ID accepted';
  exception when sqlstate '22023' then null; end;
  update_payload := jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(create_payload,'{type}','"job.update"'),'{id}','"10000000-0000-4000-8000-000000000002"'),'{expectedRevision}','0'),'{job,revision}','1'),'{job,status}','"active"');
  answer := public.apply_job_mutation(update_payload);
  perform pg_temp.assert_true(answer->>'status'='applied' and (answer->>'revision')::int=1,'update acknowledged');
  perform pg_temp.assert_true(public.apply_job_mutation(update_payload)=answer,'update retry stable');
  perform pg_temp.assert_true((select revision=1 and status='active' and jsonb_array_length(activity)=1 from public.jobs),'update and activity atomic');
  answer := public.apply_job_mutation(jsonb_set(update_payload,'{id}','"10000000-0000-4000-8000-000000000003"'));
  perform pg_temp.assert_true(answer->>'status'='conflict' and (answer->>'revision')::int=1,'stale revision conflict');
  perform pg_temp.assert_true((select revision=1 from public.jobs),'conflict leaves record intact');
  begin
    perform public.apply_job_mutation(jsonb_set(jsonb_set(create_payload,'{id}','"10000000-0000-4000-8000-000000000004"'),'{job,customerId}','"20000000-0000-4000-8000-000000000009"'));
    raise exception 'FAIL: inconsistent link accepted';
  exception when sqlstate '22023' then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
select pg_temp.assert_true((select count(*)=0 from public.jobs),'other account sees no jobs');
select pg_temp.assert_true((select count(*)=0 from public.customers),'other account sees no customers');
select pg_temp.assert_true((select count(*)=0 from public.properties),'other account sees no properties');
do $$ begin
  begin perform public.current_sheet_set_operator(); raise exception 'FAIL: non-operator identity accepted'; exception when insufficient_privilege then null; end;
  begin perform public.apply_job_mutation('{}'); raise exception 'FAIL: non-operator mutation accepted';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  begin perform public.apply_job_mutation('{}'); raise exception 'FAIL: unauthenticated mutation accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'Database ownership and mutation checks passed' as result;

-- Inference reservation uses the same verified operator; denied accounts cannot burn quota.
select pg_temp.assert_true(not has_function_privilege('anon','public.reserve_roof_inference()','EXECUTE'),'anonymous inference denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin begin perform public.reserve_roof_inference(); raise exception 'FAIL: other account reserved AI'; exception when insufficient_privilege then null; end; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select pg_temp.assert_true(public.reserve_roof_inference(),'first reservation');
select pg_temp.assert_true(public.reserve_roof_inference(),'second reservation');
select pg_temp.assert_true(public.reserve_roof_inference(),'third reservation');
select pg_temp.assert_true(not public.reserve_roof_inference(),'daily pilot cap');
reset role;

select pg_temp.assert_true(not has_function_privilege('anon','public.read_job_snapshot()','EXECUTE'),'anonymous snapshot denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select pg_temp.assert_true(jsonb_array_length(public.read_job_snapshot())=1 and (public.read_job_snapshot()#>>'{0,job,revision}')::int=1,'complete joined snapshot');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin begin perform public.read_job_snapshot(); raise exception 'FAIL: nonoperator snapshot'; exception when insufficient_privilege then null; end; end $$;
reset role;

select pg_temp.assert_true(not has_function_privilege('anon','public.read_shared_records()','EXECUTE'),'anonymous shared read denied');
select pg_temp.assert_true(not has_table_privilege('authenticated','sheet_set_private.shared_records','UPDATE'),'direct shared update denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare a jsonb:='{"kind":"profile","id":"10000000-0000-4000-8000-000000000001","value":{"id":"10000000-0000-4000-8000-000000000001","revision":1,"name":"Fixture","coverWidthMm":762,"sheetRateCents":1200,"cappingRateCents":null}}'; b jsonb; begin
 b:=jsonb_set(jsonb_set(a,'{value,revision}','2'),'{value,sheetRateCents}','1300');
 perform pg_temp.assert_true(public.put_shared_record(a,null)->>'status'='applied','first shared write');
 perform pg_temp.assert_true(public.put_shared_record(a,null)->>'status'='applied','shared retry idempotent');
 perform pg_temp.assert_true(public.put_shared_record(b,null)->>'status'='conflict','no blind overwrite');
 perform pg_temp.assert_true(public.put_shared_record(b,a)->>'status'='applied','CAS update');
 perform pg_temp.assert_true(public.put_shared_record(a,b)->>'status'='conflict','no revision rollback');
 perform pg_temp.assert_true(public.read_shared_records()->0=b,'snapshot latest exact record');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin begin perform public.read_shared_records(); raise exception 'FAIL: nonoperator shared read'; exception when insufficient_privilege then null; end; end $$;
reset role;

select pg_temp.assert_true(not has_function_privilege('anon','public.read_capture_histories()','EXECUTE'),'anonymous capture denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare a jsonb:='{"kind":"location","jobId":"40000000-0000-4000-8000-000000000001","rows":[{"id":"50000000-0000-4000-8000-000000000001","jobId":"40000000-0000-4000-8000-000000000001","revision":1,"source":"manual-locator","crs":"EPSG:4326","longitude":144.28,"latitude":-36.76}]}'; b jsonb; begin
 b:=jsonb_set(a,'{rows}',(a->'rows')||jsonb_build_array(jsonb_set(jsonb_set(a#>'{rows,0}','{revision}','2'),'{id}','"50000000-0000-4000-8000-000000000002"')));
 perform pg_temp.assert_true(public.put_capture_history(a,null)->>'status'='applied','first capture');
 perform pg_temp.assert_true(public.put_capture_history(a,null)->>'status'='applied','capture retry');
 perform pg_temp.assert_true(public.put_capture_history(b,a)->>'status'='applied','append capture');
 perform pg_temp.assert_true(public.put_capture_history(a,b)->>'status'='conflict','no truncation');
 perform pg_temp.assert_true(public.read_capture_histories()->0=b,'preserved full history');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin begin perform public.read_capture_histories(); raise exception 'FAIL: nonoperator capture'; exception when insufficient_privilege then null; end; end $$;
reset role;

select pg_temp.assert_true(not has_function_privilege('anon','public.read_derived_histories()','EXECUTE'),'anonymous derived read denied');
select pg_temp.assert_true(not has_table_privilege('authenticated','sheet_set_private.derived_histories','UPDATE'),'direct derived update denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select pg_temp.assert_true(public.read_derived_histories()='[]'::jsonb,'initial derived snapshot empty');
do $$ begin begin perform public.put_derived_history('{"jobId":"40000000-0000-4000-8000-000000000001","takeoffs":[],"estimates":[]}',null); raise exception 'FAIL: missing source accepted'; exception when invalid_parameter_value then null; end; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin begin perform public.read_derived_histories(); raise exception 'FAIL: nonoperator derived read'; exception when insufficient_privilege then null; end; end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$
declare
 roof jsonb:='{"kind":"roof","jobId":"40000000-0000-4000-8000-000000000001","rows":[{"id":"50000000-0000-4000-8000-000000000010","jobId":"40000000-0000-4000-8000-000000000001","revision":1,"source":"manual-field","frame":"local-mm","status":"draft","measurement":{},"vertices":[]}]}';
 a jsonb:='{"jobId":"40000000-0000-4000-8000-000000000001","takeoffs":[{"id":"60000000-0000-4000-8000-000000000010","jobId":"40000000-0000-4000-8000-000000000001","revision":1,"status":"draft","algorithm":"convex-strip-v1","measurementId":"50000000-0000-4000-8000-000000000010","measurementRevision":1,"result":{},"settings":{}}],"estimates":[]}';
 b jsonb;
begin
 perform pg_temp.assert_true(public.put_capture_history(roof,null)->>'status'='applied','derived source fixture');
 perform pg_temp.assert_true(public.put_derived_history(a,null)->>'status'='applied','first derived write');
 perform pg_temp.assert_true(public.put_derived_history(a,null)->>'status'='applied','idempotent exact retry');
 b:=jsonb_set(a,'{estimates}','[{"id":"80000000-0000-4000-8000-000000000010","jobId":"40000000-0000-4000-8000-000000000001","revision":1,"status":"draft","takeoffId":"60000000-0000-4000-8000-000000000010","measurementId":"50000000-0000-4000-8000-000000000010","lines":[],"profile":{},"manualCharges":[],"subtotalCents":100,"taxCents":10,"totalCents":110}]');
 perform pg_temp.assert_true(public.put_derived_history(b,null)->>'status'='conflict','stale expected record rejected');
 perform pg_temp.assert_true(public.put_derived_history(b,a)->>'status'='applied','append estimate');
 perform pg_temp.assert_true(public.put_derived_history(a,b)->>'status'='conflict','history truncation rejected');
 perform pg_temp.assert_true(public.read_derived_histories()->0=b,'full derived history preserved');
 begin perform public.put_derived_history(jsonb_set(a,'{takeoffs,0,measurementId}','"missing"'),null); exception when invalid_parameter_value then null; end;
end $$;
reset role;

select pg_temp.assert_true(not has_function_privilege('anon','public.read_commercial_histories()','EXECUTE'),'anonymous commercial read denied');
select pg_temp.assert_true(not has_table_privilege('authenticated','sheet_set_private.commercial_histories','UPDATE'),'direct commercial update denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$
declare
 jid text:='40000000-0000-4000-8000-000000000001';
 q jsonb; a jsonb; b jsonb; c jsonb; p jsonb;
begin
 q:=jsonb_build_object('id','90000000-0000-4000-8000-000000000001','revision',1,'createdAt','2026-12-18T00:00:00Z','estimate',public.read_derived_histories()#>'{0,estimates,0}','customerName','Fixture','address','Fixture Rd','business',jsonb_build_object('businessName','Fixture roofing','abn','','address','','email','','phone','','paymentDetails','','invoiceTerms',''),'scope','Fixture scope');
 a:=jsonb_build_object('id',jid,'revision',1,'quotes',jsonb_build_array(q),'payments','[]'::jsonb);
 perform pg_temp.assert_true(public.put_commercial_history(a,null)->>'status'='applied','first quote');
 perform pg_temp.assert_true(public.put_commercial_history(a,null)->>'status'='applied','quote retry idempotent');
 b:=a||jsonb_build_object('revision',4,'acceptance',jsonb_build_object('quoteId',q->>'id','reference','Email','recordedAt','2026-12-18T00:00:00Z'),'invoice',jsonb_build_object('id','90000000-0000-4000-8000-000000000002','quoteId',q->>'id','createdAt','2026-12-18T00:00:00Z','quote',q),'issued',jsonb_build_object('number','TEST-1','recordedAt','2026-12-18T00:00:00Z'));
 perform pg_temp.assert_true(public.put_commercial_history(b,null)->>'status'='conflict','requires expected state');
 perform pg_temp.assert_true(public.put_commercial_history(b,a)->>'status'='applied','accept and issue exact source');
 perform pg_temp.assert_true(public.put_commercial_history(b,a)->>'status'='applied','invoice issuance retry idempotent');
 perform pg_temp.assert_true(jsonb_array_length(public.read_commercial_histories())=1 and (public.read_commercial_histories()#>>'{0,invoice,id}')='90000000-0000-4000-8000-000000000002','exactly one invoice remains');
 p:='{"id":"90000000-0000-4000-8000-000000000003","amountCents":50,"reference":"Fixture receipt","receivedDate":"2026-12-18","recordedAt":"2026-12-18T00:00:00Z"}';
 c:=b||jsonb_build_object('revision',5,'payments',jsonb_build_array(p));
 begin perform public.put_commercial_history(jsonb_set(c,'{payments,0,amountCents}','111'),b);raise exception 'FAIL: overpayment accepted';exception when invalid_parameter_value then null;end;
 perform pg_temp.assert_true(public.put_commercial_history(c,b)->>'status'='applied','record partial payment');
 perform pg_temp.assert_true(public.put_commercial_history(c,b)->>'status'='applied','payment retry idempotent');
 perform pg_temp.assert_true(public.put_commercial_history(b,c)->>'status'='conflict','no payment removal');
 perform pg_temp.assert_true(public.put_commercial_history(jsonb_set(c,'{payments,0,reference}','"Different receipt"'),c)->>'status'='conflict','no payment rewrite');
 perform pg_temp.assert_true(public.read_commercial_histories()->0=c,'exact ledger preserved');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin begin perform public.read_commercial_histories();raise exception 'FAIL: nonoperator commercial read';exception when insufficient_privilege then null;end;end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare prior jsonb; next jsonb; row jsonb; begin
 select x into prior from jsonb_array_elements(public.read_capture_histories()) x where x->>'kind'='location';
 row:=jsonb_build_object('id','50000000-0000-4000-8000-000000000003','jobId',prior->>'jobId','revision',3,'source','gnaf-address','crs','EPSG:4326','longitude',144.28,'latitude',-36.76,'addressId','olf:5 ROAD:144.28,-36.76','propertyId',null,'qualityCode','exact','address','5 Road','jobAddress','5 Road','confirmedAt','2026-12-18T00:00:00Z');
 next:=jsonb_set(prior,'{rows}',prior->'rows'||jsonb_build_array(row));
 begin perform public.put_capture_history(jsonb_set(next,'{rows,2,qualityCode}','"invalid"'),prior);raise exception 'FAIL: invalid locator accepted';exception when invalid_parameter_value then null;end;
 perform pg_temp.assert_true(public.put_capture_history(next,prior)->>'status'='applied','national address extends previous locator history');
 perform pg_temp.assert_true(public.put_capture_history(next,prior)->>'status'='applied','national locator retry idempotent');
end $$;
reset role;

select pg_temp.assert_true(not has_function_privilege('anon','public.read_invoice_template()','EXECUTE'),'anonymous template read denied');
select pg_temp.assert_true(not has_function_privilege('anon','public.put_invoice_template(text)','EXECUTE'),'anonymous template write denied');
select pg_temp.assert_true(not has_table_privilege('authenticated','sheet_set_private.invoice_template','INSERT'),'direct artwork insert denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select pg_temp.assert_true(public.read_invoice_template() is null,'initial template empty');
do $$ begin
 begin perform public.put_invoice_template('wrong');raise exception 'FAIL: malformed template';exception when invalid_parameter_value then null;end;
 begin perform public.put_invoice_template(replace(encode(decode(repeat('00',31174),'hex'),'base64'),chr(10),''));raise exception 'FAIL: substituted template';exception when invalid_parameter_value then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin
 begin perform public.read_invoice_template();raise exception 'FAIL: nonoperator template read';exception when insufficient_privilege then null;end;
 begin perform public.put_invoice_template('wrong');raise exception 'FAIL: nonoperator template write';exception when insufficient_privilege then null;end;
end $$;
reset role;

select pg_temp.assert_true(not has_function_privilege('anon','public.read_image_evidence_manifest()','EXECUTE'),'anonymous image manifest denied');
select pg_temp.assert_true(not has_function_privilege('anon','public.read_image_evidence_chunk(uuid,integer)','EXECUTE'),'anonymous image bytes denied');
select pg_temp.assert_true(not has_table_privilege('authenticated','sheet_set_private.image_evidence_chunks','SELECT'),'direct chunk read denied');
select pg_temp.assert_true(not has_table_privilege('authenticated','sheet_set_private.image_evidence','UPDATE'),'direct evidence overwrite denied');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$
declare jid text:='40000000-0000-4000-8000-000000000001'; eid text:='a0000000-0000-4000-8000-000000000001';
 b bytea:=decode('89504e470d0a1a0a'||repeat('ab',999992),'hex'); tail bytea:=decode('01','hex'); m jsonb; prior jsonb; next jsonb; row jsonb; d jsonb; later jsonb; t jsonb;
begin
 m:=jsonb_build_object('id',eid,'jobId',jid,'createdAt','2026-12-18T00:00:00Z','filename','fixture.png','widthPx',100,'heightPx',50,'micrometresPerPixel',100000,'sourceName','Fixture','licence','Owned','displayAndMeasureAllowed',true,'aiAllowed',false,'sha256',encode(sha256(b||tail),'hex'),'sizeBytes',1000001,'mimeType','image/png');
 perform pg_temp.assert_true(public.read_image_evidence_manifest()='[]'::jsonb,'initial image manifest empty');
 select x into prior from jsonb_array_elements(public.read_capture_histories()) x where x->>'kind'='roof' and x->>'jobId'=jid;
 row:=(prior->'rows'->0)||jsonb_build_object('id','50000000-0000-4000-8000-000000000099','revision',jsonb_array_length(prior->'rows')+1,'source','calibrated-image','imageEvidenceId',eid);
 next:=jsonb_set(prior,'{rows}',prior->'rows'||jsonb_build_array(row));
 begin perform public.put_capture_history(next,prior);raise exception 'FAIL: missing source';exception when invalid_parameter_value then null;end;
 perform pg_temp.assert_true(public.put_image_evidence_chunk(m,0,replace(encode(b,'base64'),chr(10),''))->>'status'='partial','first chunk staged');
 perform pg_temp.assert_true(public.read_image_evidence_manifest()='[]'::jsonb,'partial not visible');
 perform pg_temp.assert_true(public.read_image_evidence_chunk(eid::uuid,0) is null,'partial not readable');
 begin perform public.put_capture_history(next,prior);raise exception 'FAIL: incomplete source';exception when invalid_parameter_value then null;end;
 perform pg_temp.assert_true(public.put_image_evidence_chunk(m,0,replace(encode(b,'base64'),chr(10),''))->>'status'='partial','exact chunk retry');
 perform pg_temp.assert_true(public.put_image_evidence_chunk(m,1,encode(tail,'base64'))->>'status'='complete','all bytes verified');
 perform pg_temp.assert_true(public.read_image_evidence_manifest()->0=m,'complete metadata preserved');
 perform pg_temp.assert_true(decode(public.read_image_evidence_chunk(eid::uuid,0),'base64')=b,'exact original chunk');
 perform pg_temp.assert_true(public.put_image_evidence_chunk(m,1,encode(decode('02','hex'),'base64'))->>'status'='conflict','cannot rewrite bytes');
 perform pg_temp.assert_true(public.put_image_evidence_chunk(jsonb_set(m,'{sourceName}','"Changed"'),1,encode(tail,'base64'))->>'status'='conflict','cannot rewrite calibration provenance');
 begin perform public.put_capture_history(jsonb_set(next,array['rows',(jsonb_array_length(prior->'rows'))::text,'aiOutline'],'{"runJson":"{}","candidateIndex":0}'),prior);raise exception 'FAIL: missing AI permission';exception when invalid_parameter_value then null;end;
 perform pg_temp.assert_true(public.put_capture_history(next,prior)->>'status'='applied','complete image backed history can append');
 select x into d from jsonb_array_elements(public.read_derived_histories()) x where x->>'jobId'=jid;
 t:=(d->'takeoffs'->0)||jsonb_build_object('id','60000000-0000-4000-8000-000000000099','revision',jsonb_array_length(d->'takeoffs')+1,'measurementId',row->>'id','measurementRevision',row->'revision');
 later:=jsonb_set(d,'{takeoffs}',d->'takeoffs'||jsonb_build_array(t));
 perform pg_temp.assert_true(public.put_derived_history(later,d)->>'status'='applied','derived history accepts complete source-backed roof');
 m:=m||jsonb_build_object('id','a0000000-0000-4000-8000-000000000002','sizeBytes',1,'sha256',repeat('0',64));
 perform pg_temp.assert_true(public.put_image_evidence_chunk(m,0,'AQ==')->>'status'='invalid','wrong hash never published');
 perform pg_temp.assert_true(jsonb_array_length(public.read_image_evidence_manifest())=1,'invalid transfer not visible');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin
 begin perform public.read_image_evidence_manifest();raise exception 'FAIL: nonoperator image manifest';exception when insufficient_privilege then null;end;
 begin perform public.read_image_evidence_chunk('a0000000-0000-4000-8000-000000000001',0);raise exception 'FAIL: nonoperator image bytes';exception when insufficient_privilege then null;end;
 begin perform public.put_image_evidence_chunk('{}',0,'AQ==');raise exception 'FAIL: nonoperator image write';exception when insufficient_privilege then null;end;
end $$;
reset role;
