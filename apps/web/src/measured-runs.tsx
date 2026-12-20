import {useEffect,useRef,useState} from 'react'
import {measuredRunKinds,measuredRunQuantity} from '../../../packages/jobs/measured-runs.ts'
import type {MeasuredRun,MeasuredRunKind,MeasuredRunsRevision} from '../../../packages/jobs/measured-runs.ts'
import type {RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import {listMeasuredRuns,saveMeasuredRuns} from './job-store'

type DraftRun={kind:MeasuredRunKind;length:string;allowance:string;source:string}
const toDraft=(r:MeasuredRun):DraftRun=>({kind:r.kind,length:r.lengthMm===null?'':String(r.lengthMm),allowance:r.allowanceBasisPoints===null?'':String(r.allowanceBasisPoints/100),source:r.source})
function parse({kind,length,allowance,source}:DraftRun):MeasuredRun{
 const l=length.trim(),a=allowance.trim()
 if(l&&!/^\d+$/.test(l))throw Error('Use whole millimetres for measured length.')
 if(a&&!/^\d+(?:\.\d{1,2})?$/.test(a))throw Error('Use a percentage with at most two decimals.')
 return {kind,lengthMm:l?Number(l):null,allowanceBasisPoints:a?Math.round(Number(a)*100):null,source}
}
const quantity=(row:MeasuredRun)=>{
 const mm=measuredRunQuantity(row)
 return mm===null?'Unknown':mm+' mm'
}
export function MeasuredRuns({roof,blocked}:{roof:RoofMeasurementRevision;blocked:boolean}){
 const [rows,setRows]=useState<DraftRun[]>([]),[history,setHistory]=useState<MeasuredRunsRevision[]|null>(null)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
 const running=useRef(false)
 useEffect(()=>{
  let active=true
  listMeasuredRuns(roof.jobId).then(list=>{
   if(active){setHistory(list);setRows(list.find(r=>r.roofId===roof.id)?.runs.map(toDraft)??[])}
  },()=>{if(active)setError('Measured run history could not be loaded.')})
  return()=>{active=false}
 },[roof.jobId,roof.id])
 const current=history?.find(r=>r.roofId===roof.id)
 const dirty=JSON.stringify(rows)!==JSON.stringify(current?.runs.map(toDraft)??[])
 function edit(index:number,changes:Partial<DraftRun>){
  setRows(old=>old.map((row,i)=>i===index?{...row,...changes}:row))
  setError('');setMessage('')
 }
 async function save(){
  if(blocked||running.current||!history||!dirty)return
  setError('');setMessage('');setBusy(true);running.current=true
  try{
   const next=await saveMeasuredRuns(roof,history[0]?.revision??0,rows.map(parse))
   setHistory([next,...history]);setRows(next.runs.map(toDraft));setMessage('Measured runs revision '+next.revision+' saved.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Measured runs could not be saved.')}
  finally{running.current=false;setBusy(false)}
 }
 return <details className="draft-takeoff"><summary>Measured capping and flashing runs</summary>
  <p>Separate from automatic sheet takeoff and quote pricing. Enter actual runs and a source reference. Blank lengths or allowances are unknown, not zero. Not a cut list or manufacturing approval.</p>
  <p>For saved roof revision {roof.revision}. Device only; included in the encrypted backup.</p>
  {blocked&&<p role="status">Save or discard roof changes before saving these measured runs.</p>}
  <fieldset disabled={busy||blocked||history===null}>
   {rows.map((row,i)=>{
    let stock='Unknown'
    try{stock=quantity(parse(row))}catch{/* reveal validation when saving */}
    return <fieldset key={i}><legend>Run {i+1}</legend>
     <label>Run {i+1} type<select value={row.kind} onChange={e=>edit(i,{kind:e.target.value as MeasuredRunKind})}>{Object.entries(measuredRunKinds).map(([kind,label])=><option value={kind} key={kind}>{label}</option>)}</select></label>
     <label>Run {i+1} measured length (mm)<input value={row.length} inputMode="numeric" placeholder="Unknown" onChange={e=>edit(i,{length:e.target.value})}/></label>
     <label>Run {i+1} allowance (%)<input value={row.allowance} inputMode="decimal" placeholder="Unknown" onChange={e=>edit(i,{allowance:e.target.value})}/></label>
     <label>Run {i+1} measurement source<input maxLength={240} value={row.source} onChange={e=>edit(i,{source:e.target.value})} placeholder="Field note or drawing reference"/></label>
     <p>Run {i+1} draft quantity: {stock}</p>
     <button type="button" onClick={()=>{setRows(rows.filter((_,n)=>n!==i));setMessage('');setError('')}}>Remove run {i+1}</button>
    </fieldset>
   })}
   <button type="button" disabled={rows.length>=25} onClick={()=>{setRows([...rows,{kind:'ridge',length:'',allowance:'',source:''}]);setMessage('');setError('')}}>Add measured run</button>
   <button type="button" disabled={!dirty} onClick={()=>void save()}>Save measured runs</button>
  </fieldset>
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  {!!history?.length&&<details><summary>Saved measured run revisions</summary>
   {history.map(rev=><section key={rev.id}><h4>Measured runs r{rev.revision}{rev.roofId!==roof.id?' · Earlier roof':''}</h4>
    <ul>{rev.runs.map((row,i)=><li key={i}>{measuredRunKinds[row.kind]}: {row.lengthMm===null?'Length unknown':row.lengthMm+' mm measured'} · {row.allowanceBasisPoints===null?'Allowance unknown':row.allowanceBasisPoints/100+'%'} · Draft quantity {quantity(row)} · {row.source||'Source unset'}</li>)}</ul>
    {!rev.runs.length&&<p>No runs recorded for this revision.</p>}
   </section>)}
  </details>}
 </details>
}
