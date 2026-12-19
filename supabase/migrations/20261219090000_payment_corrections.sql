begin;
create or replace function public.put_commercial_history(p_history jsonb,p_expected jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare event jsonb; costs jsonb:='{}'; pos int; last_pos int:=0; closed boolean:=false; actor uuid:=auth.uid(); jid uuid; prior jsonb; derived jsonb; q jsonb; latest jsonb; p jsonb; seq bigint; k text; n int; payment_count int; total numeric; posted jsonb:='{}'; paid numeric:=0; amount numeric;
begin
 if actor is null then raise exception 'Operator access required' using errcode='42501'; end if;
 perform 1 from sheet_set_private.operator where owner_id=actor for update;
 if not found then raise exception 'Operator access required' using errcode='42501'; end if;
 if jsonb_typeof(p_history) is distinct from 'object' or octet_length(p_history::text)>1000000 or jsonb_typeof(p_history->'quotes') is distinct from 'array' or jsonb_typeof(p_history->'payments') is distinct from 'array' or jsonb_typeof(p_history->'revision') is distinct from 'number' or exists(select 1 from jsonb_object_keys(p_history) key where key not in ('id','revision','quotes','acceptance','invoice','issued','payments','review')) then raise exception 'Invalid commercial envelope' using errcode='22023'; end if;
 jid:=(p_history->>'id')::uuid;
 if jid is null or not exists(select 1 from public.jobs where owner_id=actor and id=jid) then raise exception 'Unknown job' using errcode='22023'; end if;
 select payload into prior from sheet_set_private.commercial_histories where owner_id=actor and job_id=jid;
 if prior=p_history then return jsonb_build_object('status','applied'); end if;
 if prior is distinct from nullif(p_expected,'null'::jsonb) then return jsonb_build_object('status','conflict'); end if;
 select payload into derived from sheet_set_private.derived_histories where owner_id=actor and job_id=jid;
 if derived is null then raise exception 'Missing source estimate' using errcode='22023'; end if;
 n:=jsonb_array_length(p_history->'quotes');payment_count:=jsonb_array_length(p_history->'payments');
 if n<1 or n>100 or payment_count>1000 or (p_history->>'revision')::numeric<>n+payment_count+coalesce(jsonb_array_length(p_history->'review'),0)+(p_history?'acceptance')::int+(p_history?'invoice')::int+(p_history?'issued')::int then raise exception 'Invalid commercial revision' using errcode='22023'; end if;
 if prior is not null then
  foreach k in array array['quotes','payments','review'] loop
   if jsonb_array_length(p_history->k)<jsonb_array_length(prior->k) or exists(select 1 from jsonb_array_elements(prior->k) with ordinality x(value,idx) where x.value is distinct from p_history->k->((x.idx-1)::int)) then return jsonb_build_object('status','conflict'); end if;
  end loop;
  foreach k in array array['acceptance','invoice','issued'] loop
   if prior ? k and prior->k is distinct from p_history->k then return jsonb_build_object('status','conflict'); end if;
  end loop;
 end if;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_history->'quotes'))<>n then raise exception 'Duplicate quote' using errcode='22023'; end if;
 for q,seq in select value,ordinality from jsonb_array_elements(p_history->'quotes') with ordinality loop
  if jsonb_typeof(q) is distinct from 'object' or (q->>'id')::uuid is null or q->'revision' is distinct from to_jsonb(seq) or jsonb_typeof(q->'business') is distinct from 'object' or not exists(select 1 from jsonb_array_elements(derived->'estimates') e where e=q->'estimate') or (q#>>'{estimate,totalCents}')::numeric not between 1 and 9007199254740991 or (q#>>'{estimate,totalCents}')::numeric<>trunc((q#>>'{estimate,totalCents}')::numeric) then raise exception 'Invalid quote or estimate' using errcode='22023'; end if;
  if jsonb_typeof(q->'customerName') is distinct from 'string' or length(btrim(q->>'customerName')) not between 1 and 240 or jsonb_typeof(q->'address') is distinct from 'string' or length(btrim(q->>'address')) not between 1 and 500 or jsonb_typeof(q->'scope') is distinct from 'string' or length(btrim(q->>'scope')) not between 1 and 4000 or jsonb_typeof(q#>'{business,businessName}') is distinct from 'string' or length(btrim(q#>>'{business,businessName}')) not between 1 and 240 or jsonb_typeof(q->'createdAt') is distinct from 'string' then raise exception 'Invalid quote details' using errcode='22023'; end if;
  if q?'issueDate' then
   if not(q?'number') or jsonb_typeof(q->'issueDate') is distinct from 'string' or q->>'issueDate' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Invalid issue date' using errcode='22023'; end if;
   perform (q->>'issueDate')::date;
  end if;
  if q?'number' then
   if jsonb_typeof(q->'number')<>'string' or length(btrim(q->>'number')) not between 1 and 100 or btrim(q->>'number')<>q->>'number'
    or (select count(*) from jsonb_array_elements(p_history->'quotes') x where lower(x->>'number')=lower(q->>'number'))<>1 then raise exception 'Invalid quote number' using errcode='22023'; end if;
   if exists(select 1 from sheet_set_private.commercial_histories h cross join lateral jsonb_array_elements(h.payload->'quotes') x where h.owner_id=actor and h.job_id<>jid and lower(x->>'number')=lower(q->>'number')) then return jsonb_build_object('status','conflict'); end if;
  end if;
  if (select count(*) from jsonb_object_keys(q))<>8+(q?'number')::int+(q?'issueDate')::int or (select count(*) from jsonb_object_keys(q->'business'))<>7 or exists(select 1 from jsonb_each(q->'business') as b(key,value) where key not in ('businessName','abn','address','email','phone','paymentDetails','invoiceTerms') or jsonb_typeof(value)<>'string' or length(value#>>'{}')>4000) then raise exception 'Invalid quote snapshot fields' using errcode='22023'; end if;
  perform (q->>'createdAt')::timestamptz;
  latest:=q;
 end loop;
 if p_history ? 'acceptance' then
  if jsonb_typeof(p_history->'acceptance') is distinct from 'object' or p_history#>>'{acceptance,quoteId}' is distinct from latest->>'id' or jsonb_typeof(p_history#>'{acceptance,reference}') is distinct from 'string' or length(btrim(p_history#>>'{acceptance,reference}')) not between 1 and 1000 or jsonb_typeof(p_history#>'{acceptance,recordedAt}') is distinct from 'string' then raise exception 'Invalid acceptance' using errcode='22023'; end if;
  if (select count(*) from jsonb_object_keys(p_history->'acceptance'))<>3 then raise exception 'Invalid acceptance fields' using errcode='22023'; end if;
  perform (p_history#>>'{acceptance,recordedAt}')::timestamptz;
 end if;
 if p_history ? 'invoice' then
  if not(p_history?'acceptance') or jsonb_typeof(p_history->'invoice') is distinct from 'object' or (p_history#>>'{invoice,id}')::uuid is null or p_history#>>'{invoice,quoteId}' is distinct from latest->>'id' or p_history#>'{invoice,quote}' is distinct from latest or jsonb_typeof(p_history#>'{invoice,createdAt}') is distinct from 'string' then raise exception 'Invalid invoice' using errcode='22023'; end if;
  if (select count(*) from jsonb_object_keys(p_history->'invoice'))<>4 or exists(select 1 from jsonb_array_elements(p_history->'quotes') v where v->>'id'=p_history#>>'{invoice,id}') then raise exception 'Invalid invoice fields' using errcode='22023'; end if;
  perform (p_history#>>'{invoice,createdAt}')::timestamptz;
 end if;
 if p_history ? 'issued' then
  if (p_history->'issued')?'dueDate' then
   if jsonb_typeof(p_history#>'{issued,dueDate}') is distinct from 'string' or p_history#>>'{issued,dueDate}' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Invalid due date' using errcode='22023'; end if;
   perform (p_history#>>'{issued,dueDate}')::date;
  end if;
  if not(p_history?'invoice') or jsonb_typeof(p_history->'issued') is distinct from 'object' or jsonb_typeof(p_history#>'{issued,number}') is distinct from 'string' or length(btrim(p_history#>>'{issued,number}')) not between 1 and 100 or btrim(p_history#>>'{issued,number}')<>p_history#>>'{issued,number}' or jsonb_typeof(p_history#>'{issued,recordedAt}') is distinct from 'string' then raise exception 'Invalid issue record' using errcode='22023'; end if;
  if exists(select 1 from sheet_set_private.commercial_histories h where h.owner_id=actor and h.job_id<>jid and lower(h.payload#>>'{issued,number}')=lower(p_history#>>'{issued,number}')) then return jsonb_build_object('status','conflict'); end if;
 end if;
 if payment_count>0 and not(p_history?'issued') then raise exception 'Invoice not issued' using errcode='22023'; end if;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_history->'payments'))<>payment_count or (select count(distinct lower(value->>'reference')) from jsonb_array_elements(p_history->'payments'))<>payment_count then raise exception 'Duplicate payment' using errcode='22023'; end if;
 total:=(latest#>>'{estimate,totalCents}')::numeric;
 for p in select value from jsonb_array_elements(p_history->'payments') loop
  if jsonb_typeof(p) is distinct from 'object' or (p->>'id')::uuid is null or jsonb_typeof(p->'amountCents') is distinct from 'number' or jsonb_typeof(p->'reference') is distinct from 'string' or length(btrim(p->>'reference')) not between 1 and 240 or btrim(p->>'reference')<>p->>'reference' or jsonb_typeof(p->'recordedAt') is distinct from 'string' or jsonb_typeof(p->'receivedDate') is distinct from 'string' or p->>'receivedDate' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Invalid payment' using errcode='22023'; end if;
  if (select count(*) from jsonb_object_keys(p))<>(case when p?'reversalOf' then 7 else 5 end) or p->>'id'=p_history#>>'{invoice,id}' or exists(select 1 from jsonb_array_elements(p_history->'quotes') v where v->>'id'=p->>'id') then raise exception 'Invalid payment fields' using errcode='22023'; end if;
  perform (p->>'receivedDate')::date,(p->>'recordedAt')::timestamptz;
  amount:=(p->>'amountCents')::numeric;
  if exists(select 1 from sheet_set_private.commercial_histories h cross join lateral jsonb_array_elements(h.payload->'payments') x where h.owner_id=actor and h.job_id<>jid and lower(x->>'reference')=lower(p->>'reference')) then
   return jsonb_build_object('status','conflict');
  end if;
  if p?'reversalOf' then
   if jsonb_typeof(p->'reversalOf') is distinct from 'string' or jsonb_typeof(p->'reason') is distinct from 'string'
    or length(btrim(p->>'reason')) not between 1 and 240 or p->>'reason'<>btrim(p->>'reason')
    or p->>'reference'<>('Reversal '||(p->>'reversalOf')) or p->>'receivedDate'<>left(p->>'recordedAt',10)
    or amount is distinct from -(posted->>(p->>'reversalOf'))::numeric then
     raise exception 'Invalid reversal' using errcode='22023';
   end if;
   posted:=posted-(p->>'reversalOf');
  else
   if amount<=0 or amount<>trunc(amount) or amount>9007199254740991 or lower(p->>'reference') like 'reversal %' then raise exception 'Invalid amount or reference' using errcode='22023'; end if;
   posted:=posted||jsonb_build_object(p->>'id',amount);
  end if;
  paid:=paid+amount;
  if paid>total or paid<0 then raise exception 'Invalid running balance' using errcode='22023'; end if;
 end loop;
 if paid>total then raise exception 'Payment exceeds outstanding balance' using errcode='22023'; end if;
 if p_history?'review' then
  if not (p_history?'issued') or jsonb_array_length(p_history->'review') not between 1 and 1000
   or (select count(distinct value->>'id') from jsonb_array_elements(p_history->'review'))<>jsonb_array_length(p_history->'review') then
   raise exception 'Invalid commercial review' using errcode='22023';
  end if;
  for event,seq in select value,ordinality from jsonb_array_elements(p_history->'review') with ordinality loop
   pos:=(event->>'paymentCount')::int;
   if (event->>'id')::uuid is null or (event->>'at')::timestamptz is null or pos is null or pos<last_pos or pos>payment_count
    or event->'paymentCount' is distinct from to_jsonb(pos) or (closed and pos<>last_pos)
    or (seq>coalesce(jsonb_array_length(prior->'review'),0) and pos<coalesce(jsonb_array_length(prior->'payments'),0)) then
    raise exception 'Review out of order' using errcode='22023';
   end if;
   last_pos:=pos;
   if event->>'type'='reopen' then
    if not closed or jsonb_typeof(event->'reason') is distinct from 'string' or length(btrim(event->>'reason')) not between 1 and 240 then raise exception 'Invalid reopening' using errcode='22023'; end if;
    closed:=false;
   elsif closed then raise exception 'Reopen first' using errcode='22023';
   elsif event->>'type'='cost' then
    if jsonb_typeof(event->'description') is distinct from 'string' or length(btrim(event->>'description')) not between 1 and 240
     or jsonb_typeof(event->'amountCents') is distinct from 'number' or (event->>'amountCents')::numeric not between 0 and 9007199254740991
     or (event->>'amountCents')::numeric<>trunc((event->>'amountCents')::numeric) then raise exception 'Invalid cost' using errcode='22023'; end if;
    if event?'replaces' then
     if not coalesce(costs?(event->>'replaces'),false) then raise exception 'Unknown cost' using errcode='22023'; end if;
     costs:=costs-(event->>'replaces');
    end if;
    costs:=costs||jsonb_build_object(event->>'id',event->'amountCents');
   elsif event->>'type'='close' then
    if costs='{}'::jsonb or coalesce(event->>'invoiceHash','') !~ '^[a-f0-9]{64}$' or coalesce(event->>'quoteHash','') !~ '^[a-f0-9]{64}$'
     or coalesce(event->>'releaseId','') !~ ('^release:'||jid::text||':[1-9][0-9]*$')
     or length(btrim(coalesce(event->>'check',''))) not between 1 and 240
     or total is distinct from (select sum((x->>'amountCents')::numeric) from jsonb_array_elements(p_history->'payments') with ordinality v(x,idx) where idx<=pos)
     then raise exception 'Closeout blocked' using errcode='22023'; end if;
    closed:=true;
   else raise exception 'Unknown review action' using errcode='22023';
   end if;
  end loop;
  if closed and last_pos<>payment_count then raise exception 'Payment after close' using errcode='22023'; end if;
 elsif prior?'review' then return jsonb_build_object('status','conflict');
 end if;
 insert into sheet_set_private.commercial_histories(owner_id,job_id,payload) values(actor,jid,p_history) on conflict(owner_id,job_id) do update set payload=excluded.payload;
 return jsonb_build_object('status','applied');
end $$;
revoke all on function public.read_commercial_histories(),public.put_commercial_history(jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_commercial_histories(),public.put_commercial_history(jsonb,jsonb) to authenticated;
commit;
