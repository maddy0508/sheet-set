begin;
-- The sole approved artwork is only 31 KB. Store immutable bytes alongside owner metadata,
-- not as a public asset or a general-purpose file-upload endpoint.
create table sheet_set_private.invoice_template(
 owner_id uuid primary key references sheet_set_private.operator(owner_id),
 artwork bytea not null check(octet_length(artwork)=31174 and encode(sha256(artwork),'hex')='de5618ea1967bf6b7cc6eaa7a7b46f85a1f1eebb5d52823d536b2d3f35bcbcf3'),
 imported_at timestamptz not null default now()
);
alter table sheet_set_private.invoice_template enable row level security;
revoke all on sheet_set_private.invoice_template from public,anon,authenticated,service_role;
create function public.read_invoice_template() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from sheet_set_private.operator where owner_id=actor) then raise exception 'Operator access required' using errcode='42501'; end if;
 select jsonb_build_object('sha256',encode(sha256(artwork),'hex'),'base64',replace(encode(artwork,'base64'),chr(10),''),'importedAt',imported_at) into result from sheet_set_private.invoice_template where owner_id=actor;
 return result;
end $$;
create function public.put_invoice_template(p_base64 text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); bytes bytea;
begin
 if actor is null then raise exception 'Operator access required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator access required' using errcode='42501'; end if;
 if p_base64 is null or length(p_base64)<>41568 or p_base64 !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'Invalid artwork encoding' using errcode='22023'; end if;
 bytes:=decode(p_base64,'base64');
 if octet_length(bytes)<>31174 or encode(sha256(bytes),'hex')<>'de5618ea1967bf6b7cc6eaa7a7b46f85a1f1eebb5d52823d536b2d3f35bcbcf3' then raise exception 'Artwork fingerprint mismatch' using errcode='22023'; end if;
 insert into sheet_set_private.invoice_template(owner_id,artwork) values(actor,bytes) on conflict(owner_id) do nothing;
 return jsonb_build_object('status','applied');
end $$;
revoke all on function public.read_invoice_template(),public.put_invoice_template(text) from public,anon,authenticated,service_role;
grant execute on function public.read_invoice_template(),public.put_invoice_template(text) to authenticated;
commit;
