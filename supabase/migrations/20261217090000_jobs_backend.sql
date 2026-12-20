begin;
-- Provision exactly one operator manually; no client-side self-provisioning.
create schema sheet_set_private;
revoke all on schema sheet_set_private from public, anon, authenticated, service_role;
create table sheet_set_private.operator (
  singleton boolean primary key default true check (singleton),
  owner_id uuid not null unique references auth.users(id) on delete restrict
);
create table public.customers (
  owner_id uuid not null references sheet_set_private.operator(owner_id),
  id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 1000),
  primary key (owner_id, id)
);
create table public.properties (
  owner_id uuid not null references sheet_set_private.operator(owner_id),
  id uuid not null,
  address text not null check (length(btrim(address)) between 1 and 2000),
  primary key (owner_id, id)
);
create table public.jobs (
  owner_id uuid not null references sheet_set_private.operator(owner_id),
  id uuid not null,
  customer_id uuid not null,
  property_id uuid not null,
  status text not null check (status in ('draft','active','completed','archived')),
  revision integer not null default 0 check (revision >= 0),
  notes text not null default '' check (length(notes) <= 100000),
  created_at timestamptz not null,
  updated_at timestamptz not null default now(),
  activity jsonb not null default '[]' check (jsonb_typeof(activity) = 'array'),
  primary key (owner_id,id),
  foreign key (owner_id,customer_id) references public.customers(owner_id,id),
  foreign key (owner_id,property_id) references public.properties(owner_id,id),
  -- Current local client creates distinct customer/property records per job.
  unique (owner_id,customer_id),
  unique (owner_id,property_id)
);
create table sheet_set_private.mutation_receipts (
  owner_id uuid not null references sheet_set_private.operator(owner_id),
  id uuid not null,
  payload jsonb not null,
  response jsonb not null,
  applied_at timestamptz not null default now(),
  primary key (owner_id,id)
);
alter table sheet_set_private.operator enable row level security;
alter table sheet_set_private.mutation_receipts enable row level security;
alter table public.customers enable row level security;
alter table public.properties enable row level security;
alter table public.jobs enable row level security;
revoke all on all tables in schema sheet_set_private from public, anon, authenticated, service_role;
revoke all on public.customers, public.properties, public.jobs from public, anon, authenticated, service_role;
grant select on public.customers, public.properties, public.jobs to authenticated;
create policy owned_customers on public.customers for select to authenticated using (owner_id = (select auth.uid()));
create policy owned_properties on public.properties for select to authenticated using (owner_id = (select auth.uid()));
create policy owned_jobs on public.jobs for select to authenticated using (owner_id = (select auth.uid()));

