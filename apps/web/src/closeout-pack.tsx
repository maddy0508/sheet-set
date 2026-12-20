import {useEffect,useState} from 'react'
import {invoiceBalance,savedCloseoutChecklist} from '../../../packages/jobs/commercial.ts'
import type {CommercialState,ReviewEntry} from '../../../packages/jobs/commercial.ts'
import {archiveId,verifyArchive} from '../../../packages/jobs/document-archive.ts'
import type {ArchivedPdf,ArchiveKind} from '../../../packages/jobs/document-archive.ts'
import {listRoofMeasurements,listTakeoffs,readCommercial,readPdf,takeoffRelease} from './job-store'

const money=(cents:number)=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(cents/100)
const metres=(mm:number)=>(mm/1000).toFixed(3)+' m'
const area=(mm2:number)=>(mm2/1000000).toFixed(2)+' m²'
type Close=ReviewEntry&{type:'close'}
type Archive={state:'missing'|'mismatch'}|{state:'verified';row:ArchivedPdf}

async function archive(state:CommercialState,kind:ArchiveKind,quoteId:string|undefined,expectedHash?:string):Promise<Archive>{
 if(!quoteId)return {state:'missing'}
 try{
  const row=await readPdf(archiveId(kind,quoteId))
  if(!row)return {state:'missing'}
  if(row.id!==archiveId(kind,quoteId)||(expectedHash&&row.sha256!==expectedHash))return {state:'mismatch'}
  await verifyArchive(state,row)
  return {state:'verified',row}
 }catch{return {state:'mismatch'}}
}

async function loadPack(state:CommercialState,close?:Close){
 const invoice=state.invoice
 const quote=state.quotes.find(q=>q.id===(invoice?.quoteId??state.acceptance?.quoteId))??(!invoice&&!state.acceptance?state.quotes.at(-1):undefined)
 const [roofs,takeoffs]=await Promise.all([listRoofMeasurements(state.id),listTakeoffs(state.id)])
 // Never present a different revision in place of the source referenced by an invoice or quote.
 const roof=quote?roofs.find(row=>row.id===quote.estimate.measurementId):!invoice&&!state.acceptance?roofs[0]:undefined
 const takeoff=quote?takeoffs.find(row=>row.id===quote.estimate.takeoffId&&row.measurementId===quote.estimate.measurementId):!invoice&&!state.acceptance?takeoffs.find(row=>row.measurementId===roof?.id):undefined
 const [releaseId,quotePdf,invoicePdf]=await Promise.all([
  takeoff?takeoffRelease(takeoff).catch(()=>undefined):undefined,
  archive(state,'quote',quote?.id,close?.quoteHash),
  archive(state,'invoice',state.issued?invoice?.quoteId:undefined,close?.invoiceHash)
 ])
 const payments=close?state.payments.slice(0,close.paymentCount):state.payments
 return {roof,takeoff,quote,invoice,release:releaseId&&(!close||releaseId===close.releaseId)?releaseId:undefined,
  quotePdf,invoicePdf,payments,balance:state.issued?invoiceBalance({...state,payments}):undefined,
  check:close?savedCloseoutChecklist(state,close.id):undefined}
}
type Pack=Awaited<ReturnType<typeof loadPack>>

function ArchiveCopy({kind,value,state}:{kind:ArchiveKind;value:Archive;state:CommercialState}){
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 async function download(row:ArchivedPdf){
  setBusy(true);setError('')
  try{
   // Re-read and verify against the shown fingerprint; never recreate an archive in this view.
   const current=await archive(state,kind,row.quoteId,row.sha256)
   if(current.state!=='verified')throw Error('This saved PDF is no longer available at the verified fingerprint.')
   const bytes=Uint8Array.from(atob(current.row.base64),c=>c.charCodeAt(0))
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}))
   const link=document.createElement('a')
   link.href=url;link.download=kind+'-'+row.quoteId+'.pdf';link.click()
   window.setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not open archived PDF.')}finally{setBusy(false)}
 }
 return <div>{value.state==='verified'?<>
  <p>Verified archive fingerprint: <code>{value.row.sha256}</code></p>
  <button type="button" disabled={busy} onClick={()=>void download(value.row)}>Download closeout {kind} PDF</button>
 </>:<p>{value.state==='missing'?'Archived PDF missing on this device.':'Archived PDF does not match the saved record.'}</p>}
 {error&&<p role="alert">{error}</p>}</div>
}

const closeEvents=(state:CommercialState)=>(state.review??[]).filter((event):event is Close=>event.type==='close').reverse()
const selectedClose=(closes:Close[],selection?:string)=>selection==='current'?undefined:selection?closes.find(event=>event.id===selection):closes[0]

