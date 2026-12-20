import {roofFeaturesRevision,removeRoofFeature} from '../../../packages/jobs/roof-features.ts'
import type {RoofFeature,RoofFeaturesRevision} from '../../../packages/jobs/roof-features.ts'
import {prepareJobUpdate} from '../../../packages/jobs/jobs.ts'
import {archiveId} from '../../../packages/jobs/document-archive.ts'
import {backupStores,emptyBackup,assertRestoreTarget,sealBackup,openBackup} from '../../../packages/jobs/backup.ts'
import type {BackupData} from '../../../packages/jobs/backup.ts'
import {describeEvidence,evidenceEqual} from '../../../packages/jobs/image-evidence-sync.ts'
import type {EvidenceManifest} from '../../../packages/jobs/image-evidence-sync.ts'
import {commercialEqual,parseCommercialHistory,planCommercialSync} from '../../../packages/jobs/commercial-history.ts'
import {parseDerivedHistory,derivedEqual} from '../../../packages/jobs/derived-history.ts'
import type {DerivedHistory} from '../../../packages/jobs/derived-history.ts'
import {validateCaptureSources,captureEqual,captureKey,parseCaptureHistory} from '../../../packages/jobs/capture-history.ts'
import type {CaptureHistory} from '../../../packages/jobs/capture-history.ts'
import {parseSharedRecord,recordEqual,recordKey} from '../../../packages/jobs/shared-records.ts'
import type {SharedRecord} from '../../../packages/jobs/shared-records.ts'
import {verifyInvoiceBackground,invoiceTemplateSha256} from '../../../packages/jobs/commercial-document.ts'
import type {InvoiceTemplate} from '../../../packages/jobs/commercial-document.ts'
import {applyCommercial,emptyCommercial,invoiceBalance} from '../../../packages/jobs/commercial.ts'
import type {CommercialState,CommercialCommand} from '../../../packages/jobs/commercial.ts'
import {buildEstimate,validateProfile} from '../../../packages/jobs/estimate.ts'
import type {MaterialProfile,EstimateRevision,ManualCharge,TaxTreatment} from '../../../packages/jobs/estimate.ts'
import {parseRoofOutlineRun} from '../../../packages/jobs/ai-outline.ts'
import type {AiOutlineReference} from '../../../packages/jobs/ai-outline.ts'
import {parseModelProposal} from '../../../packages/jobs/roof-proposal.ts'
import {deriveRoofTakeoff} from '../../../packages/jobs/roof-takeoff.ts'
import type {TakeoffRevision,TakeoffSettings} from '../../../packages/jobs/roof-takeoff.ts'
import {validateImageCalibration,parseImageCaptureMetadata,isFictionalMapSample,imageUseStatus} from '../../../packages/jobs/image-trace.ts'
import type {ImageEvidence} from '../../../packages/jobs/image-trace.ts'
import {measuredRunsRevision} from '../../../packages/jobs/measured-runs.ts'
import type {MeasuredRun,MeasuredRunsRevision} from '../../../packages/jobs/measured-runs.ts'
import type { Locator, PropertyLocationRevision } from '../../../packages/jobs/address-search.ts'
import {measureRoof} from '../../../packages/jobs/roof-model.ts'
import {buildRoof3d} from '../../../packages/jobs/roof-3d.ts'
import type {RoofPlane} from '../../../packages/jobs/roof-model.ts'
import {validateTopologyEdit} from '../../../packages/jobs/roof-topology.ts'
import type {TopologyEdit} from '../../../packages/jobs/roof-topology.ts'
import type { RoofMeasurementRevision } from '../../../packages/jobs/roof-geometry.ts'
import {planIncomingPage} from '../../../packages/jobs/incoming-jobs.ts'
import type {JobPage,JobPullCheckpoint} from '../../../packages/jobs/incoming-jobs.ts'
import { sameWorkspace,isUnacknowledged,mutationRevision } from '../../../packages/jobs/sync.ts'
import type { OutboxEntry, RecordedOutcome, Workspace } from '../../../packages/jobs/sync.ts'
import type { CreateJobMutation, Customer, Job, JobRecord, Property, JobInput, UpdateJobMutation } from '../../../packages/jobs/jobs'

const databaseName = 'sheet-set'
const databaseVersion = 11
const jobStores = ['customers', 'properties', 'jobs']

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion)
    let blocked = false

    request.onupgradeneeded = () => {
      for (const store of backupStores) {
        if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, { keyPath: 'id' })
      }
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('Close other Sheet Set tabs and try again.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      if (blocked) {
        database.close()
        return
      }
      database.onversionchange = () => database.close()
      resolve(database)
    }
  })
}

function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Storage transaction aborted.'))
  })
}

export async function listJobs(): Promise<JobRecord[]> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(jobStores, 'readonly')
    const jobs = transaction.objectStore('jobs').getAll()
    const customers = transaction.objectStore('customers').getAll()
    const properties = transaction.objectStore('properties').getAll()
    await committed(transaction)

    const customerById = new Map((customers.result as Customer[]).map((row) => [row.id, row]))
    const propertyById = new Map((properties.result as Property[]).map((row) => [row.id, row]))
    return (jobs.result as Job[]).map((job) => {
      const customer = customerById.get(job.customerId)
      const property = propertyById.get(job.propertyId)
      if (!customer || !property) throw new Error('The job links are incomplete.')
      return { job, customer, property }
    })
  } finally {
    database.close()
  }
}

export async function saveJob(mutation: CreateJobMutation): Promise<void> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction([...jobStores, 'outbox', 'drafts'], 'readwrite', {
      durability: 'strict',
    })
    transaction.objectStore('customers').add(mutation.customer)
    transaction.objectStore('properties').add(mutation.property)
    transaction.objectStore('jobs').add(mutation.job)
    transaction.objectStore('outbox').add({ id: mutation.id, state: 'pending', mutation })
    transaction.objectStore('drafts').delete('new-job')
    await committed(transaction)
  } finally {
    database.close()
  }
}

export async function readDraft(): Promise<JobInput | null> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction('drafts', 'readonly')
    const request = transaction.objectStore('drafts').get('new-job')
    await committed(transaction)
    return request.result?.input ?? null
  } finally {
    database.close()
  }
}

export async function writeDraft(input: JobInput | null): Promise<void> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction('drafts', 'readwrite', { durability: 'strict' })
    const store = transaction.objectStore('drafts')
    if (input === null) store.delete('new-job')
    else store.put({ id: 'new-job', input })
    await committed(transaction)
  } finally {
    database.close()
  }
}

export async function updateJob(mutation: UpdateJobMutation): Promise<void> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction([...jobStores, 'outbox','commercial'], 'readwrite', { durability: 'strict' })
    const completion = committed(transaction)
    const jobs = transaction.objectStore('jobs')
    const ledger=transaction.objectStore('commercial').get(mutation.job.id)
    let blocked=false
    const request = jobs.get(mutation.job.id)
    let conflict = false
    request.onsuccess = () => {
      const existing = request.result as Job | undefined
      if(ledger.result?.invoice&&existing?.status!==mutation.job.status&&(mutation.job.status==='completed'||existing?.status==='completed'&&mutation.job.status!=='archived'||ledger.result.review?.at(-1)?.type==='close'&&mutation.job.status!=='archived')){
       blocked=true;transaction.abort();return
      }
      if (!existing || (existing.revision ?? 0) !== mutation.expectedRevision ||
          existing.customerId !== mutation.customer.id || existing.propertyId !== mutation.property.id) {
        conflict = true
        transaction.abort()
        return
      }
      transaction.objectStore('customers').put(mutation.customer)
      transaction.objectStore('properties').put(mutation.property)
      jobs.put(mutation.job)
      transaction.objectStore('outbox').add({ id: mutation.id, state: 'pending', mutation })
    }
    try {
      await completion
    } catch (error) {
      if(blocked)throw Error('Use Job costing and closeout to complete or reopen this invoiced job.')
      if (conflict) throw new Error('This job has changed. Reload before editing again.')
      throw error
    }
  } finally {
    database.close()
  }
}

