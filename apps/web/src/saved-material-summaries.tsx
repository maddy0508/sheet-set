import {useState,useRef} from 'react'
import {listRoofMeasurements,listTakeoffs} from './job-store'
import type {TakeoffRevision} from '../../../packages/jobs/roof-takeoff.ts'

export function SavedMaterialSummaries({jobId,history}:{jobId:string;history:readonly TakeoffRevision[]}){
 const [selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState('')
 const running=useRef(false)
 const chosen=selected?history.find(row=>row.id===selected):history[0]
 async function download(){
  if(!chosen||running.current)return
  running.current=true;setBusy(true);setStatus('')
  try{
   const [roofs,takeoffs]=await Promise.all([listRoofMeasurements(jobId),listTakeoffs(jobId)])
   const takeoff=takeoffs.find(row=>row.id===chosen.id)
   const roof=roofs.find(row=>row.id===takeoff?.measurementId)
   if(!takeoff||!roof||JSON.stringify(takeoff)!==JSON.stringify(chosen))throw Error('Saved source revision is unavailable or changed. Reopen the job and try again.')
   const {renderMaterialSummaryPdf}=await import('../../../packages/jobs/material-summary-pdf.ts')
   const bytes=await renderMaterialSummaryPdf(roof,takeoff)
   const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}))
   try{
    const anchor=document.createElement('a')
    anchor.href=url;anchor.download='sheet-set-material-draft-r'+takeoff.revision+'-'+takeoff.id+'.pdf'
    document.body.append(anchor);anchor.click();anchor.remove()
    setStatus('Draft material summary for takeoff r'+takeoff.revision+' prepared.')
   }finally{window.setTimeout(()=>URL.revokeObjectURL(url),10000)}
  }catch(error){setStatus(error instanceof Error?error.message:'Could not prepare the saved material summary.')}
  finally{running.current=false;setBusy(false)}
 }
 return <details><summary>Saved material summaries</summary>
  <p>Print a saved revision for review, including its original measurement and calculation inputs. This does not update the estimate, release a measurement or authorise purchasing or manufacturing.</p>
  <div className="field"><label htmlFor="saved-takeoff-revision">Saved takeoff revision</label><select id="saved-takeoff-revision" value={selected} onChange={e=>{setSelected(e.target.value);setStatus('')}} disabled={busy}>
   <option value="">Latest saved takeoff</option>
   {history.map(row=><option key={row.id} value={row.id}>Takeoff r{row.revision} · measurement r{row.measurementRevision}</option>)}
   {selected&&!chosen&&<option value={selected}>Unavailable saved revision</option>}
  </select></div>
  <button type="button" disabled={!chosen||busy} onClick={()=>void download()}>Download saved material summary (A4 PDF)</button>
  <p role="status">{status}</p>
 </details>
}
