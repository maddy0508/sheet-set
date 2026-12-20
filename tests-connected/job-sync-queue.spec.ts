import {expect,test} from '@playwright/test'
import type {JobRecord} from '../packages/jobs/jobs.ts'

const origin='https://sxilbcwzcfjodulqcury.supabase.co',owner='00000000-0000-4000-8000-000000000001'
test('each job shows its own queue and conflict, and resolving one leaves the other eligible',async({page})=>{
 test.setTimeout(60000)
 const server=new Map<string,{cursor:number;record:JobRecord}>()
 let cursor=0,conflictCase=false,retrySecond=true,dropRecovery=false
 const betaAttempts:{id:string;expected:number}[]=[]
 const alpha='81 Conflict Lane',beta='82 Queued Lane'
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 await page.route('https://**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin!==origin)return route.abort()
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(url.pathname==='/auth/v1/token')return route.fulfill({headers,json:{access_token:'fixture-access',expires_in:3600}})
  const rpc=url.pathname.split('/').at(-1)
  if(rpc==='current_sheet_set_operator')return route.fulfill({headers,json:owner})
  if(rpc==='apply_job_mutation'){
   const m=req.postDataJSON().p_mutation
   const prior=server.get(m.job.id)?.record
   if(conflictCase&&m.property.address===alpha)return route.fulfill({headers,json:{status:'conflict',revision:prior?.job.revision}})
   if(conflictCase&&m.property.address===beta){
    betaAttempts.push({id:m.id,expected:m.expectedRevision})
    if(dropRecovery)return route.fulfill({status:502,headers,json:{}})
    if(retrySecond)return route.fulfill({status:503,headers,json:{}})
   }
   const revision=(prior?.job.revision??-1)+1
   server.set(m.job.id,{cursor:++cursor,record:{job:{...m.job,revision,activity:m.job.activity??[]},customer:m.customer,property:m.property}})
   return route.fulfill({headers,json:{status:'applied',revision}})
  }
  if(rpc==='read_job_page'){
   const after=Number(req.postDataJSON().p_after)
   return route.fulfill({headers,json:[...server.values()].filter(v=>v.cursor>after).sort((a,b)=>a.cursor-b.cursor).map(v=>({...v,cursor:String(v.cursor)}))})
  }
  if(rpc==='read_invoice_template')return route.fulfill({headers,json:null})
  if(rpc?.startsWith('read_'))return route.fulfill({headers,json:[]})
  return route.fulfill({status:404,headers})
 })
 const button=(name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'})
 const dashboard=async()=>{if(await button('← Jobs').isVisible())await button('← Jobs').click();await button('Dashboard').click()}
 const create=async(address:string)=>{await dashboard();await button('New job').click();await page.getByLabel('Customer name',{exact:true}).fill('Synthetic queue');await page.getByLabel('Property address',{exact:true}).fill(address);await button('Save job').click();await expect(page.getByRole('heading',{name:address})).toBeVisible()}
 async function edit(address:string,notes:string){
  await dashboard()
  await page.getByRole('button',{name:new RegExp(address)}).click()
  await page.getByLabel('Edit notes').fill(notes);await button('Save changes').click()
  await expect(page.getByRole('definition').filter({hasText:notes})).toBeVisible()
 }
 await page.goto('/')
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
 await page.getByLabel('Password',{exact:true}).fill('fixture-password')
 await button('Sign in').click()
 await button('Link device').click()
 await create(alpha);await create(beta)
 await button('Sync jobs').click();await expect(page.getByText(/Job sync complete/)).toBeVisible()
 await edit(alpha,'Local first-job edit');await edit(beta,'Second-job edit waiting')
 await dashboard()
 const a=page.getByRole('article',{name:'Sync status for '+alpha})
 const b=page.getByRole('article',{name:'Sync status for '+beta})
 await expect(a.getByText('1 change queued.')).toBeVisible()
 await expect(b.getByText('1 change queued.')).toBeVisible()
 const changed=[...server.values()].find(row=>row.record.property.address===alpha)!
 server.set(changed.record.job.id,{cursor:++cursor,record:{...changed.record,job:{...changed.record.job,notes:'Conflicting server note',revision:1}}})
 conflictCase=true
 await button('Retry eligible changes').click()
 await expect(a.getByText(/Conflict needs review/)).toBeVisible()
 await expect(b.getByText('1 change is waiting to retry.')).toBeVisible()
 await expect(b.getByText(/Conflict needs review/)).toHaveCount(0)
 await a.getByRole('button',{name:'Review conflict'}).click()
 const conflict=page.getByRole('region',{name:'Sync conflicts'})
 await expect(conflict.getByText('Conflicting server note',{exact:true})).toBeVisible()
 await expect(conflict.getByText('Local first-job edit',{exact:true})).toBeVisible()
 page.once('dialog',d=>d.accept())
 await conflict.getByRole('button',{name:'Use server job version'}).click()
 await expect(conflict.getByText(/Server version selected/)).toBeVisible()
 await expect(b.getByText('1 change is waiting to retry.')).toBeVisible()
 retrySecond=false
 // A retry is intentionally deferred after a failed network request.
 const waitForRetry=()=>expect.poll(async()=>Date.now()>=await page.evaluate(async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('sheet-set');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
  try{return await new Promise<number>((resolve,reject)=>{const r=db.transaction('outbox').objectStore('outbox').getAll();r.onsuccess=()=>resolve(Math.max(0,...r.result.filter(row=>row.state==='pending').map(row=>row.nextAttemptAt??0)));r.onerror=()=>reject(r.error)})}finally{db.close()}
 })).toBe(true)
 const betaBefore=[...server.values()].find(row=>row.record.property.address===beta)?.record.job.revision
 const alphaBefore=[...server.values()].find(row=>row.record.property.address===alpha)?.record.job
 await waitForRetry()
 dropRecovery=true
 await button('Retry eligible changes').click()
 await expect(page.getByText(/Sync interrupted/)).toBeVisible()
 await expect(b.getByText('1 change is waiting to retry.')).toBeVisible()
 expect(betaAttempts).toHaveLength(2)
 expect([...server.values()].find(row=>row.record.property.address===beta)?.record.job.revision).toBe(betaBefore)
 await page.reload()
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
 await page.getByLabel('Password',{exact:true}).fill('fixture-password')
 await button('Sign in').click()
 await dashboard()
 await expect(b.getByText('1 change is waiting to retry.')).toBeVisible()
 expect(betaAttempts).toHaveLength(2)
 await waitForRetry()
 dropRecovery=false
 await button('Retry eligible changes').click()
 await expect(b).toHaveCount(0)
 const recovered=[...server.values()].find(row=>row.record.property.address===beta)?.record.job
 expect(recovered?.notes).toBe('Second-job edit waiting')
 expect(recovered?.revision).toBe(betaBefore!+1)
 expect(betaAttempts).toEqual(Array(3).fill(betaAttempts[0]))
 expect(betaAttempts[0]!.id).toBeTruthy()
 expect([...server.values()].find(row=>row.record.property.address===alpha)?.record.job).toEqual(alphaBefore)
 await button('Sync jobs').click()
 await expect(page.getByText(/Job sync complete/)).toBeVisible()
 expect(betaAttempts).toHaveLength(3)
})
