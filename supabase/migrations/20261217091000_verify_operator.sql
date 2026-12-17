begin;
create function public.current_sheet_set_operator() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then
    raise exception 'Operator not provisioned' using errcode='42501';
  end if;
  return actor;
end $$;
revoke all on function public.current_sheet_set_operator() from public, anon, authenticated, service_role;
grant execute on function public.current_sheet_set_operator() to authenticated;
commit;