export const businessFields = ['businessName', 'abn', 'address', 'email', 'phone', 'paymentDetails', 'invoiceTerms'] as const
export type BusinessDetails = Record<typeof businessFields[number], string>
export interface BusinessSettings { id: 'business'; revision: number; details: BusinessDetails }
export function blankBusinessSettings(): BusinessSettings {
  return { id: 'business', revision: 0, details: { businessName: '', abn: '', address: '', email: '', phone: '', paymentDetails: '', invoiceTerms: '' } }
}
export async function readBusinessSettings(): Promise<BusinessSettings> {
  const db = await openDatabase()
  try {
    const tx = db.transaction('settings', 'readonly')
    const request = tx.objectStore('settings').get('business')
    await committed(tx)
    return request.result ?? blankBusinessSettings()
  } finally { db.close() }
}
export async function saveBusinessSettings(previous: BusinessSettings, details: BusinessDetails): Promise<BusinessSettings> {
  const db = await openDatabase()
  try {
    const tx = db.transaction('settings', 'readwrite', { durability: 'strict' })
    const completion = committed(tx)
    const store = tx.objectStore('settings')
    const request = store.get('business')
    let conflict = false
    const next: BusinessSettings = { id: 'business', revision: previous.revision + 1, details: { ...details } }
    request.onsuccess = () => {
      if ((request.result?.revision ?? 0) !== previous.revision) {
        conflict = true
        tx.abort()
      } else store.put(next)
    }
    try { await completion } catch (error) {
      if (conflict) throw new Error('Settings changed in another tab. Copy your edits before reopening Settings.')
      throw error
    }
    return next
  } finally { db.close() }
}

export async function readOutbox():Promise<{workspace:Workspace|null;entries:OutboxEntry[];baselines?:Record<string,number>}> {
  const db=await openDatabase()
  try {
    const tx=db.transaction(['outbox','syncMeta'],'readonly')
    const entries=tx.objectStore('outbox').getAll()
    const binding=tx.objectStore('syncMeta').get('workspace')
    const checkpoints=tx.objectStore('syncMeta').get('job-baselines')
    await committed(tx)
    return {workspace:binding.result?.workspace??null,entries:entries.result as OutboxEntry[],baselines:checkpoints.result?.baselines??{}}
  } finally {db.close()}
}
export async function bindWorkspace(workspace:Workspace,confirmed:boolean):Promise<void>{
  if(!confirmed)throw Error('Explicit adoption of local data is required.')
  const db=await openDatabase()
  try {
    const tx=db.transaction('syncMeta','readwrite',{durability:'strict'})
    const completion=committed(tx)
    const store=tx.objectStore('syncMeta')
    const req=store.get('workspace')
    let conflict=false
    req.onsuccess=()=>{
      const existing=req.result?.workspace
      if(existing && !sameWorkspace(existing,workspace)){conflict=true;tx.abort()}
      else if(!existing)store.add({id:'workspace',workspace})
    }
    try {await completion} catch(error){if(conflict)throw Error('Local data belongs to a different workspace.');throw error}
  } finally {db.close()}
}
export async function recordOutboxOutcome(workspace:Workspace,id:string,outcome:RecordedOutcome):Promise<void>{
  const db=await openDatabase()
  try {
    const tx=db.transaction(['outbox','syncMeta'],'readwrite',{durability:'strict'})
    const completion=committed(tx)
    const binding=tx.objectStore('syncMeta').get('workspace')
    const outbox=tx.objectStore('outbox')
    const entry=outbox.get(id)
    let conflict=false
    entry.onsuccess=()=>{
      if(!sameWorkspace(binding.result?.workspace??null,workspace)||entry.result?.state!=='pending'){conflict=true;tx.abort();return}
      outbox.put({...entry.result,state:outcome.kind,outcome})
    }
    try{await completion}catch(error){if(conflict)throw Error('Outbox state changed; reload before retrying.');throw error}
  } finally{db.close()}
}

export async function listRoofMeasurements(jobId:string):Promise<RoofMeasurementRevision[]>{
  const db=await openDatabase()
  try{
    const tx=db.transaction('roofMeasurements','readonly')
    const request=tx.objectStore('roofMeasurements').getAll()
    await committed(tx)
    return (request.result as RoofMeasurementRevision[]).filter(row=>row.jobId===jobId).sort((a,b)=>b.revision-a.revision)
  }finally{db.close()}
}
export const roofChangeChannel='sheet-set-roof-revisions'
export const profileChannel='sheet-set-profile-revisions'
function announceRoofChange(name=roofChangeChannel){
 // Notifications are advisory. Only committed IndexedDB records determine freshness.
 try{
  const channel=new BroadcastChannel(name)
  channel.postMessage('changed')
  channel.close()
 }catch{/* Browsers without BroadcastChannel recheck on focus. */}
}
export async function saveRoofMeasurement(jobId:string,expectedRevision:number,planes:RoofPlane[],imageEvidenceId?:string,proposalJson?:string,aiOutline?:AiOutlineReference,topologyEdit?:TopologyEdit):Promise<RoofMeasurementRevision>{
  if(aiOutline&&!imageEvidenceId)throw Error('AI outline requires its original image evidence.')
  if(imageEvidenceId&&proposalJson)throw Error('Only one source frame per measurement revision.')
  const proposal=proposalJson?parseModelProposal(proposalJson):undefined
  const roofTotals=measureRoof(planes)
  buildRoof3d(planes,roofTotals)
  const first=planes[0]!
  const record:RoofMeasurementRevision={id:crypto.randomUUID(),jobId,revision:expectedRevision+1,createdAt:new Date().toISOString(),source:proposal?'imported-model':imageEvidenceId?'calibrated-image':'manual-field',imageEvidenceId,proposalJson,aiOutline,proposalSource:proposal?.evidence.sourceName,frame:'local-mm',status:'draft',vertices:first.vertices,pitchCentidegrees:first.pitchCentidegrees,measurement:roofTotals.measurements[0]!,planes,roofTotals,...(topologyEdit?{topologyEdit}: {})}
  const db=await openDatabase()
  try{
    const tx=db.transaction(['jobs','roofMeasurements','imageEvidence'],'readwrite',{durability:'strict'})
    const completion=committed(tx)
    const job=tx.objectStore('jobs').get(jobId)
    const measurements=tx.objectStore('roofMeasurements')
    const evidence=imageEvidenceId?tx.objectStore('imageEvidence').get(imageEvidenceId):undefined
    const history=measurements.getAll()
    let conflict=false,topologyError:Error|undefined,fictional=false,permissionExpired=false
    history.onsuccess=()=>{
      const prior=(history.result as RoofMeasurementRevision[]).filter(row=>row.jobId===jobId)
      const latest=prior.reduce((n,row)=>Math.max(n,row.revision),0)
      if(topologyEdit){try{validateTopologyEdit(topologyEdit,prior,record)}catch(cause){topologyError=cause instanceof Error?cause:Error('Invalid topology correction.');tx.abort();return}}
      if(!job.result||latest!==expectedRevision||(imageEvidenceId&&evidence?.result?.jobId!==jobId)){conflict=true;tx.abort();return}
      if(isFictionalMapSample(evidence?.result?.capture)){fictional=true;tx.abort();return}
      if(evidence?.result&&!imageUseStatus(evidence.result).local){permissionExpired=true;tx.abort();return}
      if(aiOutline){try{const result=parseRoofOutlineRun(aiOutline.runJson,evidence!.result);if(!Number.isInteger(aiOutline.candidateIndex)||!result.candidates[aiOutline.candidateIndex])throw Error('Invalid candidate')}catch{conflict=true;tx.abort();return}}
      measurements.add(record)
    }
    try{await completion}catch(error){if(topologyError)throw topologyError;if(permissionExpired)throw Error('Local imagery permission expired. Use manual measurements or a newly permitted image.');if(fictional)throw Error('Fictional map imagery cannot be used to save job measurements.');if(conflict)throw Error('Job or measurement revision changed. Reopen the job before saving.');throw error}
    announceRoofChange()
    return record
  }finally{db.close()}
}

export async function listPropertyLocations(jobId:string):Promise<PropertyLocationRevision[]>{
 const db=await openDatabase()
 try{
  const tx=db.transaction('propertyLocations','readonly')
  const request=tx.objectStore('propertyLocations').getAll()
  await committed(tx)
  return (request.result as PropertyLocationRevision[]).filter(row=>row.jobId===jobId).sort((a,b)=>b.revision-a.revision)
 }finally{db.close()}
}
export async function savePropertyLocation(jobId:string,jobAddress:string,expectedRevision:number,locator:Locator):Promise<PropertyLocationRevision>{
 const record:PropertyLocationRevision={...locator,id:crypto.randomUUID(),jobId,jobAddress,revision:expectedRevision+1,confirmedAt:new Date().toISOString()}
 const db=await openDatabase()
 try{
  const tx=db.transaction(['jobs','properties','propertyLocations'],'readwrite',{durability:'strict'})
  const completion=committed(tx),jobs=tx.objectStore('jobs'),properties=tx.objectStore('properties'),locations=tx.objectStore('propertyLocations')
  let conflict=false
  const fail=()=>{conflict=true;tx.abort()}
  const job=jobs.get(jobId)
  job.onsuccess=()=>{
   if(!job.result){fail();return}
   const property=properties.get(job.result.propertyId)
   property.onsuccess=()=>{
    if(property.result?.address!==jobAddress){fail();return}
    const history=locations.getAll()
    history.onsuccess=()=>{
     const revision=(history.result as PropertyLocationRevision[]).filter(row=>row.jobId===jobId).reduce((n,row)=>Math.max(n,row.revision),0)
     if(revision!==expectedRevision){fail();return}
     locations.add(record)
    }
   }
  }
  try{await completion}catch(error){if(conflict)throw Error('Job address or location revision changed. Reopen the workspace.');throw error}
  return record
 }finally{db.close()}
}

