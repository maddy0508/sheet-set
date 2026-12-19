import {expect,test} from '@playwright/test'
import type {BrowserContext,Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {disposableDatabase,trialOrigin} from './database.mjs'

test('two independent browser sessions use real PostgreSQL RPCs, recover conflict, retry ledger and restore',async({browser},info)=>{
 test.setTimeout(150000)
 const db=await disposableDatabase()
 const contexts:BrowserContext[]=[]
 const pageReads:{device:string;after:string;rows:any[]}[]=[]
 const lost=new Set<string>();const replays:string[]=[]
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'}
 async function device(label:string,phone=false){
  const ctx=await browser.newContext({baseURL:'http://127.0.0.1:4175',viewport:phone?{width:390,height:844}:{width:1280,height:900}})
  contexts.push(ctx)
  const token='trial-token-'+label
  await ctx.route('https://**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
   if(url.hostname==='tiles.openfreemap.org')return route.fulfill({headers,json:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#102028'}}]}})
   if(url.hostname==='openlandfabric.org')return route.fulfill({headers,json:{spatialReference:{wkid:4326},candidates:[{address:'5 ESTIMATE ROAD',attributes:{ParcelID:'fixture',Country:'AUS',NumberMatch:'exact',Addr_type:'PointAddress',Status:'M'},location:{x:144.28,y:-36.76},score:100}]}})
   if(url.origin!==trialOrigin)return route.abort()
   const body=req.postDataJSON()??{}
   if(url.pathname==='/auth/v1/token'){
    expect(body).toEqual({email:'fixture@example.test',password:'fixture-password'})
    return route.fulfill({headers,json:{access_token:token,expires_in:3600}})
   }
   if(req.headers().authorization!=='Bearer '+token)return route.fulfill({status:401,headers,json:{}})
   if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers})
   if(!url.pathname.startsWith('/rest/v1/rpc/'))return route.fulfill({status:404,headers})
   const name=url.pathname.split('/').at(-1)!
   try{
    const result=await db.rpc(name,body)
    if(name==='read_job_page')pageReads.push({device:label,after:body.p_after,rows:result})
    if(name==='put_commercial_history'&&result.status==='applied'){
     const kind=body.p_history.payments.at(-1)?.reversalOf?'reversal':body.p_history.payments.length?'payment':body.p_history.issued?'invoice':null
     if(kind&&!lost.has(kind)){
      lost.add(kind)
      // Exact same committed payload is replayed before deliberately losing the acknowledgement.
      expect(await db.rpc(name,body)).toEqual({status:'applied'});replays.push(kind)
      return route.fulfill({status:503,headers,json:{}})
     }
    }
    return route.fulfill({headers,json:result})
   }catch(error:any){console.log('SQL RPC',name,error.code,error.message);return route.fulfill({status:error.code==='42501'?403:500,headers,json:{}})}
  })
  return {ctx,p:await ctx.newPage()}
 }
 const button=(p:Page,name:string|RegExp)=>p.getByRole('button',{name,exact:typeof name==='string'})
 const sync=async(p:Page,success=true)=>{await button(p,'Sync jobs').click();await expect(p.getByText(success?/Job sync complete/:/Sync interrupted|Sync unavailable/)).toBeVisible({timeout:15000})}
 const signIn=async(p:Page,link=true)=>{await p.getByLabel('Email',{exact:true}).fill('fixture@example.test');await p.getByLabel('Password',{exact:true}).fill('fixture-password');await button(p,'Sign in').click();if(link)await button(p,'Link device').click();await expect(p.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible()}
 const dashboard=async(p:Page)=>{if(await button(p,'← Jobs').isVisible())await button(p,'← Jobs').click();await button(p,'Dashboard').click()}
 const open=async(p:Page)=>{await dashboard(p);await button(p,/5 Estimate Road/).click()}
 const ledger=async(p:Page)=>{await open(p);await p.getByText('Automatic roof takeoff',{exact:true}).click();await p.getByText('Draft estimate',{exact:true}).click();await p.getByText('Quotes, invoices & payments',{exact:true}).click()}
 const rows=async(p:Page,store:string)=>p.evaluate(async store=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('sheet-set');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
  try{return await new Promise<any[]>((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}finally{db.close()}
 },store)
 const evidenceHash=async(p:Page)=>p.evaluate(async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('sheet-set');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
  try{
   const images=await new Promise<any[]>((resolve,reject)=>{const r=db.transaction('imageEvidence').objectStore('imageEvidence').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
   if(images.length!==1)throw Error('Expected exactly one image')
   return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await images[0].blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
  }finally{db.close()}
 })
 const edit=async(p:Page,notes:string)=>{await p.getByRole('textbox',{name:'Edit notes'}).fill(notes);await button(p,'Save changes').click();await expect(p.getByText(notes,{exact:true}).first()).toBeVisible()}
 try{
  const a=await device('A',true),b=await device('B')
  await a.p.goto('/');await signIn(a.p)
  expect(await a.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await a.p.screenshot({path:info.outputPath('phone-dashboard.png')})
  await button(a.p,'Settings').click()
  await a.p.getByLabel('Business name',{exact:true}).fill('Fixture roofing');await button(a.p,'Save settings').click()
  await a.p.getByLabel('Material profile name',{exact:true}).fill('Fixture profile')
  await a.p.getByLabel('Effective cover width (mm)',{exact:true}).fill('762')
  await a.p.getByLabel('Sheet rate ($/m)',{exact:true}).fill('12.50');await a.p.getByLabel('Capping rate ($/m)',{exact:true}).fill('9')
  await button(a.p,'Save material profile').click();await expect(a.p.getByText('Material profile saved',{exact:true})).toBeVisible()
  await dashboard(a.p);await button(a.p,'New job').click()
  await a.p.getByLabel('Customer name',{exact:true}).fill('Trial fixture')
  await a.p.getByLabel('Property address',{exact:true}).fill('5 Estimate Road');await button(a.p,'Save job').click()
  await sync(a.p)
  await b.p.goto('/');await signIn(b.p);await sync(b.p);await open(b.p)
  await b.ctx.setOffline(true);await edit(b.p,'B offline edit')
  await open(a.p);await edit(a.p,'A competing edit');await sync(a.p)
  await b.ctx.setOffline(false);await sync(b.p)
  await dashboard(b.p)
  await expect(b.p.getByRole('heading',{name:'Sync conflicts'})).toBeVisible()
  await b.p.getByText(/5 Estimate Road · server revision/).click()
  await expect(b.p.getByText('B offline edit',{exact:true}).first()).toBeVisible()
  await expect(b.p.getByText('A competing edit',{exact:true}).first()).toBeVisible()
  const high=pageReads.filter(r=>r.device==='B').at(-1)!.rows.at(-1)?.cursor
  expect(high).toBeTruthy()
  await sync(b.p);expect(pageReads.filter(r=>r.device==='B').at(-1)).toMatchObject({after:high,rows:[]})
  await b.p.screenshot({path:info.outputPath('conflict-review.png')})
  b.p.once('dialog',d=>d.accept());await button(b.p,'Use server job version').click()
  await expect(b.p.getByText(/Server version selected/)).toBeVisible()
  await sync(b.p);await expect(b.p.getByText(/0 held for review/)).toBeVisible();expect(pageReads.filter(r=>r.device==='B').at(-1)).toMatchObject({after:high,rows:[]});await open(b.p)
  await expect(b.p.getByText('A competing edit',{exact:true}).first()).toBeVisible()
  const resolved=(await rows(b.p,'syncConflicts')).find(row=>row.kind==='job-resolution')
  expect(resolved.local.record.job.notes).toBe('B offline edit')
  expect(resolved.remote.job.notes).toBe('A competing edit')
  await open(a.p);await expect(a.p.getByText('A competing edit',{exact:true}).first()).toBeVisible()
  const p=a.p
  await button(p,'Locate property on map').click();await button(p,'Search').click();await button(p,/5 ESTIMATE ROAD/).click()
  await button(p,'Confirm property location').click();await expect(p.getByText('Location revision 1 saved on this device',{exact:true})).toBeVisible()
  await button(p,'Open job measurements').click()
  const original=Buffer.from(await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;canvas.getContext('2d')!.fillRect(0,0,100,100);return canvas.toDataURL('image/png').split(',')[1]!}),'base64')
  const hash=createHash('sha256').update(original).digest('hex')
  await p.getByText('Calibrated image tracing',{exact:true}).click()
  await p.getByLabel('Roof image file',{exact:true}).setInputFiles({name:'trial.png',mimeType:'image/png',buffer:original})
  await p.getByLabel('Image source',{exact:true}).fill('Synthetic fixture')
  await p.getByLabel('Image licence or permission',{exact:true}).fill('Test fixture generated locally')
  await p.getByLabel('Ground scale (mm/pixel)',{exact:true}).fill('100')
  await p.getByLabel('I confirm this is a calibrated orthorectified image and commercial display, storage and manual measurement are permitted.',{exact:true}).check()
  await button(p,'Save image evidence').click();await expect(p.getByText('Image evidence saved on this device',{exact:true})).toBeVisible()
  await p.getByLabel('Plane vertices (mm)',{exact:true}).fill('0,0\n10000,0\n10000,5000\n0,5000')
  await p.getByLabel('Pitch (degrees)',{exact:true}).fill('45')
  await p.getByText('Optional 3D plane inputs',{exact:true}).click()
  await p.getByLabel('Fall direction (degrees)',{exact:true}).fill('180');await p.getByLabel('First vertex elevation (mm)',{exact:true}).fill('0')
  await button(p,'Save measurement draft').click();await expect(p.getByText('Measurement revision 1 saved on this device',{exact:true})).toBeVisible()
  await p.getByText('Measurement release',{exact:true}).click()
  await p.getByLabel('Reviewing operator').fill('Operator A')
  await p.getByLabel('Field evidence reference').fill('Synthetic field book A')
  await p.getByLabel('Field uncertainty (mm)').fill('2')
  await p.getByLabel('Job tolerance (mm)').fill('3')
  await p.getByLabel(/I checked each plane/).check()
  await button(p,'Release reviewed measurement').click()
  await expect(p.getByText('Released r1 · measurement r1 · Operator A')).toBeVisible()
  await p.getByText('Automatic roof takeoff',{exact:true}).click();await p.getByLabel('Use material profile',{exact:true}).selectOption({label:'Fixture profile'})
  await button(p,'Save takeoff draft').click();await expect(p.getByText('Takeoff saved for measurement revision 1',{exact:true})).toBeVisible()
  await p.getByText('Draft estimate',{exact:true}).click();await p.getByLabel('Estimate material profile',{exact:true}).selectOption({label:'Fixture profile'})
  await p.getByLabel('Tax treatment',{exact:true}).selectOption('none');await button(p,'Save estimate draft').click()
  await expect(p.getByText('Estimate revision 1 saved',{exact:true})).toBeVisible()
  await p.getByText('Quotes, invoices & payments',{exact:true}).click()
  await p.getByLabel('Quote number (optional)').fill('QUOTE-100')
  await p.getByLabel('Reviewed quote scope',{exact:true}).fill('Synthetic trial scope')
  await p.getByLabel('I have reviewed the geometry, rates, exclusions and scope for this draft.',{exact:true}).check()
  await button(p,'Save quote draft').click();await p.getByLabel('Customer acceptance reference',{exact:true}).fill('Synthetic acceptance')
  p.once('dialog',d=>d.accept());await button(p,'Record acceptance').click();await button(p,'Create invoice draft').click()
  await p.getByLabel('External invoice number',{exact:true}).fill('TRIAL-001');p.once('dialog',d=>d.accept());await button(p,'Record external invoice').click()
  await expect(p.getByText('External invoice recorded',{exact:true})).toBeVisible()
  async function retrieve(page:Page,kind:string){
   const file=page.waitForEvent('download')
   await button(page,'Retrieve archived '+kind+' PDF').click()
   const bytes=await readFile(await (await file).path())
   expect(bytes.subarray(0,5).toString()).toBe('%PDF-')
   return createHash('sha256').update(bytes).digest('hex')
  }
  await button(p,'Archive quote PDF').click()
  const quoteHash=await retrieve(p,'quote')
  await button(p,'Archive invoice PDF').click()
  const invoiceHash=await retrieve(p,'invoice')
  const localLinks=async(page:Page)=>(await rows(page,'syncMeta')).filter(r=>/^(release|takeoff-release):/.test(r.id))
  const signed=await localLinks(p)
  const [roof]=await rows(p,'roofMeasurements'),[takeoff]=await rows(p,'takeoffs'),[estimate]=await rows(p,'estimates')
  const [quote]=(await rows(p,'commercial'))[0].quotes
  expect(roof.source).toBe('manual-field')
  expect(takeoff).toMatchObject({measurementId:roof.id,result:{sheetCount:14,totalSheetLengthMm:99708}})
  expect(estimate).toMatchObject({measurementId:roof.id,takeoffId:takeoff.id,totalCents:124635})
  expect(quote.estimate).toEqual(estimate)
  expect(signed).toEqual([
   expect.objectContaining({id:'release:'+roof.jobId+':1',roof,review:expect.objectContaining({operator:'Operator A'})}),
   {id:'takeoff-release:'+takeoff.id,releaseId:'release:'+roof.jobId+':1'}
  ])
  const linked=(page:Page)=>page.getByText(/Linked measurement release r1/)
  const missing=(page:Page)=>page.getByText(/Measurement sign-off missing on this device/)
  await expect(linked(p)).toBeVisible()
  await sync(p,false);await sync(p)
  await sync(b.p);await ledger(b.p)
  expect(await rows(b.p,'takeoffs')).toEqual([takeoff])
  expect(await rows(b.p,'estimates')).toEqual([estimate])
  expect((await rows(b.p,'commercial'))[0].quotes).toEqual([quote])
  expect(await localLinks(b.p)).toEqual([])
  await expect(missing(b.p)).toBeVisible()
  await expect(missing(b.p)).toContainText('Not approved for manufacture')
  await expect(linked(b.p)).toHaveCount(0)
  await b.p.getByText('Measurement release',{exact:true}).click()
  await expect(b.p.getByText('Draft · measurement r1',{exact:true})).toBeVisible()
  await expect(b.p.getByText(/^Released r/)).toHaveCount(0)
  expect(await evidenceHash(b.p)).toBe(hash)
  await expect(b.p.getByText('Recorded invoice TRIAL-001',{exact:true})).toBeVisible()
  await b.p.getByLabel('Payment received ($)',{exact:true}).fill('200');await b.p.getByLabel('Payment reference',{exact:true}).fill('Synthetic payment')
  await b.p.getByLabel('Received date',{exact:true}).fill('2026-12-18');await button(b.p,'Record payment').click()
  await expect(b.p.getByText('$1,046.35',{exact:true})).toBeVisible()
  await sync(b.p,false);await sync(b.p)
  await sync(p);await ledger(p);await expect(p.getByText('$1,046.35',{exact:true})).toBeVisible()
  expect(replays).toEqual(['invoice','payment'])
  let commercial=await db.rpc('read_commercial_histories')
  expect(commercial).toHaveLength(1);expect(commercial[0].invoice.quote.estimate.totalCents).toBe(124635)
  expect(commercial[0].payments).toHaveLength(1);expect(commercial[0].payments[0].amountCents).toBe(20000)
  const accepted=structuredClone(commercial[0].acceptance)
  await p.getByLabel('Correction reason').fill('Incorrect receipt reference')
  p.once('dialog',d=>d.accept())
  await button(p,'Reverse receipt Synthetic payment').click()
  await expect(p.getByText('Receipt reversed',{exact:true})).toBeVisible()
  await expect(p.getByText('unpaid',{exact:true})).toBeVisible()
  await sync(p,false);await sync(p);await sync(p)
  expect(replays).toEqual(['invoice','payment','reversal'])
  await sync(b.p);await ledger(b.p)
  await expect(b.p.getByText('unpaid',{exact:true})).toBeVisible()
  await b.p.getByLabel('Payment received ($)',{exact:true}).fill('200')
  await b.p.getByLabel('Payment reference',{exact:true}).fill('Replacement receipt')
  await b.p.getByLabel('Received date',{exact:true}).fill('2026-12-18')
  await button(b.p,'Record payment').click()
  await expect(b.p.getByText('$1,046.35',{exact:true})).toBeVisible()
  await sync(b.p);await sync(p);await ledger(p)
  commercial=await db.rpc('read_commercial_histories')
  expect(commercial[0].acceptance).toEqual(accepted)
  expect(commercial[0].payments.map((r:any)=>r.amountCents)).toEqual([20000,-20000,20000])
  expect(commercial[0].payments[1]).toMatchObject({reversalOf:commercial[0].payments[0].id,reason:'Incorrect receipt reference'})
  const bad=structuredClone(commercial[0])
  bad.revision++
  bad.payments.push({...bad.payments[1],id:crypto.randomUUID()})
  await expect(db.rpc('put_commercial_history',{p_expected:commercial[0],p_history:bad})).rejects.toThrow()
  expect(await db.rpc('read_commercial_histories')).toEqual(commercial)
  await p.getByText('$1,046.35',{exact:true}).scrollIntoViewIfNeeded()
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await p.screenshot({path:info.outputPath('phone-balance.png')})
  await b.ctx.setOffline(true);await ledger(b.p);await expect(b.p.getByText('$1,046.35',{exact:true})).toBeVisible()
  await b.p.reload()
  await expect(b.p.getByRole('heading',{name:'Operator sign-in'})).toBeVisible()
  await expect(b.p.getByText('Offline — reconnect to sign in. Saved device records are retained.',{exact:true})).toBeVisible()
  await expect(button(b.p,'Sign in')).toBeDisabled()
  await b.ctx.setOffline(false);await signIn(b.p,false);await ledger(b.p);await expect(b.p.getByText('$1,046.35',{exact:true})).toBeVisible()
  async function restoreDevice(source:Page,label:string){
   await dashboard(source);await button(source,'Settings').click()
   const pass='synthetic-backup-password'
   await source.getByLabel('Backup passphrase (12+ characters)',{exact:true}).fill(pass)
   const downloading=source.waitForEvent('download');await button(source,'Export encrypted backup').click()
   const path=info.outputPath(label+'.ssbackup');await (await downloading).saveAs(path)
   const contents=await readFile(path);expect(contents.toString()).not.toContain('Trial fixture')
   await source.getByLabel('Restore backup file').setInputFiles(path)
   await source.getByLabel('Backup passphrase (12+ characters)',{exact:true}).fill(pass)
   await button(source,'Verify backup').click()
   await expect(source.getByText('Backup verified. Jobs: 2. Images: 1. Commercial histories: 1. No records changed.',{exact:true})).toBeVisible()
   const c=await device(label);await c.p.goto('/');await signIn(c.p);await button(c.p,'Settings').click()
   await c.p.getByLabel('Restore backup file').setInputFiles({name:'trial.ssbackup',mimeType:'application/json',buffer:contents})
   await c.p.getByLabel('Backup passphrase (12+ characters)',{exact:true}).fill(pass);c.p.once('dialog',d=>d.accept());await button(c.p,'Restore encrypted backup').click()
   await expect(c.p.getByRole('heading',{name:'Operator sign-in'})).toBeVisible({timeout:15000})
   await signIn(c.p,false);await ledger(c.p);await expect(c.p.getByText('$1,046.35',{exact:true})).toBeVisible()
   expect(await evidenceHash(c.p)).toBe(hash)
   for(const store of ['customers','properties','jobs','propertyLocations','roofMeasurements','takeoffs','estimates','commercial','settings','materialProfiles','syncConflicts']){
    expect(await rows(c.p,store)).toEqual(await rows(source,store))
   }
   return c.p
  }
  async function materialSummary(page:Page){
   const download=page.waitForEvent('download')
   await button(page,'Download draft material summary').click()
   return readFile(await (await download).path(),'utf8')
  }
  const unsignedRestore=await restoreDevice(b.p,'restore-B')
  expect(await localLinks(unsignedRestore)).toEqual([])
  await expect(missing(unsignedRestore)).toBeVisible()
  const unsignedSummary=await materialSummary(unsignedRestore)
  expect(unsignedSummary).toContain('Local measurement release missing on this device')
  expect(unsignedSummary).not.toContain(signed[0].id)
  const signedRestore=await restoreDevice(p,'restore-A')
  expect(await localLinks(signedRestore)).toEqual(signed)
  await expect(linked(signedRestore)).toBeVisible()
  await expect(missing(signedRestore)).toHaveCount(0)
  expect(await retrieve(signedRestore,'invoice')).toBe(invoiceHash)
  expect(await retrieve(signedRestore,'quote')).toBe(quoteHash)
  const signedSummary=await materialSummary(signedRestore)
  expect(signedSummary).toContain('Local measurement release '+signed[0].id)
  for(const summary of [signedSummary,unsignedSummary]){
   expect(summary).toContain('Measurement 1 · '+roof.id)
   expect(summary).toContain('Takeoff 1 · '+takeoff.id)
   expect(summary).toContain('14 sheets · 99708 mm stock')
  }
  await signedRestore.getByText('Measurement release',{exact:true}).click()
  await expect(signedRestore.getByText('Released r1 · measurement r1 · Operator A')).toBeVisible()
  console.log('Exact draft and quote synced without local sign-off. Encrypted A and B restores preserved their respective release links.')
  async function reconnect(){
   await b.p.reload()
   await expect(b.p.getByText(/Offline — reconnect to sign in/)).toBeVisible()
   await expect(button(b.p,'Sign in')).toBeDisabled()
   await expect(b.p.getByText(/5 Estimate Road|Trial fixture|Queued note/i)).toHaveCount(0)
   await expect(b.p.getByLabel('Plane vertices (mm)',{exact:true})).toHaveCount(0)
   await b.ctx.setOffline(false)
   await signIn(b.p,false)
  }
  const note='Queued note after reload'
  await open(b.p)
  await b.ctx.setOffline(true)
  await edit(b.p,note)
  const pending=async()=> (await rows(b.p,'outbox')).filter(e=>e.state==='pending')
  const queue=await pending()
  expect(queue).toHaveLength(1)
  const mutation=queue[0].mutation
  expect(mutation.job.notes).toBe(note)
  const serverJob=async()=> (await db.rpc('read_job_page',{p_after:'0',p_limit:100})).find((r:any)=>r.record.job.id===mutation.job.id).record.job
  const before=await serverJob()
  expect(before.notes).not.toBe(note)
  expect(before.revision).toBe(mutation.expectedRevision)
  await reconnect()
  expect(await pending()).toEqual(queue)
  expect(await serverJob()).toEqual(before)
  await sync(b.p);await sync(b.p)
  expect(await pending()).toEqual([])
  expect(await db.rpc('apply_job_mutation',{p_mutation:mutation})).toMatchObject({status:'applied',revision:before.revision+1})
  expect(await serverJob()).toMatchObject({notes:note,revision:before.revision+1})
  await dashboard(a.p);await sync(a.p);await open(a.p)
  await expect(a.p.getByText(note,{exact:true}).first()).toBeVisible()

  const serverRoof=async()=> (await db.rpc('read_capture_histories')).find((r:any)=>r.kind==='roof'&&r.jobId===mutation.job.id)
  const priorRoof=await serverRoof()
  expect(priorRoof.rows).toHaveLength(1)
  await open(b.p);await b.ctx.setOffline(true)
  await b.p.getByLabel('Pitch (degrees)',{exact:true}).fill('40')
  await button(b.p,'Save measurement draft').click()
  await expect(b.p.getByText('Measurement revision 2 saved on this device',{exact:true})).toBeVisible()
  const roofRows=async(p:Page)=>(await rows(p,'roofMeasurements')).sort((x,y)=>x.revision-y.revision)
  const unsynced=await roofRows(b.p)
  expect(unsynced[1].planes[0].pitchCentidegrees).toBe(4000)
  expect(await serverRoof()).toEqual(priorRoof)
  await reconnect()
  expect(await roofRows(b.p)).toEqual(unsynced)
  expect(await serverRoof()).toEqual(priorRoof)
  await sync(b.p);await sync(b.p)
  const updated=await serverRoof()
  expect(updated.rows).toEqual(unsynced)
  expect(await db.rpc('put_capture_history',{p_expected:priorRoof,p_history:updated})).toMatchObject({status:'applied'})
  expect(await serverRoof()).toEqual(updated)
  await dashboard(a.p);await sync(a.p)
  expect(await roofRows(a.p)).toEqual(unsynced)
  expect(await db.rpc('read_commercial_histories')).toEqual(commercial)
  for(const field of ['quote','invoice'])expect((await db.raceNumbers(commercial[0],field)).sort()).toEqual(['applied','conflict'])
  console.log('Concurrent SQL quote and invoice number conflicts and exact PDF restore passed')
  console.log('Independent browser sessions, real PostgreSQL RPCs, conflict, invoice/payment replay and owner-bound restore passed')
 }finally{await Promise.all(contexts.map(c=>c.close()));await db.cleanup()}
})
