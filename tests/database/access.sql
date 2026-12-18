-- Fail closed as tables are added: every application table must be classified.
do $$
declare r record; role_name text; privilege_name text; tables text[];
begin
 select array_agg(n.nspname||'.'||c.relname order by n.nspname,c.relname) into tables
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('sheet_set_private','public') and c.relkind in ('r','p');
 if tables is distinct from array['public.customers','public.jobs','public.properties',
 'sheet_set_private.capture_histories','sheet_set_private.commercial_histories','sheet_set_private.derived_histories','sheet_set_private.image_evidence','sheet_set_private.image_evidence_chunks','sheet_set_private.invoice_template','sheet_set_private.mutation_receipts','sheet_set_private.operator','sheet_set_private.roof_inference_reservations','sheet_set_private.shared_records'] then
  raise exception 'Unclassified application tables: %',tables;
 end if;
 for r in select c.oid,n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('sheet_set_private','public') and c.relkind in ('r','p') loop
  if not r.relrowsecurity then raise exception 'RLS missing: %',r.relname;end if;
  foreach role_name in array array['anon','authenticated','service_role'] loop
   foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
    if has_table_privilege(role_name,r.oid,privilege_name) is distinct from (r.nspname='public' and role_name='authenticated' and privilege_name='SELECT') then raise exception 'Unexpected table privilege: % % %',r.relname,role_name,privilege_name;end if;
   end loop;
   if r.nspname='sheet_set_private' then
    execute format('set local role %I',role_name);
    begin
     execute format('select 1 from %I.%I limit 1',r.nspname,r.relname);
     raise exception 'Private table direct read succeeded: %',r.relname;
    exception when insufficient_privilege then null;end;
    reset role;
   end if;
  end loop;
  if r.nspname='sheet_set_private' and exists(select 1 from pg_policy where polrelid=r.oid) then raise exception 'RPC-only table has policy: %',r.relname;end if;
  if r.nspname='public' and (select count(*) from pg_policy where polrelid=r.oid and polcmd='r' and polroles=array[(select oid from pg_roles where rolname='authenticated')])<>1 then raise exception 'Owner SELECT policy missing: %',r.relname;end if;
 end loop;
 if has_schema_privilege('authenticated','sheet_set_private','USAGE') or has_schema_privilege('anon','sheet_set_private','USAGE') or has_schema_privilege('service_role','sheet_set_private','USAGE') then raise exception 'Private schema exposed';end if;
end $$;
select 'All application tables classified; RPC-only direct access denied' as result;
