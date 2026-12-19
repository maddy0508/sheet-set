insert into sheet_set_private.operator(owner_id) values ('00000000-0000-4000-8000-000000000001');
insert into public.customers values ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000099','Upgrade fixture');
insert into public.properties values ('00000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000099','Upgrade address');
insert into public.jobs(owner_id,id,customer_id,property_id,status,revision,notes,created_at)
 values ('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000099','30000000-0000-4000-8000-000000000099','active',7,'Preserve me','2026-12-17T00:00:00Z');
