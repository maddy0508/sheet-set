import {useState} from 'react'
import {closeBlockers,profitReview} from '../../../packages/jobs/commercial.ts'
import type {CommercialState,CommercialCommand} from '../../../packages/jobs/commercial.ts'
import {parseRate} from '../../../packages/jobs/estimate.ts'
import {archiveId,verifyArchive} from '../../../packages/jobs/document-archive.ts'
import {listRoofMeasurements,listTakeoffs,readPdf,takeoffRelease} from './job-store'

const money=(n:number|null)=>n==null?'Incomplete':new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(n/100)
export function ProfitReview({state,run}:{state:CommercialState;run:(command:CommercialCommand,message:string)=>Promise<boolean>}){
 const summary=profitReview(state)
 const [description,describe]=useState(''),[cost,setCost]=useState(''),[replaces,replace]=useState<string>()
 const [check,setCheck]=useState(''),[reason,setReason]=useState(''),[error,setError]=useState('')
 const [issues,setIssues]=useState<string[]>([]),[checking,setChecking]=useState(false)
 async function saveCost(){
  try{
   const n=parseRate(cost)
   if(n===null)throw Error('Enter an amount before saving a cost.')
   setError('')
   if(await run({type:'cost',description,amountCents:n,replaces},'Cost saved')){describe('');setCost('');replace(undefined)}
  }catch(e){setError(e instanceof Error?e.message:'Invalid cost.')}
 }
 async function close(){
  setChecking(true);setError('')
  try{
   const q=state.invoice!.quote
   const [roofs,takeoffs,quote,invoice]=await Promise.all([listRoofMeasurements(state.id),listTakeoffs(state.id),readPdf(archiveId('quote',q.id)),readPdf(archiveId('invoice',q.id))])
   const takeoff=takeoffs.find(t=>t.id===q.estimate.takeoffId&&t.measurementId===roofs[0]?.id)
   const release=takeoff&&await takeoffRelease(takeoff)
   if(quote)await verifyArchive(state,quote)
   if(invoice)await verifyArchive(state,invoice)
   const problems=closeBlockers(state,!!release,!!quote,!!invoice)
   if(!check.trim())problems.push('Record the completed site checks.')
   setIssues(problems)
   if(!problems.length&&window.confirm('Close this paid job and preserve its review history?')){
    await run({type:'close',releaseId:release!,quoteHash:quote!.sha256,invoiceHash:invoice!.sha256,check},'Job closed')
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
 <label>Completed site checks<input maxLength={240} value={check} onChange={e=>setCheck(e.target.value)}/></label>
 <button type="button" disabled={checking} onClick={()=>void close()}>Check and close job</button>
 {issues.length>0&&<ul role="alert">{issues.map(i=><li key={i}>{i}</li>)}</ul>}</>}
 {error&&<p role="alert">{error}</p>}
 <ol>{state.review?.map(e=><li key={e.id} style={{overflowWrap:'anywhere'}}>{e.at} · {e.type==='cost'?(e.replaces?'Revised ':'Added ')+e.description+' · '+money(e.amountCents):e.type==='close'?'Closed · '+e.check:'Reopened · '+e.reason}</li>)}</ol>
 </details>
}