-- The RPC is the only client write entry point. It never accepts an owner ID.
-- A locked singleton operator row serializes writes for this single-operator app.
create function public.apply_job_mutation(p_mutation jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  mutation_id uuid;
  kind text;
  job_id uuid;
  customer_id uuid;
  property_id uuid;
  customer_name text;
  property_address text;
  new_status text;
  new_notes text;
  expected integer;
  prior public.jobs%rowtype;
  receipt sheet_set_private.mutation_receipts%rowtype;
  result jsonb;
  event jsonb;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  perform 1 from sheet_set_private.operator where owner_id = actor for update;
  if not found then raise exception 'Operator not provisioned' using errcode = '42501'; end if;
  if jsonb_typeof(p_mutation) is distinct from 'object' or octet_length(p_mutation::text) > 1000000
    or p_mutation->'version' is distinct from '1'::jsonb then
    raise exception 'Unsupported mutation' using errcode = '22023';
  end if;
  mutation_id := (p_mutation->>'id')::uuid;
  if mutation_id is null then raise exception 'Mutation ID required' using errcode = '22023'; end if;
  select * into receipt from sheet_set_private.mutation_receipts r where r.owner_id=actor and r.id=mutation_id;
  if found then
    if receipt.payload is distinct from p_mutation then
      raise exception 'Mutation ID already used with a different payload' using errcode = '22023';
    end if;
    return receipt.response;
  end if;
  kind := p_mutation->>'type';
  job_id := (p_mutation#>>'{job,id}')::uuid;
  customer_id := (p_mutation#>>'{customer,id}')::uuid;
  property_id := (p_mutation#>>'{property,id}')::uuid;
  customer_name := btrim(p_mutation#>>'{customer,name}');
  property_address := btrim(p_mutation#>>'{property,address}');
  new_status := p_mutation#>>'{job,status}';
  new_notes := p_mutation#>>'{job,notes}';
  if kind is null or kind not in ('job.create','job.update') or job_id is null or customer_id is null or property_id is null
    or customer_id is distinct from (p_mutation#>>'{job,customerId}')::uuid
    or property_id is distinct from (p_mutation#>>'{job,propertyId}')::uuid
    or customer_name is null or length(customer_name) not between 1 and 1000
    or property_address is null or length(property_address) not between 1 and 2000
    or new_status is null or new_status not in ('draft','active','completed','archived')
    or new_notes is null or length(new_notes)>100000 then
    raise exception 'Invalid job mutation' using errcode = '22023';
  end if;

  select * into prior from public.jobs j where j.owner_id=actor and j.id=job_id;
  if kind = 'job.create' then
    if found then return jsonb_build_object('status','conflict','revision',prior.revision); end if;
    if new_status <> 'draft' or coalesce((p_mutation#>>'{job,revision}')::int,0)<>0
      or (p_mutation#>>'{job,createdAt}') is null then
      raise exception 'Invalid initial job state' using errcode = '22023';
    end if;
    if exists(select 1 from public.customers c where c.owner_id=actor and c.id=customer_id)
      or exists(select 1 from public.properties p where p.owner_id=actor and p.id=property_id) then
      raise exception 'Linked record already exists' using errcode = '22023';
    end if;
    insert into public.customers(owner_id,id,name) values(actor,customer_id,customer_name);
    insert into public.properties(owner_id,id,address) values(actor,property_id,property_address);
    insert into public.jobs(owner_id,id,customer_id,property_id,status,notes,created_at)
      values(actor,job_id,customer_id,property_id,new_status,new_notes,(p_mutation#>>'{job,createdAt}')::timestamptz);
    result := jsonb_build_object('status','applied','revision',0);
  else
    expected := (p_mutation->>'expectedRevision')::int;
    if expected is null or expected<0 or expected>=2147483647
      or (p_mutation#>>'{job,revision}')::int is distinct from expected+1 then
      raise exception 'Invalid expected revision' using errcode = '22023';
    end if;
    if prior.id is null then return jsonb_build_object('status','conflict','revision',null); end if;
    if prior.revision<>expected then return jsonb_build_object('status','conflict','revision',prior.revision); end if;
    if prior.customer_id<>customer_id or prior.property_id<>property_id
      or prior.created_at is distinct from (p_mutation#>>'{job,createdAt}')::timestamptz then
      raise exception 'Job identity cannot change' using errcode = '22023';
    end if;
    event := jsonb_build_object('id',mutation_id,'at',clock_timestamp(),'kind','edited');
    if prior.status <> new_status then
      event := event || jsonb_build_object('kind','status_changed','from',prior.status,'to',new_status);
    end if;
    update public.customers set name=customer_name where owner_id=actor and id=customer_id;
    update public.properties set address=property_address where owner_id=actor and id=property_id;
    update public.jobs set status=new_status, notes=new_notes, revision=expected+1,
      updated_at=clock_timestamp(), activity=activity || jsonb_build_array(event)
      where owner_id=actor and id=job_id;
    result := jsonb_build_object('status','applied','revision',expected+1);
  end if;
  insert into sheet_set_private.mutation_receipts(owner_id,id,payload,response)
    values(actor,mutation_id,p_mutation,result);
  return result;
end $$;
revoke all on function public.apply_job_mutation(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.apply_job_mutation(jsonb) to authenticated;
commit;
