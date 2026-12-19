import {Client} from 'pg'
import {randomBytes} from 'node:crypto'
import {readFile,readdir} from 'node:fs/promises'

export const owner='00000000-0000-4000-8000-000000000001'
export const trialOrigin='https://sheetsettrial.supabase.co'
const signatures={
 current_sheet_set_operator:[], read_job_page:[['p_after','text'],['p_limit','integer']],
 apply_job_mutation:[['p_mutation','jsonb']], read_shared_records:[],put_shared_record:[['p_record','jsonb'],['p_expected','jsonb']],
 read_capture_histories:[],put_capture_history:[['p_history','jsonb'],['p_expected','jsonb']],
 read_derived_histories:[],put_derived_history:[['p_history','jsonb'],['p_expected','jsonb']],
 read_commercial_histories:[],put_commercial_history:[['p_history','jsonb'],['p_expected','jsonb']],
 read_invoice_template:[],put_invoice_template:[['p_base64','text']],read_image_evidence_manifest:[],
 put_image_evidence_chunk:[['p_metadata','jsonb'],['p_index','integer'],['p_base64','text']],
 read_image_evidence_chunk:[['p_id','uuid'],['p_index','integer']]
}
export async function disposableDatabase(){
 const url=new URL(process.env.SHEET_SET_TRIAL_DATABASE_URL??'')
 if(url.protocol!=='postgresql:'||url.hostname!=='127.0.0.1'||url.pathname!=='/postgres'||url.search||url.hash)throw Error('Trial requires an explicitly configured disposable loopback PostgreSQL cluster (postgres maintenance database)')
 const admin=new Client({connectionString:url.href});await admin.connect()
 const dbname='sheet_set_trial_'+randomBytes(8).toString('hex')
 let db
 const cleanup=async()=>{try{if(db)await db.end();await admin.query('DROP DATABASE IF EXISTS '+dbname+' WITH (FORCE)')}finally{await admin.end()}}
 try{
  await admin.query('CREATE DATABASE '+dbname)
  url.pathname='/'+dbname;db=new Client({connectionString:url.href});await db.connect()
  const sql=async(path)=>db.query(await readFile(path,'utf8'))
  // Roles are cluster-wide. Only create missing test roles, then assert their attributes.
  await db.query(`do $$ begin
   if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
   if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
   if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
   if exists(select 1 from pg_roles where rolname in ('anon','authenticated','service_role') and (rolcanlogin or rolsuper or rolbypassrls<>(rolname='service_role'))) then raise exception 'Unexpected test role privileges'; end if;
  end $$`)
  await db.query((await readFile('tests/database/bootstrap.sql','utf8')).replace(/^create role .*;\n/gm,''))
  const migrations=(await readdir('supabase/migrations')).filter(n=>n.endsWith('.sql')).sort()
  const later=migrations.splice(migrations.indexOf('20261218190000_job_change_cursor.sql')+1)
  const pending=migrations.pop()
  if(pending!=='20261218190000_job_change_cursor.sql')throw Error('Update rehearsal baseline for new migrations')
  const restrict=migrations.find(n=>n.includes('restrict_rls_event'))
  // Match observed hosted order, rather than replaying historical timestamp drift.
  for(const name of [...migrations.filter(n=>n!==restrict),restrict])await sql('supabase/migrations/'+name)
  await sql('tests/database/cursor-upgrade-fixture.sql')
  await sql('supabase/migrations/'+pending)
  await sql('tests/database/cursor-upgrade-check.sql')
  await sql('tests/database/cursor-rollback.sql')
  await sql('supabase/migrations/'+pending)
  await sql('tests/database/cursor-upgrade-check.sql')
  console.log('Populated migration, disposable rollback and forward reapply passed:',(await db.query('show server_version')).rows[0].server_version)
  for(const name of later)await sql('supabase/migrations/'+name)
  const rpc=async(name,body)=>{
   const signature=signatures[name]
   if(!signature)throw Error('Unapproved trial RPC '+name)
   await db.query('BEGIN')
   try{
    await db.query('SET LOCAL ROLE authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,true)",[owner])
    const params=signature.map(([key,type])=>body[key]==null?null:type==='jsonb'?JSON.stringify(body[key]):body[key])
    const query='select to_jsonb(public.'+name+'('+signature.map(([,type],i)=>'$'+(i+1)+'::'+type).join(',')+')) as result'
    const result=(await db.query(query,params)).rows[0].result
    await db.query('COMMIT');return result
   }catch(e){await db.query('ROLLBACK');throw e}
  }
  // Serialize requests because one SQL connection models one transaction at a time.
  // Separate connections exercise the owner lock. Seed only the prerequisite records in this disposable DB.
  async function raceNumbers(source,field){
   const clients=[new Client({connectionString:url.href}),new Client({connectionString:url.href})]
   const contenders=[]
   for(let i=0;i<2;i++){
    const job=crypto.randomUUID(),customer=crypto.randomUUID(),property=crypto.randomUUID()
    await db.query("insert into public.customers values ($1,$2,'Number fixture')",[owner,customer])
    await db.query("insert into public.properties values ($1,$2,'Number fixture')",[owner,property])
    await db.query("insert into public.jobs(owner_id,id,customer_id,property_id,status,revision,notes,created_at) values ($1,$2,$3,$4,'active',0,'',now())",[owner,job,customer,property])
    const h=structuredClone(source)
    h.id=job;h.quotes=[h.quotes.at(-1)];h.quotes[0].revision=1;delete h.review;h.payments=[];h.revision=h.quotes.length+3
    const q=h.quotes[0]
    q.estimate.jobId=job;q.id=crypto.randomUUID()
    q.number=field==='quote'?(i?'race-q':'RACE-Q'):'Q-'+job
    h.acceptance.quoteId=h.invoice.quoteId=q.id;h.invoice.quote=q;h.invoice.id=crypto.randomUUID()
    h.issued.number=field==='invoice'?(i?'race-i':'RACE-I'):'I-'+job
    await db.query('insert into sheet_set_private.derived_histories values ($1,$2,$3)',[owner,job,{jobId:job,estimates:[q.estimate],takeoffs:[]}])
    contenders.push(h)
   }
   try{
    await Promise.all(clients.map(c=>c.connect()))
    return await Promise.all(clients.map(async(c,i)=>{
     await c.query('begin')
     await c.query('set local role authenticated')
     await c.query("select set_config('request.jwt.claim.sub',$1,true)",[owner])
     const result=await c.query('select public.put_commercial_history($1,null) as result',[contenders[i]])
     await c.query('commit')
     return result.rows[0].result.status
    }))
   }finally{await Promise.all(clients.map(c=>c.end()))}
  }
  let tail=Promise.resolve()
  return {raceNumbers,rpc:(name,body={})=>{const result=tail.then(()=>rpc(name,body));tail=result.catch(()=>{});return result},cleanup}
 }catch(e){await cleanup();throw e}
}