export async function listImageEvidence(jobId:string):Promise<ImageEvidence[]>{
 const db=await openDatabase()
 try{
  const tx=db.transaction('imageEvidence','readonly')
  const request=tx.objectStore('imageEvidence').getAll()
  await committed(tx)
  return (request.result as ImageEvidence[]).filter(row=>row.jobId===jobId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
 }finally{db.close()}
}
export async function saveImageEvidence(record:ImageEvidence,confirmedLocationId?:string):Promise<void>{
 validateImageCalibration(record)
 if(record.capture)record={...record,capture:parseImageCaptureMetadata(record.capture)}
 if(!imageUseStatus(record).local)throw Error('Local imagery permission has already expired.')
 if(!record.blob.size||record.blob.size>10000000||!['image/png','image/jpeg','image/webp'].includes(record.blob.type)||! /^[0-9a-f]{64}$/.test(record.sha256))throw Error('Invalid local image evidence.')
 const db=await openDatabase()
 try{
  const tx=db.transaction(confirmedLocationId?['jobs','imageEvidence','properties','propertyLocations']:['jobs','imageEvidence'],'readwrite',{durability:'strict'})
  const completion=committed(tx),job=tx.objectStore('jobs').get(record.jobId)
  let stale=false
  const fail=()=>{stale=true;tx.abort()}
  const add=()=>tx.objectStore('imageEvidence').add(record)
  job.onsuccess=()=>{
   if(!job.result){fail();return}
   if(!confirmedLocationId){add();return}
   const property=tx.objectStore('properties').get(job.result.propertyId)
   property.onsuccess=()=>{
    const locations=tx.objectStore('propertyLocations').getAll()
    locations.onsuccess=()=>{
     const latest=(locations.result as PropertyLocationRevision[]).filter(location=>location.jobId===record.jobId).sort((a,b)=>b.revision-a.revision)[0]
     if(!latest||latest.id!==confirmedLocationId||latest.source!=='gnaf-address'||latest.jobAddress!==property.result?.address){fail();return}
     add()
    }
   }
  }
  try{await completion}catch(cause){if(stale&&confirmedLocationId)throw Error('The confirmed map location changed. Reopen the map to load its sample. Manual tracing still works.');throw cause}
 }finally{db.close()}
}

export async function listTakeoffs(jobId:string):Promise<TakeoffRevision[]>{
 const db=await openDatabase()
 try{
  const tx=db.transaction('takeoffs','readonly'),req=tx.objectStore('takeoffs').getAll()
  await committed(tx)
  return (req.result as TakeoffRevision[]).filter(row=>row.jobId===jobId).sort((a,b)=>b.revision-a.revision)
 }finally{db.close()}
}
export async function saveTakeoff(jobId:string,measurement:RoofMeasurementRevision,expectedRevision:number,settings:TakeoffSettings,expectedRelease:string|undefined,profileId?:string):Promise<TakeoffRevision>{
 const result=deriveRoofTakeoff(measurement.planes??[{vertices:measurement.vertices,pitchCentidegrees:measurement.pitchCentidegrees}],settings)
 if(!result||measurement.jobId!==jobId)throw Error('Complete saved roof geometry is required.')
 const record:TakeoffRevision={id:crypto.randomUUID(),jobId,measurementId:measurement.id,measurementRevision:measurement.revision,revision:expectedRevision+1,createdAt:new Date().toISOString(),settings:{...settings},result,status:'draft',algorithm:'convex-strip-v1'}
 const db=await openDatabase()
 try{
  const stores=['jobs','roofMeasurements','takeoffs','syncMeta']
  if(profileId)stores.push('materialProfiles')
  const tx=db.transaction(stores,'readwrite',{durability:'strict'}),completion=committed(tx)
  const job=tx.objectStore('jobs').get(jobId),roof=tx.objectStore('roofMeasurements').getAll(),takeoffs=tx.objectStore('takeoffs')
  const meta=tx.objectStore('syncMeta'),links=meta.getAll()
  const profile=profileId?tx.objectStore('materialProfiles').get(profileId):undefined
  const history=takeoffs.getAll()
  let conflict:string|undefined
  history.onsuccess=()=>{
   const latest=(roof.result as RoofMeasurementRevision[]).filter(r=>r.jobId===jobId).sort((a,b)=>b.revision-a.revision)[0]
   const revision=(history.result as TakeoffRevision[]).filter(r=>r.jobId===jobId).reduce((n,r)=>Math.max(n,r.revision),0)
   if(!job.result||latest?.id!==measurement.id||revision!==expectedRevision){conflict='Roof, release or takeoff revision changed. Reopen the job before saving.';tx.abort();return}
   const release=(links.result as Release[]).filter(r=>r.id.startsWith('release:')&&r.jobId===jobId&&r.roof.id===latest.id).sort((a,b)=>b.revision-a.revision)[0]
   if(release?.id!==expectedRelease){conflict='Roof, release or takeoff revision changed. Reopen the job before saving.';tx.abort();return}
   if(profile&&profile.result?.coverWidthMm!==settings.coverWidthMm){conflict='Changed material profile prevented this save. Review the latest cover width or choose manual cover width.';tx.abort();return}
   if(release)meta.add({id:'takeoff-release:'+record.id,releaseId:release.id})
   takeoffs.add(record)
  }
  try{await completion}catch(error){if(conflict)throw Error(conflict);throw error}
  return record
 }finally{db.close()}
}

export async function listMaterialProfiles():Promise<MaterialProfile[]>{
 const db=await openDatabase()
 try{const tx=db.transaction('materialProfiles','readonly'),req=tx.objectStore('materialProfiles').getAll();await committed(tx);return (req.result as MaterialProfile[]).sort((a,b)=>a.name.localeCompare(b.name))}finally{db.close()}
}
export async function saveMaterialProfile(input:MaterialProfile,expectedRevision:number):Promise<MaterialProfile>{
 const record=validateProfile({...input,revision:expectedRevision+1})
 const db=await openDatabase()
 try{
  const tx=db.transaction('materialProfiles','readwrite',{durability:'strict'}),completion=committed(tx),store=tx.objectStore('materialProfiles'),old=store.get(record.id)
  let conflict=false
  old.onsuccess=()=>{if((old.result?.revision??0)!==expectedRevision){conflict=true;tx.abort();return}store.put(record)}
  try{await completion}catch(e){if(conflict)throw Error('Profile changed in another tab. Reopen Settings.');throw e}
  announceRoofChange(profileChannel)
  return record
 }finally{db.close()}
}
export async function listEstimates(jobId:string):Promise<EstimateRevision[]>{
 const db=await openDatabase()
 try{const tx=db.transaction('estimates','readonly'),req=tx.objectStore('estimates').getAll();await committed(tx);return (req.result as EstimateRevision[]).filter(r=>r.jobId===jobId).sort((a,b)=>b.revision-a.revision)}finally{db.close()}
}
export async function saveEstimate(jobId:string,takeoff:TakeoffRevision,profile:MaterialProfile,manual:ManualCharge[],tax:TaxTreatment,expectedRevision:number):Promise<EstimateRevision>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['jobs','roofMeasurements','takeoffs','materialProfiles','estimates'],'readwrite',{durability:'strict'}),completion=committed(tx)
  const job=tx.objectStore('jobs').get(jobId),roofs=tx.objectStore('roofMeasurements').getAll(),takeoffs=tx.objectStore('takeoffs').getAll(),actualProfile=tx.objectStore('materialProfiles').get(profile.id),estimates=tx.objectStore('estimates'),history=estimates.getAll()
  let record:EstimateRevision|undefined,reason='Saved source revision changed. Reopen the job before estimating.'
  history.onsuccess=()=>{
   const roof=(roofs.result as RoofMeasurementRevision[]).filter(r=>r.jobId===jobId).sort((a,b)=>b.revision-a.revision)[0]
   const current=(takeoffs.result as TakeoffRevision[]).filter(r=>r.jobId===jobId).sort((a,b)=>b.revision-a.revision)[0]
   const revision=(history.result as EstimateRevision[]).filter(r=>r.jobId===jobId).reduce((n,r)=>Math.max(n,r.revision),0)
   if(!job.result||!current||current.id!==takeoff.id||current.measurementId!==roof?.id||actualProfile.result?.revision!==profile.revision||revision!==expectedRevision){tx.abort();return}
   try{record={...buildEstimate(current,actualProfile.result,manual,tax),id:crypto.randomUUID(),jobId,revision:revision+1,createdAt:new Date().toISOString(),status:'draft',manualCharges:manual.map(r=>({...r}))};estimates.add(record)}catch(e){reason=e instanceof Error?e.message:reason;tx.abort()}
  }
  try{await completion}catch{throw Error(reason)}
  if(!record)throw Error('Estimate was not saved.')
  return record
 }finally{db.close()}
}

