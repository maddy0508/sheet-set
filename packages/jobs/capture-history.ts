import {measureRoof} from './roof-model.ts'
import {buildRoof3d} from './roof-3d.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {PropertyLocationRevision} from './address-search.ts'
import {manualLocator} from './address-search.ts'
export type CaptureHistory={kind:'roof';jobId:string;rows:RoofMeasurementRevision[]}|{kind:'location';jobId:string;rows:PropertyLocationRevision[]}
export const captureKey=(h:CaptureHistory)=>h.kind+':'+h.jobId
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid capture record.');return v as Record<string,unknown>}
const timestamp=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))
function canonical(v:unknown):string{
 if(v===null||typeof v!=='object')return JSON.stringify(v)
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
 const o=v as Record<string,unknown>
 return '{'+Object.keys(o).filter(k=>o[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}'
}
export const captureEqual=(a:CaptureHistory|null,b:CaptureHistory|null)=>canonical(a)===canonical(b)
export function parseCaptureHistory(input:unknown):CaptureHistory{
 const raw=obj(JSON.parse(JSON.stringify(input))),kind=raw.kind,jobId=raw.jobId
 if(Object.keys(raw).length!==3||(kind!=='roof'&&kind!=='location')||!uuid(jobId)||!Array.isArray(raw.rows)||raw.rows.length<1||raw.rows.length>100||JSON.stringify(raw).length>1000000)throw Error('Invalid capture history.')
 const ids=new Set<string>()
 for(const [i,value] of raw.rows.entries()){
  const r=obj(value)
  if(!uuid(r.id)||ids.has(r.id)||r.jobId!==jobId||r.revision!==i+1)throw Error('Capture history identity or sequence invalid.')
  ids.add(r.id)
  if(kind==='roof'){
   if(r.source!=='manual-field'||r.frame!=='local-mm'||r.status!=='draft'||!timestamp(r.createdAt)||['imageEvidenceId','aiOutline','proposalJson','proposalSource'].some(k=>r[k]!==undefined))throw Error('Only manual roof histories are supported for sync.')
   const row=r as RoofMeasurementRevision
   const planes=row.planes??[{vertices:row.vertices,pitchCentidegrees:row.pitchCentidegrees}]
   const total=measureRoof(planes);buildRoof3d(planes,total)
   if(canonical(row.vertices)!==canonical(planes[0]!.vertices)||row.pitchCentidegrees!==planes[0]!.pitchCentidegrees||canonical(row.measurement)!==canonical(total.measurements[0])||(row.roofTotals!==undefined&&canonical(row.roofTotals)!==canonical(total)))throw Error('Roof measurements do not match geometry.')
  }else{
   if(r.crs!=='EPSG:4326'||!timestamp(r.confirmedAt)||typeof r.address!=='string'||!r.address.trim()||r.address.length>2000||typeof r.jobAddress!=='string'||!r.jobAddress.trim()||r.jobAddress.length>2000||typeof r.longitude!=='number'||typeof r.latitude!=='number')throw Error('Invalid location metadata.')
   manualLocator(r.address,r.longitude,r.latitude)
   if(r.source==='manual-locator'){
    if(r.addressId!==null||r.propertyId!==null||r.qualityCode!==null)throw Error('Invalid manual locator.')
   }else if(r.source==='vicmap-address'){
    if(typeof r.addressId!=='string'||!r.addressId||r.longitude<140.8||r.longitude>150.1||r.latitude< -39.3||r.latitude> -33.9||[r.propertyId,r.qualityCode].some(v=>v!==null&&typeof v!=='string'))throw Error('Invalid Vicmap locator.')
   }else if(r.source==='gnaf-address'){
    if(typeof r.addressId!=='string'||!r.addressId.startsWith('olf:')||r.addressId.length>400||!["exact","review"].includes(String(r.qualityCode))||(r.propertyId!==null&&(typeof r.propertyId!=='string'||r.propertyId.length>200)))throw Error('Invalid national address locator.')
   }else throw Error('Unsupported location source.')
  }
 }
 return raw as CaptureHistory
}
export function planCaptureSync(local:CaptureHistory|null,remote:CaptureHistory|null):'push'|'pull'|'match'|'hold'{
 if(!local&&!remote)return 'match'
 if(!local)return 'pull'
 if(!remote)return 'push'
 if(captureKey(local)!==captureKey(remote))return 'hold'
 const shared=Math.min(local.rows.length,remote.rows.length)
 for(let i=0;i<shared;i++)if(canonical(local.rows[i])!==canonical(remote.rows[i]))return 'hold'
 return local.rows.length===remote.rows.length?'match':local.rows.length>remote.rows.length?'push':'pull'
}
export function parseCaptureSnapshot(raw:unknown):CaptureHistory[]{
 if(!Array.isArray(raw)||raw.length>10000)throw Error('Capture snapshot limit.')
 const rows=raw.map(parseCaptureHistory)
 if(new Set(rows.map(captureKey)).size!==rows.length)throw Error('Duplicate capture history.')
 return rows
}
