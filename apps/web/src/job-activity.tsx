import {useRef,useState} from 'react'
import {listPropertyLocations,listImageEvidence,listRoofMeasurements,listTakeoffs,listEstimates,readCommercial} from './job-store'
import type {JobRecord} from '../../../packages/jobs/jobs.ts'

type Event={id:string;at:string;action:string;source:unknown;target?:string}
const money=new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'})
async function timeline(record:JobRecord){
 const {job}=record
 const [locations,images,roofs,takeoffs,estimates,ledger]=await Promise.all([
  listPropertyLocations(job.id),listImageEvidence(job.id),listRoofMeasurements(job.id),
  listTakeoffs(job.id),listEstimates(job.id),readCommercial(job.id)
 ])
 const events:Event[]=[]
 function add(id:string,at:string,action:string,source:unknown,target?:string){
  events.push({id,at,action,source,target})
 }
 add(job.id,job.createdAt,'Job created',{jobId:job.id,customerId:job.customerId,propertyId:job.propertyId})
 for(const item of job.activity??[])add(item.id,item.at,item.kind==='edited'?'Job edited':item.from+' → '+item.to,item)
 for(const item of locations)add(item.id,item.confirmedAt,'Location confirmed · revision '+item.revision,item)
 for(const {blob,...item} of images)add(item.id,item.createdAt,'Image saved · '+item.filename,{...item,bytes:blob.size})
 for(const item of roofs)add(item.id,item.createdAt,'Roof measured · draft '+item.revision+' · '+item.source,item)
 for(const item of takeoffs)add(item.id,item.createdAt,'Takeoff saved · draft '+item.revision,item)
 for(const item of estimates)add(item.id,item.createdAt,'Estimate saved · draft '+item.revision+' · '+money.format(item.totalCents/100),item)
 for(const item of ledger.quotes)add(item.id,item.createdAt,'Quote saved · revision '+item.revision,item,'saved-quote-'+item.id)
 if(ledger.acceptance)add('acceptance',ledger.acceptance.recordedAt,'Acceptance recorded',ledger.acceptance,'saved-quote-'+ledger.acceptance.quoteId)
 if(ledger.invoice)add(ledger.invoice.id,ledger.invoice.createdAt,'Invoice drafted',ledger.invoice,'invoice-record')
 if(ledger.issued)add('issued',ledger.issued.recordedAt,'External issue recorded · '+ledger.issued.number,ledger.issued,'invoice-record')
 for(const item of ledger.review??[])add(item.id,item.at,item.type==='cost'?'Cost · '+item.description:item.type==='close'?'Closed · '+item.check:'Reopened · '+item.reason,item,'profit-record')
 for(const item of ledger.payments)add(item.id,item.recordedAt,(item.reversalOf?'Receipt reversed · ':'Payment recorded · ')+money.format(item.amountCents/100),item,'invoice-record')
 return events.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
}

function openEntry(id:string){
 const target=document.getElementById(id)
 if(!target)return
 for(let parent=target.parentElement;parent;parent=parent.parentElement){
  if(parent instanceof HTMLDetailsElement)parent.open=true
 }
 target.focus()
 target.scrollIntoView({block:'start'})
}

export function JobActivity({record}:{record:JobRecord}){
 const [events,setEvents]=useState<Event[]>([])
 const [state,setState]=useState<'idle'|'loading'|'ready'|'error'>('idle')
 const generation=useRef(0)
 async function load(){
  const attempt=++generation.current
  setState('loading')
  try{
   const result=await timeline(record)
   if(attempt===generation.current){setEvents(result);setState('ready')}
  }catch{if(attempt===generation.current)setState('error')}
 }
 return <details className="panel detail" onToggle={event=>{
  if(event.target!==event.currentTarget)return
  if(event.currentTarget.open)void load()
  else{generation.current++;setState('idle');setEvents([])}
 }}>
  <summary>Full job timeline</summary>
  <p>Newest first · Single-operator workspace. Times are shown in your device time zone. Open an event to inspect its saved record.</p>
  <button disabled={state==='loading'} onClick={()=>void load()}>Refresh timeline</button>
  {state==='loading'&&<p role="status">Loading saved activity…</p>}
  {state==='error'&&<p role="alert">Could not read activity. Refresh to try again.</p>}
  {state==='ready'&&<ol>{events.map(event=><li key={event.id}>
   <details style={{overflowWrap:'anywhere'}}>
    <summary style={{paddingBlock:12}}>{event.action} · <time dateTime={event.at}>{new Date(event.at).toLocaleString('en-AU')}</time></summary>
    {event.target&&<button type="button" onClick={()=>openEntry(event.target!)}>Open {event.target==='invoice-record'?'invoice record':event.target==='profit-record'?'cost review':'quote revision'}</button>}
    <pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(event.source,null,2)}</pre>
   </details>
  </li>)}</ol>}
 </details>
}