export async function readCommercial(jobId:string):Promise<CommercialState>{
 const db=await openDatabase()
 try{const tx=db.transaction('commercial','readonly'),req=tx.objectStore('commercial').get(jobId);await committed(tx);return req.result??emptyCommercial(jobId)}finally{db.close()}
}
export async function updateCommercial(jobId:string,expectedRevision:number,command:CommercialCommand,onJob?:(record:JobRecord)=>void):Promise<CommercialState>{
 const db=await openDatabase()
 try{
  const tx=db.transaction([...jobStores,'settings','roofMeasurements','takeoffs','materialProfiles','estimates','commercial','syncMeta','outbox'],'readwrite',{durability:'strict'}),completion=committed(tx)
  let changed:JobRecord|undefined
  const meta=command.type==='close'?tx.objectStore('syncMeta').getAll():undefined
  const jobs=tx.objectStore('jobs').getAll(),customers=tx.objectStore('customers').getAll(),properties=tx.objectStore('properties').getAll(),business=tx.objectStore('settings').get('business'),roofs=tx.objectStore('roofMeasurements').getAll(),takeoffs=tx.objectStore('takeoffs').getAll(),profiles=tx.objectStore('materialProfiles').getAll(),estimates=tx.objectStore('estimates').getAll(),commercial=tx.objectStore('commercial'),all=commercial.getAll()
  let result:CommercialState|undefined,reason='Commercial records changed. Reopen the job.'
  all.onsuccess=()=>{
   try{
    const rows=all.result as CommercialState[],state=rows.find(r=>r.id===jobId)??emptyCommercial(jobId)
    const job=(jobs.result as Job[]).find(j=>j.id===jobId)
    if(!job||state.revision!==expectedRevision)throw Error(reason)
    const customer=(customers.result as Customer[]).find(c=>c.id===job.customerId),property=(properties.result as Property[]).find(p=>p.id===job.propertyId)
    if(!customer||!property)throw Error('Job links incomplete.')
    const latest=(estimates.result as EstimateRevision[]).filter(r=>r.jobId===jobId).sort((a,b)=>b.revision-a.revision)[0]
    const roof=(roofs.result as RoofMeasurementRevision[]).filter(r=>r.jobId===jobId).sort((a,b)=>b.revision-a.revision)[0]
    const takeoff=(takeoffs.result as TakeoffRevision[]).filter(r=>r.jobId===jobId).sort((a,b)=>b.revision-a.revision)[0]
    const profile=(profiles.result as MaterialProfile[]).find(r=>r.id===latest?.profile.id)
    const sourceCurrent=!!latest&&!!takeoff&&latest.takeoffId===takeoff.id&&latest.measurementId===roof?.id&&takeoff.measurementId===roof?.id&&profile?.revision===latest.profile.revision
    if(command.type==='quote'&&command.number&&rows.some(r=>r.quotes.some(q=>q.number?.toLowerCase()===command.number!.trim().toLowerCase())))throw Error('Quote number already recorded on a job.')
    if(command.type==='record-issued'&&rows.some(r=>r.issued?.number.toLowerCase()===command.number.trim().toLowerCase()))throw Error('Invoice number already recorded on a job.')
    result=applyCommercial(state,command,{id:crypto.randomUUID(),at:new Date().toISOString(),context:{estimate:latest,customerName:customer.name,address:property.address,business:business.result?.details??blankBusinessSettings().details,sourceCurrent}})
    if(command.type==='payment'&&rows.some(r=>r.id!==jobId&&r.payments.some(p=>p.reference.toLowerCase()===command.reference.trim().toLowerCase())))throw Error('Receipt reference belongs to another invoice. Check allocation before posting.')
    if(command.type==='close'||command.type==='reopen'){
     if(job.status==='archived'&&command.type==='close')throw Error('Restore the archived job before closing.')
     if(command.type==='close'){
      const q=state.invoice!.quote,records=new Map(meta!.result.map(r=>[r.id,r]))
      const link=records.get('takeoff-release:'+q.estimate.takeoffId)
      if(!roof||roof.id!==q.estimate.measurementId||link?.releaseId!==command.releaseId||records.get(command.releaseId)?.roof?.id!==roof.id||
       records.get(archiveId('quote',q.id))?.sha256!==command.quoteHash||records.get(archiveId('invoice',q.id))?.sha256!==command.invoiceHash)
       throw Error('Closeout evidence changed. Check the signed measurement and archived documents again.')
     }
     const update=prepareJobUpdate({job,customer,property},{customerName:customer.name,address:property.address,notes:job.notes},command.type==='close'?'completed':'active',crypto.randomUUID(),new Date().toISOString())
     if(!update.ok)throw Error('Job details are incomplete.')
     const mutation=update.mutation
     tx.objectStore('jobs').put(mutation.job)
     tx.objectStore('outbox').add({id:mutation.id,state:'pending',mutation})
     changed=mutation
    }
    commercial.put(result)
   }catch(e){reason=e instanceof Error?e.message:reason;tx.abort()}
  }
  try{await completion}catch{throw Error(reason)}
  if(!result)throw Error('Commercial record was not saved.')
  if(changed)onJob?.(changed)
  return result
 }finally{db.close()}
}

export async function readInvoiceTemplate():Promise<InvoiceTemplate|null>{
 const db=await openDatabase()
 try{const tx=db.transaction('settings','readonly'),req=tx.objectStore('settings').get('invoice-template');await committed(tx);return req.result??null}finally{db.close()}
}
export async function saveInvoiceTemplate(file:Blob):Promise<InvoiceTemplate>{
 const blob=await verifyInvoiceBackground(file)
 const record:InvoiceTemplate={id:'invoice-template',sha256:invoiceTemplateSha256,blob,importedAt:new Date().toISOString()}
 const db=await openDatabase()
 try{const tx=db.transaction('settings','readwrite',{durability:'strict'}),completion=committed(tx);tx.objectStore('settings').put(record);await completion;return record}finally{db.close()}
}

