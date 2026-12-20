import {useState} from 'react'
import type {RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import type {RoofAnnotationView} from '../../../packages/jobs/roof-annotation-render.ts'
import {listRoofMeasurements,listImageEvidence} from './job-store'

export function RoofPlanExport({jobId,history,loadAnnotations}:{jobId:string;history:RoofMeasurementRevision[];loadAnnotations?:(row:RoofMeasurementRevision)=>Promise<RoofAnnotationView>}){
 const [selection,setSelection]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState('')
 const [includeAnnotations,setIncludeAnnotations]=useState(false)
 const chosen=selection?history.find(row=>row.id===selection):history[0]
 async function download(){
  if(!chosen||busy)return
  setBusy(true);setStatus('')
  try{
   const row=(await listRoofMeasurements(jobId)).find(row=>row.id===chosen.id)
   if(!row||JSON.stringify(row)!==JSON.stringify(chosen))throw Error('Saved revision changed or is unavailable. Reopen the job and try again.')
   const {renderDraftRoofPlan}=await import('../../../packages/jobs/roof-plan-pdf.ts')
   const source=row.imageEvidenceId?(await listImageEvidence(jobId).catch(()=>[])).find(e=>e.id===row.imageEvidenceId):undefined
   const annotations=includeAnnotations&&loadAnnotations?await loadAnnotations(row):undefined
   if(includeAnnotations&&!annotations)throw Error('Saved annotations are unavailable.')
   const bytes=await renderDraftRoofPlan(row,source,annotations)
   const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}))
   try{
    const link=document.createElement('a')
    link.href=url;link.download='sheet-set-roof-plan-r'+row.revision+'-'+row.id+'.pdf'
    document.body.append(link);link.click();link.remove()
    setStatus('Draft plan for revision '+row.revision+' prepared.')
   }finally{window.setTimeout(()=>URL.revokeObjectURL(url),10000)}
  }catch(cause){setStatus(cause instanceof Error?cause.message:'Could not prepare the saved plan.')}
  finally{setBusy(false)}
 }
 return <details><summary>Saved roof plan PDF</summary>
  <p>Draft only — not for manufacture. Export uses only the selected saved measurement, never unsaved edits. Print the A4 PDF at 100% (actual size) and check its scale bar.</p>
  <div className="field"><label htmlFor="saved-plan-revision">Saved plan revision</label><select id="saved-plan-revision" value={selection} onChange={e=>{setSelection(e.target.value);setStatus('')}} disabled={busy}>
   <option value="">Latest saved revision ({history[0]?.revision})</option>
   {selection&&!chosen&&<option value={selection}>Unavailable saved revision</option>}
   {history.map(row=><option key={row.id} value={row.id}>Revision {row.revision} · {row.source}</option>)}
  </select></div>
  {loadAnnotations&&<label><input type="checkbox" checked={includeAnnotations} disabled={busy} onChange={e=>setIncludeAnnotations(e.target.checked)}/> Include draft feature labels</label>}
  <button type="button" disabled={busy||!chosen} onClick={()=>void download()}>Download draft roof plan (A4)</button>
  <p role="status">{status}</p>
 </details>
}
