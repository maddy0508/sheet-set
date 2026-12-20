import {useEffect,useMemo,useRef,useState} from 'react'
import {listPlaneDecisions,planeDecisionChannel,savePlaneDecision} from './job-store'
import {planeReviewStatus,type PlaneDecision} from '../../../packages/jobs/plane-review-history.ts'
import type {RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'

export function SavedPlaneDecision({roof,plane,history,blocked}:{roof:RoofMeasurementRevision;plane:number;history:RoofMeasurementRevision[];blocked:boolean}){
 const [rows,setRows]=useState<PlaneDecision[]>()
 const [evidence,setEvidence]=useState('')
 const [decision,setDecision]=useState<PlaneDecision['decision']>('reviewed')
 const [message,setMessage]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const running=useRef(false)
 useEffect(()=>{
  let active=true,generation=0
  const refresh=()=>{
   const n=++generation
   void listPlaneDecisions(roof.jobId).then(next=>{if(active&&n===generation)setRows(next)},()=>{if(active&&n===generation){setRows(undefined);setError('Saved plane reviews could not be read.')}})
  }
  const updates=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel(planeDecisionChannel)
  updates?.addEventListener('message',refresh)
  window.addEventListener('focus',refresh);refresh()
  return()=>{active=false;updates?.close();window.removeEventListener('focus',refresh)}
 },[roof.jobId])
 const status=useMemo(()=>rows?planeReviewStatus(roof,plane,history,rows):undefined,[roof,plane,history,rows])
 const older=useMemo(()=>rows?.flatMap(row=>{const source=history.find(h=>h.id===row.roofId&&h.revision<roof.revision);return source?[{row,revision:source.revision}]:[]}).sort((a,b)=>b.revision-a.revision||b.row.sequence-a.row.sequence),[rows,history,roof.revision])
 const entries=rows?.filter(r=>r.roofId===roof.id&&r.plane===plane).sort((a,b)=>b.sequence-a.sequence)
 async function save(){
  if(!status||blocked||running.current)return
  running.current=true;setBusy(true);setError('');setMessage('')
  try{
   const row=await savePlaneDecision(roof,plane,status.sequence,decision,evidence)
   setRows(current=>[...(current??[]).filter(r=>r.id!==row.id),row]);setEvidence('');setMessage('Plane decision saved on this device.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Plane decision could not be saved.')}
  finally{running.current=false;setBusy(false)}
 }
 return <details>
  <summary>Saved review for plane {plane+1}</summary>
  <p>{blocked?'Save the current roof revision before recording a plane decision.':'Revision '+roof.revision+' · '+(status?.status??'loading')}</p>
  {status?.record&&<p>Source review: revision {status.revision}. {status.record.evidence}</p>}
  <p>Review notes do not supply missing measurements or authorise manufacture.</p>
  <fieldset disabled={blocked||busy||!status}>
   <label>Plane decision<select value={decision} onChange={e=>setDecision(e.target.value==='rejected'?'rejected':'reviewed')}><option value="reviewed">Reviewed</option><option value="rejected">Rejected</option></select></label>
   <label>Plane review evidence or reason<input maxLength={400} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
   <button type="button" disabled={!evidence.trim()} onClick={()=>void save()}>Save plane decision</button>
  </fieldset>
  {entries&&entries.length>0&&<details><summary>Review history for this revision</summary><ul>{entries.map(entry=><li key={entry.id}>{entry.decision}: {entry.evidence}</li>)}</ul></details>}
  {older&&older.length>0&&<details><summary>Earlier roof revision reviews</summary><ul>{older.map(({row,revision})=><li key={row.id}>Revision {revision}, plane {row.plane+1} · {row.decision}: {row.evidence}</li>)}</ul></details>}
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 </details>
}