export async function readJobPullCheckpoint(workspace:Workspace):Promise<JobPullCheckpoint>{
 const db=await openDatabase()
 try{const tx=db.transaction('syncMeta','readonly'),meta=tx.objectStore('syncMeta'),binding=meta.get('workspace'),checkpoint=meta.get('job-pull');await committed(tx);if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace changed.');return checkpoint.result?.checkpoint??{cursor:'0',held:[]}}finally{db.close()}
}
export async function mergeIncomingJobs(workspace:Workspace,after:string,page:JobPage):Promise<{received:number;held:number}>{
 const db=await openDatabase()
 try{
  const tx=db.transaction([...jobStores,'outbox','syncMeta','syncConflicts'],'readwrite',{durability:'strict'}),done=committed(tx)
  const jobs=tx.objectStore('jobs'),customers=tx.objectStore('customers'),properties=tx.objectStore('properties'),meta=tx.objectStore('syncMeta')
  const js=jobs.getAll(),cs=customers.getAll(),ps=properties.getAll(),entries=tx.objectStore('outbox').getAll(),binding=meta.get('workspace'),checkpoints=meta.get('job-baselines'),pull=meta.get('job-pull')
  let result={received:0,held:0}
  pull.onsuccess=()=>{
   try{
    if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace changed.')
    const c=new Map((cs.result as Customer[]).map(r=>[r.id,r])),p=new Map((ps.result as Property[]).map(r=>[r.id,r]))
    const local=(js.result as Job[]).map(job=>{const customer=c.get(job.customerId),property=p.get(job.propertyId);if(!customer||!property)throw Error('Incomplete links');return {job,customer,property}})
    const checkpoint:JobPullCheckpoint=pull.result?.checkpoint??{cursor:'0',held:[]}
    if(checkpoint.cursor!==after)throw Error('Pull checkpoint changed.')
    const plan=planIncomingPage(local,entries.result as OutboxEntry[],checkpoint,page)
    const conflictStore=tx.objectStore('syncConflicts')
    for(const change of plan.held){
     const current=local.find(row=>row.job.id===change.record.job.id)??null
     const id='job:'+change.record.job.id+':'+change.cursor+':'+(current?.job.revision??0)
     const existing=conflictStore.get(id)
     existing.onsuccess=()=>{if(!existing.result)conflictStore.add({id,kind:'job',key:change.record.job.id,local:current,remote:change.record,at:new Date().toISOString()})}
    }
    const baselines={...(checkpoints.result?.baselines??{})}
    for(const row of plan.accepted){jobs.put(row.job);customers.put(row.customer);properties.put(row.property);baselines[row.job.id]=row.job.revision??0}
    meta.put({id:'job-baselines',baselines});meta.put({id:'job-pull',checkpoint:{cursor:plan.cursor,held:plan.held}});result={received:plan.accepted.length,held:plan.held.length}
   }catch{tx.abort()}
  }
  await done;return result
 }finally{db.close()}
}

export async function readSharedLocal(workspace:Workspace):Promise<{rows:SharedRecord[];bases:SharedRecord[]}>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['settings','materialProfiles','syncMeta'],'readonly'),b=tx.objectStore('settings').get('business'),p=tx.objectStore('materialProfiles').getAll(),meta=tx.objectStore('syncMeta'),binding=meta.get('workspace'),bases=meta.get('shared-baselines')
  await committed(tx)
  if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
  const rows=[...(b.result?.revision>0?[{kind:'business',id:'business',value:b.result}]:[]),...(p.result as MaterialProfile[]).map(value=>({kind:'profile',id:value.id,value}))].map(parseSharedRecord)
  return {rows,bases:(bases.result?.rows??[]).map(parseSharedRecord)}
 }finally{db.close()}
}
export async function applySharedLocal(workspace:Workspace,expected:SharedRecord|null,remote:SharedRecord,pull:boolean):Promise<boolean>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['settings','materialProfiles','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx),meta=tx.objectStore('syncMeta'),binding=meta.get('workspace'),bases=meta.get('shared-baselines'),store=tx.objectStore(remote.kind==='business'?'settings':'materialProfiles'),current=store.get(remote.id)
  let applied=false
  current.onsuccess=()=>{
   try{
    if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
    const existing=current.result?.revision>0?parseSharedRecord({kind:remote.kind,id:remote.id,value:current.result}):null
    // Never overwrite an edit committed while network sync was running.
    if(!recordEqual(existing,expected))return
    if(pull)store.put(remote.value)
    const rows=((bases.result?.rows??[]) as SharedRecord[]).filter(r=>recordKey(r)!==recordKey(remote))
    meta.put({id:'shared-baselines',rows:[...rows,remote]});applied=true
   }catch{tx.abort()}
  }
  await done
  if(applied&&pull&&remote.kind==='profile')announceRoofChange(profileChannel)
  return applied
 }finally{db.close()}
}

export async function readCaptureLocal(workspace:Workspace):Promise<{rows:CaptureHistory[];blocked:string[];jobs:string[]}>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['roofMeasurements','propertyLocations','jobs','outbox','syncMeta'],'readonly'),roofs=tx.objectStore('roofMeasurements').getAll(),locations=tx.objectStore('propertyLocations').getAll(),jobs=tx.objectStore('jobs').getAll(),outbox=tx.objectStore('outbox').getAll(),binding=tx.objectStore('syncMeta').get('workspace')
  await committed(tx)
  if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
  const pending=new Set((outbox.result as OutboxEntry[]).filter(isUnacknowledged).map(e=>e.mutation.job.id)),rows:CaptureHistory[]=[],blocked:string[]=[]
  const jobIds=(jobs.result as Job[]).map(j=>j.id)
  for(const jobId of jobIds)for(const [kind,records] of [['roof',roofs.result],['location',locations.result]] as const){
   const group=(records as (RoofMeasurementRevision|PropertyLocationRevision)[]).filter(r=>r.jobId===jobId).sort((a,b)=>a.revision-b.revision)
   if(pending.has(jobId))blocked.push(kind+':'+jobId)
   if(!group.length)continue
   try{rows.push(parseCaptureHistory({kind,jobId,rows:group}))}catch{if(!blocked.includes(kind+':'+jobId))blocked.push(kind+':'+jobId)}
  }
  return {rows,blocked,jobs:jobIds}
 }finally{db.close()}
}
export async function appendCaptureLocal(workspace:Workspace,expected:CaptureHistory|null,remote:CaptureHistory,verified:ReadonlyMap<string,EvidenceManifest>):Promise<boolean>{
 const db=await openDatabase()
 try{
  const name=remote.kind==='roof'?'roofMeasurements':'propertyLocations'
  const tx=db.transaction([name,'jobs','outbox','syncMeta','imageEvidence'],'readwrite',{durability:'strict'}),done=committed(tx),store=tx.objectStore(name),binding=tx.objectStore('syncMeta').get('workspace'),job=tx.objectStore('jobs').get(remote.jobId),outbox=tx.objectStore('outbox').getAll(),images=tx.objectStore('imageEvidence').getAll(),all=store.getAll()
  let applied=false
  all.onsuccess=()=>{
   try{
    if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
    if(!job.result||(outbox.result as OutboxEntry[]).some(e=>isUnacknowledged(e)&&e.mutation.job.id===remote.jobId))return
    const rows=(all.result as (RoofMeasurementRevision|PropertyLocationRevision)[]).filter(r=>r.jobId===remote.jobId).sort((a,b)=>a.revision-b.revision)
    let local:CaptureHistory|null=null
    try{if(rows.length)local=parseCaptureHistory({kind:remote.kind,jobId:remote.jobId,rows})}catch{return}
    if(!captureEqual(local,expected))return
    validateCaptureSources(remote,verified)
    if(remote.kind==='roof'&&remote.rows.some(r=>r.source==='calibrated-image'&&!(images.result as ImageEvidence[]).some(e=>e.id===r.imageEvidenceId&&e.jobId===remote.jobId&&e.sha256===verified.get(e.id)?.sha256)))return
    const ids=new Set((all.result as (RoofMeasurementRevision|PropertyLocationRevision)[]).map(r=>r.id))
    const additions=remote.rows.slice(rows.length)
    if(additions.some(r=>ids.has(r.id)))return
    for(const r of additions)store.add(r)
    applied=true
   }catch{tx.abort()}
  }
  await done
  if(applied&&remote.kind==='roof')announceRoofChange()
  return applied
 }finally{db.close()}
}

export async function readDerivedLocal(workspace:Workspace){
 const db=await openDatabase()
 try{
  const tx=db.transaction(['jobs','roofMeasurements','takeoffs','estimates','commercial','outbox','syncMeta'],'readonly'),jobs=tx.objectStore('jobs').getAll(),roofs=tx.objectStore('roofMeasurements').getAll(),takeoffs=tx.objectStore('takeoffs').getAll(),estimates=tx.objectStore('estimates').getAll(),commercial=tx.objectStore('commercial').getAll(),entries=tx.objectStore('outbox').getAll(),binding=tx.objectStore('syncMeta').get('workspace')
  await committed(tx)
  if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
  return {jobs:(jobs.result as Job[]).map(j=>j.id),roofs:roofs.result as RoofMeasurementRevision[],takeoffs:takeoffs.result as TakeoffRevision[],estimates:estimates.result as EstimateRevision[],commercial:commercial.result as CommercialState[],blocked:new Set((entries.result as OutboxEntry[]).filter(isUnacknowledged).map(e=>e.mutation.job.id))}
 }finally{db.close()}
}
export async function appendDerivedLocal(workspace:Workspace,expected:DerivedHistory|null,remote:DerivedHistory):Promise<boolean>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['jobs','roofMeasurements','takeoffs','estimates','outbox','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx),t=tx.objectStore('takeoffs'),e=tx.objectStore('estimates'),allT=t.getAll(),allE=e.getAll(),roofs=tx.objectStore('roofMeasurements').getAll(),job=tx.objectStore('jobs').get(remote.jobId),entries=tx.objectStore('outbox').getAll(),binding=tx.objectStore('syncMeta').get('workspace')
  let applied=false
  binding.onsuccess=()=>{
   try{
    if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
    if(!job.result||(entries.result as OutboxEntry[]).some(e=>isUnacknowledged(e)&&e.mutation.job.id===remote.jobId))return
    const ts=(allT.result as TakeoffRevision[]).filter(r=>r.jobId===remote.jobId).sort((a,b)=>a.revision-b.revision),es=(allE.result as EstimateRevision[]).filter(r=>r.jobId===remote.jobId).sort((a,b)=>a.revision-b.revision)
    const local=ts.length||es.length?{jobId:remote.jobId,takeoffs:ts,estimates:es}:null
    if(!derivedEqual(local,expected))return
    parseDerivedHistory(remote,roofs.result as RoofMeasurementRevision[])
    const additionsT=remote.takeoffs.slice(ts.length),additionsE=remote.estimates.slice(es.length)
    if(additionsT.some(r=>(allT.result as TakeoffRevision[]).some(v=>v.id===r.id))||additionsE.some(r=>(allE.result as EstimateRevision[]).some(v=>v.id===r.id)))return
    for(const r of additionsT)t.add(r)
    for(const r of additionsE)e.add(r)
    applied=true
   }catch{tx.abort()}
  }
  await done;return applied
 }finally{db.close()}
}

