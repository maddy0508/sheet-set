import {applyCommercial,emptyCommercial} from './commercial.ts'
import type {CommercialState,CommercialContext,CommercialCommand} from './commercial.ts'
import type {EstimateRevision} from './estimate.ts'

const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const timestamp=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))
function canonical(v:unknown):string{
 if(v===null||typeof v!=='object')return JSON.stringify(v)
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
 const o=v as Record<string,unknown>
 return '{'+Object.keys(o).filter(k=>o[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}'
}
export const commercialEqual=(a:CommercialState|null,b:CommercialState|null)=>canonical(a)===canonical(b)
export function parseCommercialEnvelope(raw:unknown):CommercialState{
 const s=JSON.parse(JSON.stringify(raw)) as CommercialState
 if(!s||!uuid(s.id)||!Number.isSafeInteger(s.revision)||s.revision<1||!Array.isArray(s.quotes)||!s.quotes.length||s.quotes.length>100||!Array.isArray(s.payments)||s.payments.length>1000||new TextEncoder().encode(JSON.stringify(s)).length>900000)throw Error('Invalid commercial history envelope.')
 if(s.review!==undefined&&(!Array.isArray(s.review)||!s.review.length||s.review.length>1000))throw Error('Invalid review history.')
 if(s.revision!==(s.review?.length??0)+s.quotes.length+s.payments.length+Number(!!s.acceptance)+Number(!!s.invoice)+Number(!!s.issued))throw Error('Invalid commercial revision.')
 return s
}
// Reconstruct through the same domain state machine, preserving historical customer,
// business and estimate snapshots. Only exact validated estimate revisions may be used.
export function parseCommercialHistory(raw:unknown,estimates:readonly EstimateRevision[]):CommercialState{
 const s=parseCommercialEnvelope(raw),ids=new Set<string>()
 let state=emptyCommercial(s.id)
 let ctx:CommercialContext={customerName:'',address:'',business:{businessName:'',abn:'',address:'',email:'',phone:'',paymentDetails:'',invoiceTerms:''},sourceCurrent:true}
 const step=(command:CommercialCommand,id:string,at:string,unique=false)=>{
  if(!uuid(id)||!timestamp(at)||(unique&&ids.has(id)))throw Error('Invalid commercial event identity.')
  if(unique)ids.add(id)
  state=applyCommercial(state,command,{id,at,context:ctx})
 }
 for(const q of s.quotes){
  const estimate=estimates.find(e=>e.id===q?.estimate?.id&&e.jobId===s.id)
  if(!estimate||canonical(estimate)!==canonical(q.estimate))throw Error('Missing exact source estimate.')
  if(!q.business||Object.keys(q.business).sort().join(',')!=='abn,address,businessName,email,invoiceTerms,paymentDetails,phone'||Object.values(q.business).some(v=>typeof v!=='string'||v.length>4000))throw Error('Invalid business snapshot.')
  ctx={estimate,customerName:q.customerName,address:q.address,business:q.business,sourceCurrent:true}
  step({type:'quote',number:q.number,issueDate:q.issueDate,estimateId:estimate.id,scope:q.scope,reviewed:true},q.id,q.createdAt,true)
 }
 const latest=s.quotes.at(-1)!
 if(s.acceptance)step({type:'accept',quoteId:s.acceptance.quoteId,reference:s.acceptance.reference},latest.id,s.acceptance.recordedAt)
 if(s.invoice)step({type:'invoice'},s.invoice.id,s.invoice.createdAt,true)
 if(s.issued)step({type:'record-issued',number:s.issued.number,dueDate:s.issued.dueDate},latest.id,s.issued.recordedAt)
 let cursor=0
 const review=s.review??[]
 for(let i=0;i<=s.payments.length;i++){
  while(cursor<review.length&&review[cursor]!.paymentCount===i){
   const entry=review[cursor++]!
   if(!['cost','close','reopen'].includes(entry.type))throw Error('Invalid review action.')
   step(entry,entry.id,entry.at,true)
  }
  const p=s.payments[i]
  if(p)step(p.reversalOf?{type:'reverse',paymentId:p.reversalOf,reason:p.reason!}:{type:'payment',amountCents:p.amountCents,reference:p.reference,receivedDate:p.receivedDate},p.id,p.recordedAt,true)
 }
 if(!commercialEqual(state,s))throw Error('Commercial record is inconsistent with its history.')
 return s
}
function prefix(a:CommercialState,b:CommercialState){
 if(a.id!==b.id||a.revision>b.revision||a.quotes.length>b.quotes.length||a.payments.length>b.payments.length)return false
 if(a.review?.some((event,i)=>canonical(event)!==canonical(b.review?.[i])))return false
 if(b.review?.slice(a.review?.length??0).some(event=>event.paymentCount<a.payments.length))return false
 if(a.quotes.some((q,i)=>canonical(q)!==canonical(b.quotes[i]))||a.payments.some((p,i)=>canonical(p)!==canonical(b.payments[i])))return false
 return (['acceptance','invoice','issued'] as const).every(k=>a[k]===undefined||canonical(a[k])===canonical(b[k]))
}
export function planCommercialSync(local:CommercialState|null,remote:CommercialState|null):'push'|'pull'|'match'|'hold'{
 if(!local)return remote?'pull':'match'
 if(!remote)return 'push'
 if(commercialEqual(local,remote))return 'match'
 if(prefix(local,remote))return 'pull'
 if(prefix(remote,local))return 'push'
 return 'hold'
}
export function parseCommercialSnapshot(raw:unknown):CommercialState[]{
 if(!Array.isArray(raw)||raw.length>5000)throw Error('Invalid commercial snapshot.')
 const rows=raw.map(parseCommercialEnvelope)
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate commercial job.')
 return rows
}
