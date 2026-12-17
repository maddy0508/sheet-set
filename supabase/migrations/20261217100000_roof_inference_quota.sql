begin;
create table sheet_set_private.roof_inference_reservations(
 id bigint generated always as identity primary key,
 owner_id uuid not null references sheet_set_private.operator(owner_id),
 reserved_at timestamptz not null default clock_timestamp()
);
alter table sheet_set_private.roof_inference_reservations enable row level security;
revoke all on sheet_set_private.roof_inference_reservations from public, anon, authenticated, service_role;
create function public.reserve_roof_inference() returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); stamp timestamptz;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator not provisioned' using errcode='42501'; end if;
 stamp:=clock_timestamp();
 if (select count(*) from sheet_set_private.roof_inference_reservations where owner_id=actor and reserved_at>stamp-interval '30 days')>=10
 or (select count(*) from sheet_set_private.roof_inference_reservations where owner_id=actor and reserved_at>stamp-interval '24 hours')>=3 then return false; end if;
 insert into sheet_set_private.roof_inference_reservations(owner_id,reserved_at) values(actor,stamp);
 return true;
end $$;
revoke all on function public.reserve_roof_inference() from public,anon,authenticated,service_role;
grant execute on function public.reserve_roof_inference() to authenticated;
commit;
