import {validateProfile} from './estimate.ts'
import type {MaterialProfile} from './estimate.ts'
export const sharedBusinessFields=['businessName','abn','address','email','phone','paymentDetails','invoiceTerms'] as const
export type SharedBusiness={id:'business';revision:number;details:Record<typeof sharedBusinessFields[number],string>}
export type SharedRecord={kind:'business';id:'business';value:SharedBusiness}|{kind:'profile';id:string;value:MaterialProfile}
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid shared record.');return v as Record<string,unknown>}
const exact=(o:Record<string,unknown>,keys:readonly string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=1000000
export function parseSharedRecord(raw:unknown):SharedRecord{
 const r=obj(raw),v=obj(r.value)
 if(!exact(r,['kind','id','value'])||r.id!==v.id||!revision(v.revision))throw Error('Invalid shared identity or revision.')
 if(r.kind==='business'&&r.id==='business'){
  const details=obj(v.details)
  if(!exact(v,['id','revision','details'])||!exact(details,sharedBusinessFields)||sharedBusinessFields.some(k=>typeof details[k]!=='string'||(details[k] as string).length>10000))throw Error('Invalid business settings.')
  return {kind:'business',id:'business',value:{id:'business',revision:v.revision,details:details as SharedBusiness['details']}}
 }
 if(r.kind==='profile'&&typeof r.id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(r.id)&&exact(v,['id','revision','name','coverWidthMm','sheetRateCents','cappingRateCents'])){
  return {kind:'profile',id:r.id,value:validateProfile(v as MaterialProfile)}
 }
 throw Error('Unsupported shared record.')
}
export const recordKey=(r:SharedRecord)=>r.kind+':'+r.id
function canonical(v:unknown):string{
 if(v===null||typeof v!=='object')return JSON.stringify(v)
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
 const o=v as Record<string,unknown>
 return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}'
}
export const recordEqual=(a:SharedRecord|null,b:SharedRecord|null)=>canonical(a)===canonical(b)
export function planRecordSync(local:SharedRecord|null,remote:SharedRecord|null,base:SharedRecord|null):'push'|'pull'|'match'|'hold'{
 if(!local&&!remote)return base?'hold':'match'
 if(local&&remote&&recordEqual(local,remote))return 'match'
 if(!base)return local&&remote?'hold':local?'push':'pull'
 // Missing records are never interpreted as deletions.
 if(!local||!remote)return 'hold'
 if(recordEqual(remote,base)&&local.value.revision>base.value.revision)return 'push'
 if(recordEqual(local,base)&&remote.value.revision>base.value.revision)return 'pull'
 return 'hold'
}
export function parseSharedSnapshot(raw:unknown):SharedRecord[]{
 if(!Array.isArray(raw)||raw.length>1001)throw Error('Shared snapshot limit exceeded.')
 const rows=raw.map(parseSharedRecord),keys=new Set(rows.map(recordKey))
 if(keys.size!==rows.length)throw Error('Duplicate shared record.')
 return rows
}