export async function appendCommercialLocal(workspace:Workspace,expected:CommercialState|null,remote:CommercialState):Promise<boolean>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['jobs','estimates','takeoffs','roofMeasurements','commercial','outbox','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx),store=tx.objectStore('commercial'),all=store.getAll(),job=tx.objectStore('jobs').get(remote.id),estimates=tx.objectStore('estimates').getAll(),takeoffs=tx.objectStore('takeoffs').getAll(),roofs=tx.objectStore('roofMeasurements').getAll(),entries=tx.objectStore('outbox').getAll(),binding=tx.objectStore('syncMeta').get('workspace')
  let applied=false
  binding.onsuccess=()=>{
   try{
    if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
    if(!job.result||(entries.result as OutboxEntry[]).some(e=>isUnacknowledged(e)&&e.mutation.job.id===remote.id))return
    const rows=all.result as CommercialState[],current=rows.find(r=>r.id===remote.id)??null
    if(!commercialEqual(current,expected)||planCommercialSync(current,remote)!=='pull')return
    const group={jobId:remote.id,takeoffs:(takeoffs.result as TakeoffRevision[]).filter(r=>r.jobId===remote.id).sort((a,b)=>a.revision-b.revision),estimates:(estimates.result as EstimateRevision[]).filter(r=>r.jobId===remote.id).sort((a,b)=>a.revision-b.revision)}
    const validated=parseDerivedHistory(group,roofs.result as RoofMeasurementRevision[])
    parseCommercialHistory(remote,validated.estimates)
    if(remote.issued&&rows.some(r=>r.id!==remote.id&&r.issued?.number.toLowerCase()===remote.issued?.number.toLowerCase()))return
    const numbers=new Set(remote.quotes.map(q=>q.number?.toLowerCase()).filter(Boolean))
    if(rows.some(r=>r.id!==remote.id&&r.quotes.some(q=>q.number&&numbers.has(q.number.toLowerCase()))))return
    const references=new Set(remote.payments.map(p=>p.reference.toLowerCase()))
    if(rows.some(r=>r.id!==remote.id&&r.payments.some(p=>references.has(p.reference.toLowerCase()))))return
    store.put(remote);applied=true
   }catch{tx.abort()}
  }
  await done;return applied
 }finally{db.close()}
}

