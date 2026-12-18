do $$ begin
 if not exists(select 1 from public.jobs j join public.customers c on c.owner_id=j.owner_id and c.id=j.customer_id join public.properties p on p.owner_id=j.owner_id and p.id=j.property_id where j.revision=7 and j.notes='Preserve me' and c.name='Upgrade fixture' and p.address='Upgrade address' and j.sync_revision>0) then raise exception 'Migration failed to preserve populated job';end if;
end $$;
