import {verifyPlaneDecision,type PlaneDecision} from './plane-review-history.ts'
import {imageUseStatus} from './image-trace.ts'
import {verifyRoofFeaturesRevision} from './roof-features.ts'
import type {RoofFeaturesRevision} from './roof-features.ts'
import {verifyMeasuredRunsRevision} from './measured-runs.ts'
import type {MeasuredRunsRevision} from './measured-runs.ts'
import {verifyFieldCheck} from './geometry-review.ts'
import type {FieldCheck} from './geometry-review.ts'
import {verifyArchive} from './document-archive.ts'
import type {ArchivedPdf} from './document-archive.ts'
import type {CommercialState} from './commercial.ts'
import {releaseMeasurement} from './measurement-release.ts'
import type {Release} from './measurement-release.ts'
import {canonical} from './capture-history.ts'
import {parseJobSnapshot,parseJobPage} from './incoming-jobs.ts'
import {parseCaptureHistory,validateCaptureSources} from './capture-history.ts'
import {parseDerivedHistory} from './derived-history.ts'
import {parseCommercialHistory} from './commercial-history.ts'
import {parseSharedRecord,parseSharedSnapshot} from './shared-records.ts'
import {describeEvidence,encodeEvidenceChunk,chunkCount,assembleEvidence} from './image-evidence-sync.ts'
import type {ImageEvidence} from './image-trace.ts'
import {encodeInvoiceTemplate,parseInvoiceTemplate} from './invoice-template-sync.ts'
import type {InvoiceTemplate} from './commercial-document.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {EstimateRevision} from './estimate.ts'
import {sameWorkspace} from './sync.ts'
import type {Workspace} from './sync.ts'
export const backupStores=['customers','properties','jobs','outbox','drafts','settings','syncMeta','roofMeasurements','propertyLocations','imageEvidence','takeoffs','materialProfiles','estimates','commercial','syncConflicts'] as const
export type BackupStore=typeof backupStores[number]
type Row={id:string;[key:string]:unknown}
export type BackupData=Record<BackupStore,Row[]>
export const emptyBackup=()=>Object.fromEntries(backupStores.map(key=>[key,[]])) as unknown as BackupData
export const maxBackupBytes=128*1024*1024
const iterations=600000, format='sheet-set-encrypted-backup-v1'
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const obj=(v:unknown)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid backup record.');return v as Record<string,unknown>}
const integer=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))
const base64=(bytes:Uint8Array)=>{let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(binary)}
function unbase64(value:unknown):Uint8Array<ArrayBuffer>{
 if(typeof value!=='string'||value.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))throw Error('Invalid backup encoding.')
 const binary=atob(value),bytes=new Uint8Array(binary.length);for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);return bytes
}
export function backupWorkspace(data:BackupData):Workspace|null{
 const raw=data.syncMeta.find(r=>r.id==='workspace')
 if(!raw)return null
 const w=obj(raw.workspace)
 if(typeof w.origin!=='string'||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(w.origin)||!uuid(w.ownerId))throw Error('Invalid backup workspace.')
 return {origin:w.origin,ownerId:w.ownerId}
}
function checkBinding(data:BackupData,binding:Workspace|null){
 const source=backupWorkspace(data)
 if(source?!binding||!sameWorkspace(binding,source):!!binding)throw Error('Backup belongs to a different workspace. Sign in and link a clean device to the same operator before restoring.')
}
export async function verifyBackup(json:string,password:string,binding:Workspace|null){
 const data=await openBackup(json,password)
 checkBinding(data,binding)
 return {jobs:data.jobs.length,images:data.imageEvidence.length,commercialHistories:data.commercial.length}
}
export function assertRestoreTarget(data:BackupData,target:BackupData){
 checkBinding(data,backupWorkspace(target))
 if(backupStores.some(k=>target[k].some(r=>!(k==='syncMeta'&&r.id==='workspace'))))throw Error('Restore requires an empty workspace. Existing records were not altered.')
}
function normalizedJob(job:Row){return {...job,revision:job.revision??0,activity:job.activity??[]}}
export async function validateBackupData(input:unknown):Promise<BackupData>{
 const raw=obj(input)
 if(Object.keys(raw).length!==backupStores.length||backupStores.some(k=>!Array.isArray(raw[k])))throw Error('Incomplete or unsupported backup stores.')
 const data=raw as unknown as BackupData
 for(const key of backupStores){
  const rows=data[key]
  if(rows.length>50000||rows.some(r=>!r||typeof r.id!=='string'||!r.id)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid or duplicate backup records: '+key)
 }
 const jobs=new Set(data.jobs.map(j=>j.id)),customers=new Map(data.customers.map(r=>[r.id,r])),properties=new Map(data.properties.map(r=>[r.id,r]))
 parseJobSnapshot(data.jobs.map(job=>({job:normalizedJob(job),customer:customers.get(String(job.customerId)),property:properties.get(String(job.propertyId))})))
 if(customers.size!==jobs.size||properties.size!==jobs.size)throw Error('Orphan job links.')
 const workspace=backupWorkspace(data)
 // Preserve unacknowledged commands, receipts and conflict evidence. Validate command identity and linkage.
 for(const e of data.outbox){
  const m=obj(e.mutation),j=obj(m.job)
  if(!uuid(e.id)||m.id!==e.id||m.version!==1||!jobs.has(String(j.id))||!['pending','applied','conflict','failed','superseded'].includes(String(e.state)))throw Error('Invalid backup outbox entry.')
  const current=data.jobs.find(row=>row.id===j.id)!
  if(current.customerId!==j.customerId||current.propertyId!==j.propertyId||Date.parse(String(j.createdAt))!==Date.parse(String(current.createdAt)))throw Error('Outbox job identity mismatch.')
  parseJobSnapshot([{job:normalizedJob(j as Row),customer:m.customer,property:m.property}])
  if(m.type==='job.create'){if((j.revision??0)!==0)throw Error('Invalid create mutation.')}
  else if(m.type!=='job.update'||!integer(m.expectedRevision)||j.revision!==Number(m.expectedRevision)+1)throw Error('Invalid update mutation.')
  if(e.attempts!==undefined&&!integer(e.attempts)||e.nextAttemptAt!==undefined&&!integer(e.nextAttemptAt))throw Error('Invalid outbox retry.')
  if(['applied','conflict','failed'].includes(String(e.state))){const outcome=obj(e.outcome);if(outcome.kind!==e.state)throw Error('Invalid outbox receipt.')}
 }
 const verified=new Map<string,Awaited<ReturnType<typeof describeEvidence>>>()
 for(const row of data.imageEvidence){
  if(!jobs.has(String(row.jobId)))throw Error('Orphan image evidence.')
  const evidence=await describeEvidence(row as unknown as ImageEvidence);verified.set(row.id,evidence)
 }
 for(const key of ['roofMeasurements','propertyLocations','takeoffs','estimates'] as const)for(const row of data[key])if(!jobs.has(String(row.jobId)))throw Error('Orphan '+key)
 const commercialRows=data.commercial as unknown as CommercialState[]
 for(const row of data.commercial)if(!jobs.has(row.id))throw Error('Orphan commercial history.')
 const forJob=(store:BackupStore,jobId:string)=>data[store].filter(r=>r.jobId===jobId).sort((a,b)=>Number(a.revision)-Number(b.revision))
 for(const jobId of jobs){
  const roofs=forJob('roofMeasurements',jobId),locations=forJob('propertyLocations',jobId)
  if(roofs.length)validateCaptureSources(parseCaptureHistory({kind:'roof',jobId,rows:roofs}),verified)
  if(locations.length)parseCaptureHistory({kind:'location',jobId,rows:locations})
  const takeoffs=forJob('takeoffs',jobId),estimates=forJob('estimates',jobId)
  if(takeoffs.length||estimates.length)parseDerivedHistory({jobId,takeoffs,estimates},roofs as unknown as RoofMeasurementRevision[])
  const commercial=data.commercial.find(r=>r.id===jobId)
  if(commercial)parseCommercialHistory(commercial,estimates as unknown as EstimateRevision[])
 }
 for(const refs of [commercialRows.flatMap(s=>s.quotes.flatMap(q=>q.number?[q.number]:[])),commercialRows.flatMap(s=>s.issued?[s.issued.number]:[])]){
  if(new Set(refs.map(v=>v.toLowerCase())).size!==refs.length)throw Error('Duplicate document number.')
 }
 for(const row of data.materialProfiles)parseSharedRecord({kind:'profile',id:row.id,value:row})
 for(const row of data.settings){
  if(row.id==='business')parseSharedRecord({kind:'business',id:'business',value:row})
  else if(row.id==='invoice-template')await encodeInvoiceTemplate(row as unknown as InvoiceTemplate)
  else throw Error('Unsupported settings record.')
 }
 for(const row of data.drafts){const d=obj(row.input);if(row.id!=='new-job'||['customerName','address','notes'].some(k=>typeof d[k]!=='string'))throw Error('Invalid job draft.')}
 for(const row of data.syncMeta){
  if(row.id==='workspace')continue
  if(row.id.startsWith('pdf:')){
   const state=commercialRows.find(s=>s.id===row.jobId)
   if(!state)throw Error('Orphan PDF archive.')
   await verifyArchive(state,row as unknown as ArchivedPdf)
   continue
  }
  if(row.id.startsWith('takeoff-release:')){
   const takeoff=data.takeoffs.find(t=>'takeoff-release:'+t.id===row.id)
   const release=data.syncMeta.find(r=>r.id===row.releaseId&&r.id.startsWith('release:')) as unknown as Release
   if(!takeoff||!release||takeoff.measurementId!==release.roof.id||takeoff.jobId!==release.jobId)throw Error('Invalid takeoff release link.')
   continue
  }
  if(row.id.startsWith('plane-review:')){
   const decision=row as unknown as PlaneDecision
   const roof=data.roofMeasurements.find(r=>r.id===decision.roofId) as unknown as RoofMeasurementRevision|undefined
   if(!roof)throw Error('Orphan roof plane decision.')
   const prior=data.syncMeta.find(r=>r.id==='plane-review:'+decision.roofId+':'+decision.plane+':'+(decision.sequence-1)) as unknown as PlaneDecision|undefined
   verifyPlaneDecision(roof,decision,prior)
   continue
  }
  if(row.id.startsWith('roof-features:')){
   const features=row as unknown as RoofFeaturesRevision
   const roof=data.roofMeasurements.find(r=>r.id===features.roofId) as unknown as RoofMeasurementRevision|undefined
   if(!roof||(features.revision>1&&!data.syncMeta.some(r=>r.id==='roof-features:'+features.jobId+':'+(features.revision-1))))throw Error('Orphan roof feature revision.')
   verifyRoofFeaturesRevision(roof,features,features.removal?data.syncMeta.find(r=>r.id==='roof-features:'+features.jobId+':'+(features.revision-1)) as unknown as RoofFeaturesRevision|undefined:undefined)
   continue
  }
  if(row.id.startsWith('measured-runs:')){
   const runs=row as unknown as MeasuredRunsRevision
   const roof=data.roofMeasurements.find(r=>r.id===runs.roofId) as unknown as RoofMeasurementRevision|undefined
   if(!roof||(runs.revision>1&&!data.syncMeta.some(r=>r.id==='measured-runs:'+runs.jobId+':'+(runs.revision-1))))throw Error('Orphan measured runs revision.')
   verifyMeasuredRunsRevision(roof,runs)
   continue
  }
  if(row.id.startsWith('field-check:')){
   const check=row as unknown as FieldCheck
   const roof=data.roofMeasurements.find(r=>r.id===check.roofId) as unknown as RoofMeasurementRevision|undefined
   if(!roof)throw Error('Orphan field check.')
   verifyFieldCheck(roof,check)
   continue
  }
  if(row.id.startsWith('release:')){
   const r=row as unknown as Release,roof=data.roofMeasurements.find(v=>v.id===r.roof.id) as unknown as RoofMeasurementRevision
   if(!roof||!date(r.at)||!Number.isSafeInteger(r.revision)||r.revision<1||(r.revision>1&&!data.syncMeta.some(p=>p.id==='release:'+r.jobId+':'+(r.revision-1)))||canonical(r)!==canonical(releaseMeasurement(roof,r.review,r.revision,r.at)))throw Error('Invalid measurement release.')
   continue
  }
  if(row.id==='job-baselines'){
   if(!workspace||Object.entries(obj(row.baselines)).some(([id,rev])=>!jobs.has(id)||!integer(rev)))throw Error('Invalid job baseline.')
  }else if(row.id==='shared-baselines'){if(!workspace)throw Error('Unbound sync metadata.');parseSharedSnapshot(row.rows)}
  else if(row.id==='job-pull'){
   if(!workspace)throw Error('Unbound pull checkpoint.')
   const c=obj(row.checkpoint);if(typeof c.cursor!=='string'||!Array.isArray(c.held))throw Error('Invalid pull checkpoint.')
   parseJobPage([],c.cursor)
   const seen=new Set<string>()
   for(const h of c.held){const p=parseJobPage([h],'0'),change=p.rows[0]!;if(BigInt(change.cursor)>BigInt(c.cursor)||seen.has(change.record.job.id))throw Error('Invalid held revision.');seen.add(change.record.job.id)}
  }else if(row.id==='backup-audit'){if(!Array.isArray(row.events)||row.events.some(v=>!date(obj(v).at)||!['export','restore'].includes(String(obj(v).kind))))throw Error('Invalid recovery audit.')}
  else throw Error('Unsupported sync metadata.')
 }
 for(const row of data.syncConflicts)if(!workspace||typeof row.kind!=='string'||typeof row.key!=='string'||!date(row.at)||!Object.hasOwn(row,'local')||!Object.hasOwn(row,'remote'))throw Error('Invalid conflict archive.')
 return data
}
async function key(password:string,salt:Uint8Array<ArrayBuffer>){
 if(typeof password!=='string'||password.length<12||password.length>1024)throw Error('Use a backup passphrase of at least 12 characters.')
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function sealBackup(data:BackupData,password:string):Promise<string>{
 if(data.imageEvidence.some(row=>!imageUseStatus(row as unknown as ImageEvidence).local))throw Error('Backup not created: local imagery permission has expired for one or more captures. Existing records were not changed.')
 await validateBackupData(data)
 const packed={...data,imageEvidence:await Promise.all(data.imageEvidence.map(async row=>{
  const evidence=row as unknown as ImageEvidence,metadata=await describeEvidence(evidence),chunks:string[]=[]
  for(let i=0;i<chunkCount(metadata.sizeBytes);i++)chunks.push(await encodeEvidenceChunk(evidence.blob,i))
  return {metadata,chunks}
 })),settings:await Promise.all(data.settings.map(async row=>row.id==='invoice-template'?{id:row.id,sha256:row.sha256,importedAt:row.importedAt,base64:await encodeInvoiceTemplate(row as unknown as InvoiceTemplate)}:row))}
 const counts=Object.fromEntries(backupStores.map(k=>[k,data[k].length]))
 const plain=new TextEncoder().encode(JSON.stringify({version:1,counts,data:packed}))
 if(plain.byteLength>maxBackupBytes*0.7)throw Error('Backup exceeds device export limit.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(format)},await key(password,salt),plain)
 return JSON.stringify({format,salt:base64(salt),iv:base64(iv),ciphertext:base64(new Uint8Array(encrypted))})
}
export async function openBackup(json:string,password:string):Promise<BackupData>{
 if(new TextEncoder().encode(json).byteLength>maxBackupBytes)throw Error('Backup exceeds recovery limit.')
 let envelope:Record<string,unknown>
 try{envelope=obj(JSON.parse(json))}catch{throw Error('Backup file is malformed or incomplete.')}
 if(envelope.format!==format||Object.keys(envelope).length!==4)throw Error('Unsupported backup format.')
 const salt=unbase64(envelope.salt),iv=unbase64(envelope.iv),ciphertext=unbase64(envelope.ciphertext)
 if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw Error('Invalid backup envelope.')
 let plain:ArrayBuffer
 try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(format)},await key(password,salt),ciphertext)}catch{throw Error('Backup authentication failed. Check the passphrase and file integrity.')}
 const body=obj(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain))),data=obj(body.data),counts=obj(body.counts)
 if(body.version!==1||Object.keys(data).length!==backupStores.length||Object.keys(counts).length!==backupStores.length||backupStores.some(k=>!Array.isArray(data[k])||counts[k]!==data[k].length))throw Error('Incomplete backup manifest.')
 data.imageEvidence=await Promise.all((data.imageEvidence as unknown[]).map(raw=>{const r=obj(raw);if(!Array.isArray(r.chunks))throw Error('Missing evidence bytes.');return assembleEvidence(r.metadata as never,r.chunks)}))
 data.settings=await Promise.all((data.settings as unknown[]).map(async raw=>{const r=obj(raw);return r.id==='invoice-template'?parseInvoiceTemplate({sha256:r.sha256,base64:r.base64,importedAt:r.importedAt}):r}))
 return validateBackupData(data)
}
