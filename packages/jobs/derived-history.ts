import {deriveRoofTakeoff} from './roof-takeoff.ts'
import type {TakeoffRevision} from './roof-takeoff.ts'
import {buildEstimate} from './estimate.ts'
import type {EstimateRevision} from './estimate.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {parseSharedRecord} from './shared-records.ts'
export type DerivedHistory={jobId:string;takeoffs:TakeoffRevision[];estimates:EstimateRevision[]}
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
function canonical(v:unknown):string{
 if(v===null||typeof v!=='object')return JSON.stringify(v)
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
 const o=v as Record<string,unknown>
 return '{'+Object.keys(o).filter(k=>o[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}'
}
export const derivedEqual=(a:DerivedHistory|null,b:DerivedHistory|null)=>canonical(a)===canonical(b)
export function parseDerivedEnvelope(raw:unknown):DerivedHistory{
 const h=JSON.parse(JSON.stringify(raw)) as DerivedHistory
 if(!h||typeof h!=='object'||Object.keys(h).length!==3||!uuid(h.jobId)||!Array.isArray(h.takeoffs)||!Array.isArray(h.estimates)||h.takeoffs.length<1||h.takeoffs.length>100||h.estimates.length>100||JSON.stringify(h).length>1000000)throw Error('Invalid derived history envelope.')
 const ids=new Set<string>()
 for(const rows of [h.takeoffs,h.estimates])for(const [i,r] of rows.entries()){
  if(!r||typeof r!=='object'||!uuid(r.id)||ids.has(r.id)||r.jobId!==h.jobId||r.revision!==i+1||r.status!=='draft'||typeof r.createdAt!=='string'||!Number.isFinite(Date.parse(r.createdAt)))throw Error('Invalid derived revision.')
  ids.add(r.id)
 }
 return h
}
export function parseDerivedHistory(raw:unknown,roofs:readonly RoofMeasurementRevision[]):DerivedHistory{
 const h=parseDerivedEnvelope(raw)
 for(const t of h.takeoffs){
  const roof=roofs.find(r=>r.id===t.measurementId&&r.jobId===h.jobId&&r.revision===t.measurementRevision)
  if(!roof||!['manual-field','calibrated-image','imported-model'].includes(roof.source)||t.algorithm!=='convex-strip-v1'||!t.settings||Object.keys(t.settings).length!==3)throw Error('Missing supported source roof revision.')
  const result=deriveRoofTakeoff(roof.planes??[{vertices:roof.vertices,pitchCentidegrees:roof.pitchCentidegrees}],t.settings)
  if(!result||canonical(result)!==canonical(t.result))throw Error('Takeoff differs from source geometry.')
 }
 for(const e of h.estimates){
  const t=h.takeoffs.find(t=>t.id===e.takeoffId)
  if(!t||t.measurementId!==e.measurementId||!Array.isArray(e.manualCharges))throw Error('Missing estimate source takeoff.')
  const profile=parseSharedRecord({kind:'profile',id:e.profile?.id,value:e.profile})
  if(profile.kind!=='profile')throw Error('Invalid estimate profile.')
  const result=buildEstimate(t,profile.value,e.manualCharges,e.tax)
  const {id,jobId,revision,createdAt,status,manualCharges,...snapshot}=e
  if(canonical(result)!==canonical(snapshot))throw Error('Estimate differs from exact saved rates and quantities.')
 }
 return h
}
export function planDerivedSync(local:DerivedHistory|null,remote:DerivedHistory|null):'push'|'pull'|'match'|'hold'{
 if(!local)return remote?'pull':'match'
 if(!remote)return 'push'
 if(local.jobId!==remote.jobId)return 'hold'
 let greater=false,less=false
 for(const key of ['takeoffs','estimates'] as const){
  const a=local[key],b=remote[key]
  for(let i=0;i<Math.min(a.length,b.length);i++)if(canonical(a[i])!==canonical(b[i]))return 'hold'
  greater ||= a.length>b.length;less ||= a.length<b.length
 }
 return greater&&less?'hold':greater?'push':less?'pull':'match'
}
export function parseDerivedSnapshot(raw:unknown):DerivedHistory[]{
 if(!Array.isArray(raw)||raw.length>5000)throw Error('Invalid derived snapshot.')
 const rows=raw.map(parseDerivedEnvelope)
 if(new Set(rows.map(r=>r.jobId)).size!==rows.length)throw Error('Duplicate derived history.')
 return rows
}