export function CloseoutPack({state}:{state:CommercialState}){
 const [selected,setSelected]=useState<string>()
 const [open,setOpen]=useState(false)
 const [refresh,requestRefresh]=useState(0)
 const key=JSON.stringify([state.id,state.revision,selected,refresh])
 const [result,setResult]=useState<{key:string;saved?:CommercialState;close?:Close;pack?:Pack;error?:string}>()
 useEffect(()=>{
  if(!open)return
  let alive=true
  void (async()=>{
   const saved=await readCommercial(state.id)
   if(!alive)return
   const close=selectedClose(closeEvents(saved),selected)
   if(selected&&selected!=='current'&&!close)throw Error('Saved closeout is unavailable.')
   const pack=await loadPack(saved,close)
   if(alive)setResult({key,saved,close,pack})
  })().catch(()=>{if(alive)setResult({key,error:'Could not read the selected closeout records on this device.'})})
  return ()=>{alive=false}
 },[open,key,state.id,selected])
 const available=result?.saved?.id===state.id&&result.saved.revision>=state.revision?result.saved:state
 const closes=closeEvents(available)
 const mode=selected??selectedClose(closes)?.id??'current'
 const {saved,close,pack,error}=result?.key===key?result:{}
 return <details onToggle={event=>setOpen(event.currentTarget.open)} style={{overflowWrap:'anywhere'}}>
  <summary>Job closeout pack</summary>
  <p>Internal reference from records on this device. Refresh reads the latest saved records here without changing history or reloading any open forms.</p>
  <label>Closeout pack snapshot<select value={mode} onChange={event=>setSelected(event.target.value)}>
   <option value="current">Current job records</option>
   {closes.map(event=><option key={event.id} value={event.id}>Saved closeout · {new Date(event.at).toLocaleString('en-AU')}</option>)}
  </select></label>
  <button type="button" onClick={()=>requestRefresh(n=>n+1)}>Refresh closeout pack</button>
  {error?<p role="alert">{error}</p>:!pack||!saved?<p role="status">Reading local closeout records…</p>:
   <section aria-label="Closeout pack records">
    {close&&<p>Saved closeout: {new Date(close.at).toLocaleString('en-AU')}. Later receipts and costs are not substituted.</p>}
    <h3>Measurement</h3>
    {pack.roof?<><p>Saved measurement r{pack.roof.revision} · {pack.roof.source} · plan {area(pack.roof.roofTotals?.planAreaMm2??pack.roof.measurement.planAreaMm2)}</p>
     <p>{pack.release?'Matching local sign-off: '+pack.release:'Matching local measurement sign-off missing.'}</p></>:<p>Saved measurement missing{pack.quote?' for this quote revision.':'.'}</p>}
    <h3>Materials</h3>
    {pack.takeoff?<p>Saved takeoff r{pack.takeoff.revision} · {pack.takeoff.result.sheetCount} stock sheets · {metres(pack.takeoff.result.totalSheetLengthMm)} stock length · {metres(pack.takeoff.result.cappingEstimateMm)} capping estimate. Draft quantities, not a cut order.</p>:<p>Saved materials takeoff missing for this measurement or quote.</p>}
    <h3>Quote</h3>
    {pack.quote?<><p>Quote r{pack.quote.revision}{pack.quote.number?' · '+pack.quote.number:''} · {money(pack.quote.estimate.totalCents)}</p><p style={{whiteSpace:'pre-wrap'}}>{pack.quote.scope}</p><ArchiveCopy key={key+':quote'} kind="quote" value={pack.quotePdf} state={saved}/></>:<p>Saved quote missing.</p>}
    <h3>Invoice</h3>
    {pack.invoice?<><p>{saved.issued?'Recorded invoice '+saved.issued.number:'Invoice draft only; no external invoice recorded.'} · {money(pack.invoice.quote.estimate.totalCents)}</p><ArchiveCopy key={key+':invoice'} kind="invoice" value={pack.invoicePdf} state={saved}/></>:<p>Saved invoice missing.</p>}
    <h3>Receipts</h3>
    {pack.balance&&<p>Recorded payments: {money(pack.balance.paidCents)} · outstanding: {money(pack.balance.balanceCents)}.</p>}
    {pack.payments.length?<ul>{pack.payments.map(row=><li key={row.id}>{row.receivedDate} · {row.reference} · {money(row.amountCents)}{row.reversalOf?' · Reversal'+(row.reason?': '+row.reason:''):''}</li>)}</ul>:<p>No saved receipts.</p>}
    <h3>Completed checks</h3>
    {pack.check?<><p>{pack.check.siteChecks}</p><p>Costs at close: {pack.check.costsCents===null?'Incomplete':money(pack.check.costsCents)}.</p></>:<p>No completed checklist selected. Close the job or select a saved closeout to see completed checks.</p>}
   </section>}
 </details>
}