export async function readBoundInvoiceTemplate(workspace:Workspace):Promise<InvoiceTemplate|null>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['settings','syncMeta'],'readonly'),binding=tx.objectStore('syncMeta').get('workspace'),req=tx.objectStore('settings').get('invoice-template')
  await committed(tx)
  if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
  return req.result??null
 }finally{db.close()}
}
export async function installBoundInvoiceTemplate(workspace:Workspace,template:InvoiceTemplate):Promise<boolean>{
 if(template.id!=='invoice-template'||template.sha256!==invoiceTemplateSha256||!Number.isFinite(Date.parse(template.importedAt)))throw Error('Invalid invoice artwork metadata.')
 const blob=await verifyInvoiceBackground(template.blob)
 const db=await openDatabase()
 try{
  const tx=db.transaction(['settings','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx),store=tx.objectStore('settings'),binding=tx.objectStore('syncMeta').get('workspace'),current=store.get('invoice-template')
  let installed=false
  current.onsuccess=()=>{try{
   if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
   if(current.result)return
   store.add({...template,blob});installed=true
  }catch{tx.abort()}}
  await done
  return installed
 }finally{db.close()}
}

export async function readEvidenceLocal(workspace:Workspace):Promise<{records:ImageEvidence[];jobs:string[]}>{
 const db=await openDatabase()
 try{
  const tx=db.transaction(['imageEvidence','jobs','outbox','syncMeta'],'readonly'),records=tx.objectStore('imageEvidence').getAll(),jobs=tx.objectStore('jobs').getAll(),outbox=tx.objectStore('outbox').getAll(),binding=tx.objectStore('syncMeta').get('workspace')
  await committed(tx)
  if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
  const pending=new Set((outbox.result as OutboxEntry[]).filter(isUnacknowledged).map(e=>e.mutation.job.id))
  return {records:(records.result as ImageEvidence[]).filter(record=>!isFictionalMapSample(record.capture)),jobs:(jobs.result as Job[]).map(j=>j.id).filter(id=>!pending.has(id))}
 }finally{db.close()}
}
export async function installEvidenceLocal(workspace:Workspace,record:ImageEvidence,expected:EvidenceManifest):Promise<boolean>{
 const actual=await describeEvidence(record)
 if(!evidenceEqual(actual,expected))throw Error('Evidence metadata mismatch.')
 const db=await openDatabase()
 try{
  const tx=db.transaction(['imageEvidence','jobs','outbox','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx),store=tx.objectStore('imageEvidence'),binding=tx.objectStore('syncMeta').get('workspace'),job=tx.objectStore('jobs').get(record.jobId),outbox=tx.objectStore('outbox').getAll(),current=store.get(record.id)
  let installed=false
  current.onsuccess=()=>{try{
   if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace mismatch.')
   if(current.result||!job.result||(outbox.result as OutboxEntry[]).some(e=>isUnacknowledged(e)&&e.mutation.job.id===record.jobId))return
   store.add(record);installed=true
  }catch{tx.abort()}}
  await done;return installed
 }finally{db.close()}
}

export async function deferOutbox(workspace:Workspace,id:string,attempts:number,nextAttemptAt:number):Promise<void>{
 const db=await openDatabase()
 try{const tx=db.transaction(['outbox','syncMeta'],'readwrite',{durability:'strict'}),completion=committed(tx),binding=tx.objectStore('syncMeta').get('workspace'),outbox=tx.objectStore('outbox'),entry=outbox.get(id)
 entry.onsuccess=()=>{if(!sameWorkspace(binding.result?.workspace??null,workspace)||entry.result?.state!=='pending'){tx.abort();return}outbox.put({...entry.result,attempts,nextAttemptAt})}
 await completion
 }finally{db.close()}
}

export type SyncConflict={id:string;kind:string;key:string;local:unknown;remote:unknown;at:string}
export async function retainSyncConflict(workspace:Workspace,kind:string,key:string,local:unknown,remote:unknown){
 const bytes=new TextEncoder().encode(JSON.stringify([kind,key,local,remote]))
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
 const db=await openDatabase()
 try{const tx=db.transaction(['syncMeta','syncConflicts'],'readwrite',{durability:'strict'}),done=committed(tx),binding=tx.objectStore('syncMeta').get('workspace'),store=tx.objectStore('syncConflicts'),existing=store.get(id)
  existing.onsuccess=()=>{if(!sameWorkspace(binding.result?.workspace??null,workspace)){tx.abort();return}if(!existing.result)store.add({id,kind,key,local,remote,at:new Date().toISOString()})}
  await done
 }finally{db.close()}
}
export async function readSyncConflicts(workspace:Workspace):Promise<{history:SyncConflict[];checkpoint:JobPullCheckpoint}>{
 const db=await openDatabase()
 try{const tx=db.transaction(['syncMeta','syncConflicts'],'readonly'),meta=tx.objectStore('syncMeta'),binding=meta.get('workspace'),pull=meta.get('job-pull'),rows=tx.objectStore('syncConflicts').getAll();await committed(tx)
  if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace changed.')
  return {history:rows.result,checkpoint:pull.result?.checkpoint??{cursor:'0',held:[]}}
 }finally{db.close()}
}
/** Explicit operator selection. Never delete the local or remote evidence. */
export async function acceptHeldServerJob(workspace:Workspace,jobId:string,cursor:string,expectedLocal:JobRecord){
 if(!navigator.locks)throw Error('Safe cross-tab synchronisation unavailable.')
 return navigator.locks.request('sheet-set-job-sync',async()=>{
  const db=await openDatabase()
  try{
   const tx=db.transaction([...jobStores,'outbox','syncMeta','syncConflicts'],'readwrite',{durability:'strict'}),done=committed(tx)
   const meta=tx.objectStore('syncMeta'),jobs=tx.objectStore('jobs'),customers=tx.objectStore('customers'),properties=tx.objectStore('properties'),outbox=tx.objectStore('outbox')
   const binding=meta.get('workspace'),pull=meta.get('job-pull'),base=meta.get('job-baselines'),j=jobs.get(jobId),cs=customers.getAll(),ps=properties.getAll(),entries=outbox.getAll()
   entries.onsuccess=()=>{try{
    if(!sameWorkspace(binding.result?.workspace??null,workspace))throw Error('Workspace changed.')
    const checkpoint:JobPullCheckpoint=pull.result?.checkpoint
    const change=checkpoint?.held.find(r=>r.cursor===cursor&&r.record.job.id===jobId)
    if(!change||!j.result)throw Error('Conflict no longer current.')
    const row=change.record,job=j.result as Job
    if(job.customerId!==row.customer.id||job.propertyId!==row.property.id||Date.parse(job.createdAt)!==Date.parse(row.job.createdAt))throw Error('Job identity conflict requires recovery.')
    const customer=(cs.result as Customer[]).find(c=>c.id===job.customerId),property=(ps.result as Property[]).find(p=>p.id===job.propertyId)
    if(!customer||!property)throw Error('Incomplete local links.')
    const local={job,customer,property}
    if(JSON.stringify(local)!==JSON.stringify(expectedLocal))throw Error('Local version changed.')
    const allEntries=entries.result as OutboxEntry[]
    const confirmed=Math.max(base.result?.baselines?.[jobId]??0,...allEntries.filter(e=>e.state==='applied'&&e.mutation.job.id===jobId).map(e=>mutationRevision(e.mutation)))
    if((row.job.revision??0)<confirmed)throw Error('Stale server revision cannot supersede acknowledged data.')
    const superseded=allEntries.filter(e=>isUnacknowledged(e)&&e.mutation.job.id===jobId)
    // Preserve the exact final local snapshot and every superseded mutation.
    tx.objectStore('syncConflicts').add({id:crypto.randomUUID(),kind:'job-resolution',key:jobId,local:{record:local,mutations:superseded},remote:row,at:new Date().toISOString()})
    for(const entry of superseded)outbox.put({...entry,state:'superseded'})
    jobs.put(row.job);customers.put(row.customer);properties.put(row.property)
    meta.put({id:'job-baselines',baselines:{...base.result?.baselines,[jobId]:row.job.revision??0}})
    // Keep the held row until the next pull re-evaluates it, even if its cursor is behind the high-water mark.
   }catch{tx.abort()}}
   await done
  }finally{db.close()}
 })
}

async function withBackupLock<T>(work:()=>Promise<T>){
 if(!navigator.locks)throw Error('Safe cross-tab recovery unavailable.')
 return navigator.locks.request('sheet-set-job-sync',work)
}
function auditBackup(store:IDBObjectStore,prior:unknown,kind:'export'|'restore'){
 const result=prior as {events?:unknown[]}|undefined
 store.put({id:'backup-audit',events:[...(result?.events??[]).slice(-99),{kind,at:new Date().toISOString()}]})
}
export async function exportWorkspaceBackup(password:string):Promise<string>{
 return withBackupLock(async()=>{
  const db=await openDatabase()
  try{
   const tx=db.transaction([...backupStores],'readonly'),requests=backupStores.map(k=>tx.objectStore(k).getAll()),data=emptyBackup()
   await committed(tx)
   for(const [i,k] of backupStores.entries())data[k]=requests[i]!.result
   const encrypted=await sealBackup(data,password)
   const audit=db.transaction('syncMeta','readwrite',{durability:'strict'}),done=committed(audit),store=audit.objectStore('syncMeta'),prior=store.get('backup-audit')
   prior.onsuccess=()=>auditBackup(store,prior.result,'export')
   await done
   return encrypted
  }finally{db.close()}
 })
}
export async function restoreWorkspaceBackup(json:string,password:string){
 // Complete decryption, manifest, original evidence and domain validation before any write.
 const data=await openBackup(json,password)
 if(data.imageEvidence.some(row=>!imageUseStatus(row as unknown as ImageEvidence).local))throw Error('Backup not restored: local imagery permission has expired for one or more captures. Existing records were not changed.')
 return withBackupLock(async()=>{
  const db=await openDatabase()
  try{
   const tx=db.transaction([...backupStores],'readwrite',{durability:'strict'}),done=committed(tx)
   const requests=backupStores.map(k=>tx.objectStore(k).getAll())
   let reason=''
   requests.at(-1)!.onsuccess=()=>{try{
    const target=emptyBackup();for(const [i,k] of backupStores.entries())target[k]=requests[i]!.result
    assertRestoreTarget(data,target)
    for(const k of backupStores)for(const row of data[k]){
     if(k==='syncMeta'&&row.id==='workspace')continue
     tx.objectStore(k).add(row)
    }
    auditBackup(tx.objectStore('syncMeta'),data.syncMeta.find(r=>r.id==='backup-audit'),'restore')
   }catch(error){reason=error instanceof Error?error.message:'Invalid restore target.';tx.abort()}}
   try{await done}catch(error){if(reason)throw Error(reason);throw error}
  }finally{db.close()}
 })
}

export async function listCommercialSummaries(){
 const db=await openDatabase()
 try{
  const tx=db.transaction('commercial','readonly')
  const request=tx.objectStore('commercial').getAll()
  await committed(tx)
  return new Map((request.result as CommercialState[]).map(state=>[state.id,{
   quoteCount:state.quotes.length,quotes:state.quotes.flatMap(q=>q.number?[q.number,q.id]:[q.id]),invoice:state.issued?.number,
   accepted:Boolean(state.acceptance),draft:Boolean(state.invoice),
   balance:invoiceBalance(state).balanceCents
  }]))
 }finally{db.close()}
}

import {canonical} from '../../../packages/jobs/capture-history.ts'
import {fieldCheck,fieldReview} from '../../../packages/jobs/geometry-review.ts'
import type {FieldCheck,FieldCheckInput} from '../../../packages/jobs/geometry-review.ts'
export const fieldCheckChannel='sheet-set-field-checks'
export async function readFieldReview(roof:RoofMeasurementRevision){
 const db=await openDatabase()
 try{
  const tx=db.transaction(['roofMeasurements','syncMeta']),roofs=tx.objectStore('roofMeasurements').getAll(),meta=tx.objectStore('syncMeta').getAll()
  await committed(tx)
  return fieldReview(roof,roofs.result,meta.result.filter(r=>r.id.startsWith('field-check:')))
 }finally{db.close()}
}
export async function saveFieldCheck(roof:RoofMeasurementRevision,input:FieldCheckInput){
 const db=await openDatabase()
 try{
  const tx=db.transaction(['roofMeasurements','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx)
  const rows=tx.objectStore('roofMeasurements').getAll()
  let row:FieldCheck|undefined,reason='Measurement changed. Reopen this job and recheck the saved edge.'
  rows.onsuccess=()=>{
   const latest=(rows.result as RoofMeasurementRevision[]).filter(r=>r.jobId===roof.jobId).sort((a,b)=>b.revision-a.revision)[0]
   if(latest?.id!==roof.id)return
   try{row=fieldCheck(latest,input);tx.objectStore('syncMeta').put(row)}
   catch(error){reason=error instanceof Error?error.message:reason;tx.abort()}
  }
  try{await done}catch{throw Error(reason)}
  if(!row)throw Error(reason)
  announceRoofChange(fieldCheckChannel)
 }finally{db.close()}
}
import {releaseMeasurement} from '../../../packages/jobs/measurement-release.ts'
import type {Release,Review} from '../../../packages/jobs/measurement-release.ts'
export async function releases(jobId:string){
 const db=await openDatabase()
 try{
  const tx=db.transaction('syncMeta','readonly'),req=tx.objectStore('syncMeta').getAll()
  await committed(tx)
  return (req.result as Release[]).filter(r=>r.id.startsWith('release:')&&r.jobId===jobId).sort((a,b)=>b.revision-a.revision)
 }finally{db.close()}
}
export async function signMeasurement(roof:RoofMeasurementRevision,review:Review,previous:number){
 const db=await openDatabase()
 try{
  const tx=db.transaction(['jobs','roofMeasurements','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx)
  const job=tx.objectStore('jobs').get(roof.jobId),rows=tx.objectStore('roofMeasurements').getAll()
  const meta=tx.objectStore('syncMeta'),history=meta.getAll()
  let release:Release|undefined,reason='Measurement or release changed. Reopen this job and review again.'
  history.onsuccess=()=>{
   const latest=(rows.result as RoofMeasurementRevision[]).filter(r=>r.jobId===roof.jobId).sort((a,b)=>b.revision-a.revision)[0]
   const count=history.result.filter(r=>r.id.startsWith('release:')&&r.jobId===roof.jobId).length
   if(!job.result||latest?.id!==roof.id||count!==previous)return
   const {checks,priorIssues}=fieldReview(latest,rows.result,history.result.filter(r=>r.id.startsWith('field-check:')))
   if(priorIssues.length){reason=priorIssues.join(' ');return}
   if(canonical(checks)!==canonical(review.fieldChecks??[])){
    reason='Field checks changed. Review the latest comparisons before signing.'
    return
   }
   try{release=releaseMeasurement(latest,review,previous+1,new Date().toISOString());meta.add(release)}
   catch(error){reason=error instanceof Error?error.message:reason;tx.abort()}
  }
  try{await done}catch{throw Error(reason)}
  if(!release)throw Error(reason)
  return release
 }finally{db.close()}
}

export async function takeoffRelease(takeoff:TakeoffRevision){
 const db=await openDatabase()
 try{
  const tx=db.transaction('syncMeta','readonly'),meta=tx.objectStore('syncMeta')
  const req=meta.get('takeoff-release:'+takeoff.id)
  let release:Release|undefined,reason='Measurement or release changed. Reopen this job and review again.'
  req.onsuccess=()=>{
   if(!req.result)return
   const lookup=meta.get(req.result.releaseId)
   lookup.onsuccess=()=>{release=lookup.result}
  }
  await committed(tx)
  if(!req.result)return undefined
  if(!release||release.status!=='released'||release.jobId!==takeoff.jobId||
     release.roof.id!==takeoff.measurementId||release.roof.revision!==takeoff.measurementRevision)
   throw Error('The local sign-off does not match this takeoff.')
  return release.id
 }finally{db.close()}
}

import type {ArchivedPdf} from '../../../packages/jobs/document-archive.ts'
import {verifyArchive} from '../../../packages/jobs/document-archive.ts'
export async function readPdf(id:string):Promise<ArchivedPdf|undefined>{
 const db=await openDatabase()
 try{const tx=db.transaction('syncMeta'),req=tx.objectStore('syncMeta').get(id);await committed(tx);return req.result}finally{db.close()}
}
export async function storePdf(state:CommercialState,row:ArchivedPdf):Promise<ArchivedPdf>{
 await verifyArchive(state,row)
 const db=await openDatabase()
 let winner:ArchivedPdf=row
 try{
  const tx=db.transaction(['syncMeta','commercial'],'readwrite',{durability:'strict'}),done=committed(tx)
  const archives=tx.objectStore('syncMeta'),existing=archives.get(row.id)
  const current=tx.objectStore('commercial').get(state.id)
  current.onsuccess=()=>{
   // A committed prior archive wins without allowing an overwrite.
   if(existing.result){winner=existing.result;return}
   if(!commercialEqual(current.result,state)){tx.abort();return}
   archives.add(row)
  }
  try{await done}catch{throw Error('Archive or commercial history changed. Reopen the job.')}
 }finally{db.close()}
 if(winner!==row)await verifyArchive(state,winner)
 return winner
}

export async function listMeasuredRuns(jobId:string):Promise<MeasuredRunsRevision[]>{
 const db=await openDatabase()
 try{
  const tx=db.transaction('syncMeta','readonly'),rows=tx.objectStore('syncMeta').getAll()
  await committed(tx)
  return (rows.result as MeasuredRunsRevision[]).filter(r=>r.id.startsWith('measured-runs:')&&r.jobId===jobId).sort((a,b)=>b.revision-a.revision)
 }finally{db.close()}
}

export async function saveMeasuredRuns(roof:RoofMeasurementRevision,previousRevision:number,inputs:readonly MeasuredRun[]){
 const db=await openDatabase()
 try{
  const tx=db.transaction(['roofMeasurements','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx)
  const store=tx.objectStore('syncMeta'),roofs=tx.objectStore('roofMeasurements').getAll(),meta=store.getAll()
  let row:MeasuredRunsRevision|undefined,reason='Measurement or measured runs changed. Reopen this job before saving.'
  meta.onsuccess=()=>{
   const latest=(roofs.result as RoofMeasurementRevision[]).filter(r=>r.jobId===roof.jobId).sort((a,b)=>b.revision-a.revision)[0]
   const previous=(meta.result as MeasuredRunsRevision[]).filter(r=>r.id.startsWith('measured-runs:')&&r.jobId===roof.jobId).reduce((n,r)=>Math.max(n,r.revision),0)
   if(latest?.id!==roof.id||previous!==previousRevision){tx.abort();return}
   try{row=measuredRunsRevision(latest,previous+1,new Date().toISOString(),inputs);store.add(row)}
   catch(error){reason=error instanceof Error?error.message:reason;tx.abort()}
  }
  try{await done}catch{throw Error(reason)}
  if(!row)throw Error(reason)
  return row
 }finally{db.close()}
}

export async function listRoofFeatures(jobId:string):Promise<RoofFeaturesRevision[]>{
 const db=await openDatabase()
 try{
  const tx=db.transaction('syncMeta','readonly'),rows=tx.objectStore('syncMeta').getAll()
  await committed(tx)
  return (rows.result as RoofFeaturesRevision[]).filter(r=>r.id.startsWith('roof-features:')&&r.jobId===jobId).sort((a,b)=>b.revision-a.revision)
 }finally{db.close()}
}

export async function saveRoofFeatures(roof:RoofMeasurementRevision,previousRevision:number,inputs:readonly RoofFeature[]|{remove:string;reason:string}){
 const db=await openDatabase()
 try{
  const tx=db.transaction(['roofMeasurements','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx)
  const store=tx.objectStore('syncMeta'),roofs=tx.objectStore('roofMeasurements').getAll(),meta=store.getAll()
  let row:RoofFeaturesRevision|undefined,reason='Measurement or roof features changed. Reopen this job before saving.'
  meta.onsuccess=()=>{
   const latest=(roofs.result as RoofMeasurementRevision[]).filter(r=>r.jobId===roof.jobId).sort((a,b)=>b.revision-a.revision)[0]
   const previous=(meta.result as RoofFeaturesRevision[]).filter(r=>r.id.startsWith('roof-features:')&&r.jobId===roof.jobId).reduce<RoofFeaturesRevision|undefined>((latest,r)=>!latest||r.revision>latest.revision?r:latest,undefined)
   if(latest?.id!==roof.id||(previous?.revision??0)!==previousRevision){tx.abort();return}
   try{
    const at=new Date().toISOString()
    if('remove' in inputs){
     if(!previous)throw Error('A previous annotation revision is required.')
     row=removeRoofFeature(latest,previous,at,inputs.remove,inputs.reason)
    }else row=roofFeaturesRevision(latest,previousRevision+1,at,inputs)
    store.add(row)
   }
   catch(error){reason=error instanceof Error?error.message:reason;tx.abort()}
  }
  try{await done}catch{throw Error(reason)}
  if(!row)throw Error(reason)
  return row
 }finally{db.close()}
}

import {planeDecision,verifyPlaneDecision} from '../../../packages/jobs/plane-review-history.ts'
import type {PlaneDecision} from '../../../packages/jobs/plane-review-history.ts'
export const planeDecisionChannel='sheet-set-plane-reviews'
const forPlaneDecisions=(rows:unknown[],jobId:string)=>(rows as PlaneDecision[]).filter(r=>r.id.startsWith('plane-review:')&&r.jobId===jobId)
export async function listPlaneDecisions(jobId:string){
 const db=await openDatabase()
 try{
  const tx=db.transaction('syncMeta','readonly'),req=tx.objectStore('syncMeta').getAll()
  await committed(tx)
  return forPlaneDecisions(req.result,jobId)
 }finally{db.close()}
}
export async function savePlaneDecision(roof:RoofMeasurementRevision,plane:number,expected:number,decision:PlaneDecision['decision'],evidence:string){
 const db=await openDatabase()
 try{
  const tx=db.transaction(['roofMeasurements','syncMeta'],'readwrite',{durability:'strict'}),done=committed(tx)
  const roofs=tx.objectStore('roofMeasurements').getAll(),store=tx.objectStore('syncMeta'),meta=store.getAll()
  let row:PlaneDecision|undefined,reason='Roof or plane review changed. Reopen the current revision before saving.'
  meta.onsuccess=()=>{
   const latest=(roofs.result as RoofMeasurementRevision[]).filter(r=>r.jobId===roof.jobId).sort((a,b)=>b.revision-a.revision)[0]
   const prior=forPlaneDecisions(meta.result,roof.jobId).filter(r=>r.roofId===roof.id&&r.plane===plane).sort((a,b)=>b.sequence-a.sequence)[0]
   if(latest?.id!==roof.id||(prior?.sequence??0)!==expected){tx.abort();return}
   try{row=planeDecision(latest,plane,expected+1,decision,evidence,new Date().toISOString());verifyPlaneDecision(latest,row,prior);store.add(row)}
   catch(error){reason=error instanceof Error?error.message:reason;tx.abort()}
  }
  try{await done}catch{throw Error(reason)}
  if(!row)throw Error(reason)
  announceRoofChange(planeDecisionChannel)
  return row
 }finally{db.close()}
}
