import {useState} from 'react'
import {CloseoutPack} from './closeout-pack'
import {closeBlockers,closeoutChecklist,profitReview,savedCloseoutChecklist} from '../../../packages/jobs/commercial.ts'
import type {CommercialState,CommercialCommand} from '../../../packages/jobs/commercial.ts'
import {parseRate} from '../../../packages/jobs/estimate.ts'
import {archiveId,verifyArchive} from '../../../packages/jobs/document-archive.ts'
import {listRoofMeasurements,listTakeoffs,readPdf,takeoffRelease} from './job-store'

const money=(n:number|null)=>n==null?'Incomplete':new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(n/100)
export function ProfitReview({state,run}:{state:CommercialState;run:(command:CommercialCommand,message:string)=>Promise<boolean>}){
 const summary=profitReview(state),checklist=closeoutChecklist(state)
 const [description,describe]=useState(''),[cost,setCost]=useState(''),[replaces,replace]=useState<string>()
 const [check,setCheck]=useState(''),[reason,setReason]=useState(''),[error,setError]=useState('')
 const [checking,setChecking]=useState(false)
 const [evidence,setEvidence]=useState<{release?:string;quote?:string;invoice?:string}>()
 const issues=evidence?closeBlockers(state,!!evidence.release,!!evidence.quote,!!evidence.invoice):[]
 if(evidence&&!check.trim())issues.push('Record the completed site checks.')
 async function saveCost(){
  try{
   const n=parseRate(cost)
   if(n===null)throw Error('Enter an amount before saving a cost.')
   setError('')
   if(await run({type:'cost',description,amountCents:n,replaces},'Cost saved')){describe('');setCost('');replace(undefined)}
  }catch(e){setError(e instanceof Error?e.message:'Invalid cost.')}
 }
 async function close(reviewOnly=false){
  if(!state.invoice||checking)return
  setChecking(true);setError('')
  try{
   const q=state.invoice!.quote
   const [roofs,takeoffs,quote,invoice]=await Promise.all([listRoofMeasurements(state.id),listTakeoffs(state.id),readPdf(archiveId('quote',q.id)),readPdf(archiveId('invoice',q.id))])
   const takeoff=takeoffs.find(t=>t.id===q.estimate.takeoffId&&t.measurementId===roofs[0]?.id)
   const release=takeoff&&await takeoffRelease(takeoff)
   const confirmedHash=async(row:typeof quote)=>{
    if(!row)return
    try{await verifyArchive(state,row);return row.sha256}catch{return undefined}
   }
   const [quoteHash,invoiceHash]=await Promise.all([confirmedHash(quote),confirmedHash(invoice)])
   setEvidence({release,quote:quoteHash,invoice:invoiceHash})
   const problems=closeBlockers(state,!!release,!!quoteHash,!!invoiceHash)
   if(!check.trim())problems.push('Record the completed site checks.')
   if(!reviewOnly&&!problems.length&&window.confirm('Close this paid job and preserve its review history?')){
    if(await run({type:'close',releaseId:release!,quoteHash:quoteHash!,invoiceHash:invoiceHash!,check},'Job closed'))setCheck('')
   }
  }catch(e){setError(e instanceof Error?e.message:'Closeout check failed.')}finally{setChecking(false)}
 }
 return <details><summary id="profit-record">Job costing and closeout</summary>
 <p>Revenue uses the recorded invoice subtotal before GST. Enter supplier and labour costs excluding GST. Margin is gross profit divided by revenue.</p>
 <dl>{[['Revenue',money(summary.revenue)],['Costs',money(summary.costs)],['Gross profit',money(summary.profit)],['Margin',summary.margin===null?'Incomplete':summary.margin.toFixed(2)+'%']].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 {summary.items.map(item=><p key={item.id}>{item.description} · {money(item.amountCents)}
 {!summary.closed&&<button type="button" onClick={()=>{replace(item.id);describe(item.description);setCost((item.amountCents/100).toFixed(2))}}>Revise cost {item.description}</button>}</p>)}
 {!state.issued?<p>Record an external invoice to review revenue and costs.</p>:summary.closed?<><p>Closed · reopen before changing the ledger.</p>
 <label>Reopen reason<input value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <button type="button" disabled={!reason.trim()} onClick={()=>void run({type:'reopen',reason},'Job reopened')}>Reopen job</button></>:<>
 <label>Cost description and source<input maxLength={240} value={description} onChange={e=>describe(e.target.value)}/></label>
 <label>Cost excluding GST ($)<input inputMode="decimal" value={cost} onChange={e=>setCost(e.target.value)}/></label>
 <button type="button" disabled={!cost.trim()||!description.trim()} onClick={()=>void saveCost()}>{replaces?'Save revised cost':'Add cost'}</button>
 <section aria-label="Closeout checklist">
 <h3>Closeout checklist</h3>
 <ul>
  <li>Invoice balance: {checklist.balanceCents===0?'paid':money(checklist.balanceCents)+' outstanding'}</li>
  <li>Itemised costs: {checklist.costsCents===null?'incomplete':money(checklist.costsCents)+' recorded'}</li>
  <li>Current measurement sign-off: {evidence?(evidence.release?'verified':'needs matching sign-off'):'not checked'}</li>
  <li>Accepted quote PDF: {evidence?(evidence.quote?'verified':'missing or invalid on this device'):'not checked'}</li>
  <li>Invoice record PDF: {evidence?(evidence.invoice?'verified':'missing or invalid on this device'):'not checked'}</li>
  <li>Site checks: {check.trim()?'entered, not saved yet':'required'}</li>
 </ul>
 <p>Check local evidence again after changing the roof or the PDF archives.</p>
 <button type="button" disabled={checking} onClick={()=>void close(true)}>Refresh closeout checklist</button>
 </section>
 <label>Completed site checks<input maxLength={240} value={check} onChange={e=>setCheck(e.target.value)}/></label>
 <button type="button" disabled={checking} onClick={()=>void close()}>Check and close job</button>
 {issues.length>0&&<ul role="alert">{issues.map(i=><li key={i}>{i}</li>)}</ul>}</>}
 {error&&<p role="alert">{error}</p>}
 <CloseoutPack state={state}/>
 <ol>{state.review?.map(e=>{
  const saved=e.type==='close'?savedCloseoutChecklist(state,e.id):undefined
  return <li key={e.id} style={{overflowWrap:'anywhere'}}>{e.at} · {e.type==='cost'?(e.replaces?'Revised ':'Added ')+e.description+' · '+money(e.amountCents):e.type==='close'?'Closed · '+e.check:'Reopened · '+e.reason}
   {saved&&<details><summary>Saved closeout checklist</summary>
    <ul>
     <li>Balance at close: {money(saved.balanceCents)}</li>
     <li>Costs at close: {money(saved.costsCents)}</li>
     <li>Measurement release: {saved.releaseId}</li>
     <li>Accepted quote PDF SHA-256: {saved.quoteHash}</li>
     <li>Invoice record PDF SHA-256: {saved.invoiceHash}</li>
     <li>Completed site checks: {saved.siteChecks}</li>
    </ul>
   </details>}</li>
 })}</ol>
 </details>
}
