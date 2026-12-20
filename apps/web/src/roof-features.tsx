import {useEffect,useMemo,useRef,useState} from 'react'
import type {FormEvent} from 'react'
import {roofValleyCandidates} from '../../../packages/jobs/roof-features.ts'
import type {RoofFeature,RoofFeaturesRevision} from '../../../packages/jobs/roof-features.ts'
import type {RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import {listRoofFeatures,saveRoofFeatures} from './job-store'

const label=(f:RoofFeature)=>f.kind==='valley'
 ? 'Valley · '+f.edge.replace('|',' to ')+' mm · '+f.source
 : 'Skylight · Plane '+f.plane+' at '+f.xMm+','+f.yMm+' mm · '+f.widthMm+' × '+f.lengthMm+' mm · '+f.source

export function RoofFeatures({roof,blocked,onSaved}:{roof:RoofMeasurementRevision;blocked:boolean;onSaved?:()=>void}){
 const [history,setHistory]=useState<RoofFeaturesRevision[]|null>(null)
 const [editing,setEditing]=useState<{kind:RoofFeature['kind'];feature?:RoofFeature;previousRoof:boolean}>()
 const [removing,setRemoving]=useState<RoofFeature>()
 const [removalReason,setRemovalReason]=useState('')
 const removalFocus=useRef<HTMLTextAreaElement>(null)
 const [formKey,setFormKey]=useState(0)
 const [feedback,setFeedback]=useState('')
 const [error,setError]=useState('')
 const loading=useRef(false)
 const [busy,setBusy]=useState(false)
 const formFocus=useRef<HTMLLegendElement>(null)
 const candidates=useMemo(()=>roofValleyCandidates(roof),[roof])
 useEffect(()=>{
  let active=true
  void listRoofFeatures(roof.jobId).then(rows=>{if(active)setHistory(rows)},()=>{if(active)setError('Roof feature history could not be loaded.')})
  return()=>{active=false}
 },[roof.jobId])
 useEffect(()=>{if(editing)formFocus.current?.focus()},[formKey])
 useEffect(()=>{if(removing)removalFocus.current?.focus()},[removing])
 const current=history?.find(r=>r.roofId===roof.id)
 function begin(kind:RoofFeature['kind'],feature?:RoofFeature,previousRoof=false){
  setRemoving(undefined);setEditing({kind,feature,previousRoof});setFormKey(n=>n+1);setFeedback('');setError('')
 }
 async function save(features:RoofFeature[]|{remove:string;reason:string}){
  if(!history||blocked||loading.current)return
  loading.current=true;setBusy(true);setError('');setFeedback('')
  try{
   const row=await saveRoofFeatures(roof,history[0]?.revision??0,features)
   setHistory([row,...history]);onSaved?.();setRemoving(undefined);setEditing(undefined);setFeedback('Roof feature revision '+row.revision+' saved on this device.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Roof features could not be saved.')}
  finally{loading.current=false;setBusy(false)}
 }
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!editing||blocked||loading.current)return
  const data=new FormData(event.currentTarget)
  const num=(key:string)=>{const str=String(data.get(key)??'').trim();return /^-?\d+$/.test(str)?Number(str):NaN}
  const base={id:editing.feature?.id??crypto.randomUUID(),source:String(data.get('source')??'')}
  const feature:RoofFeature=editing.kind==='valley'
   ? {...base,kind:'valley',edge:String(data.get('edge')??'')}
   : {...base,kind:'skylight',plane:num('plane'),xMm:num('x'),yMm:num('y'),widthMm:num('width'),lengthMm:num('length')}
  void save([...(current?.features??[]).filter(f=>f.id!==feature.id),feature])
 }
 const savedFeature=editing?.feature
 const skylight=savedFeature?.kind==='skylight'?savedFeature:undefined
 return <details className="draft-takeoff"><summary>Roof feature annotations</summary>
  <p>Draft only for saved roof revision {roof.revision}. Annotations stay on this device and in encrypted backups. No change to measured areas, takeoff, pricing or manufacturing.</p>
  {blocked&&<p role="status">Save or discard current roof edits before reviewing features.</p>}
  <fieldset disabled={blocked||busy||history===null}>
   <legend>Current roof annotations</legend>
   {!current?.features.length&&<p>No annotations reviewed for this roof revision.</p>}
   {current?.features.map(f=><div key={f.id}><p>{label(f)}</p>
    <div className="actions">
     <button type="button" onClick={()=>begin(f.kind,f)}>Edit {f.kind}</button>
     <button type="button" onClick={()=>{setEditing(undefined);setRemovalReason('');setError('');setFeedback('');setRemoving(f)}}>Remove {f.kind} from current annotations</button>
    </div>
   </div>)}
   <div className="actions">
    <button type="button" onClick={()=>begin('skylight')}>Add skylight annotation</button>
    <button type="button" disabled={!candidates.length} onClick={()=>begin('valley')}>Review valley annotation</button>
   </div>
   {!candidates.length&&<p>No shared edge is available to review as a valley.</p>}
   {removing&&<form onSubmit={event=>{event.preventDefault();if(removalReason.trim())void save({remove:removing.id,reason:removalReason})}}>
    <p>Remove this {removing.kind} from the current plan. The original stays in history.</p>
    <label>Reason for removing {removing.kind}<textarea ref={removalFocus} required maxLength={240} value={removalReason} onChange={event=>setRemovalReason(event.target.value)}/></label>
    <button type="submit" disabled={!removalReason.trim()}>Confirm removal</button>
    <button type="button" onClick={()=>setRemoving(undefined)}>Cancel removal</button>
   </form>}
   {editing&&<form onSubmit={submit} key={formKey}>
    <fieldset><legend ref={formFocus} tabIndex={-1}>{editing.kind==='skylight'?'Skylight marker':'Review a shared edge as a valley'}</legend>
     {editing.previousRoof&&<p>Review this against the current roof. The previous annotation remains in history.</p>}
     {editing.kind==='skylight'?<>
      <p>Enter the marker location and separately observed dimensions. The marker is not a cutout.</p>
      <label>Skylight plane<select name="plane" required defaultValue={(!editing.previousRoof&&skylight?.plane)||''}><option value="">Select a plane</option>{Array.from({length:roof.planes?.length??1},(_,i)=><option key={i} value={i+1}>Plane {i+1}</option>)}</select></label>
      {([['x','Skylight marker X (mm)',skylight?.xMm],['y','Skylight marker Y (mm)',skylight?.yMm],['width','Skylight observed width (mm)',skylight?.widthMm],['length','Skylight observed length (mm)',skylight?.lengthMm]] as const).map(([name,title,value])=><label key={name}>{title}<input name={name} defaultValue={value} inputMode={name==='x'||name==='y'?'text':'numeric'} required/></label>)}
     </>:<label>Current shared edge<select name="edge" required defaultValue={!editing.previousRoof&&savedFeature?.kind==='valley'?savedFeature.edge:''}><option value="">Choose a shared edge</option>{candidates.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label>}
     <label>Feature evidence reference<input name="source" maxLength={240} required defaultValue={editing.previousRoof?'':savedFeature?.source}/></label>
     <div className="actions"><button type="submit">Save {editing.kind} annotation</button><button type="button" onClick={()=>setEditing(undefined)}>Cancel feature edit</button></div>
    </fieldset>
   </form>}
  </fieldset>
  {feedback&&<p role="status">{feedback}</p>}{error&&<p role="alert">{error}</p>}
  {!!history?.length&&<details><summary>Saved feature annotation history</summary>
   {history.map(row=><section key={row.id}><h4>Feature revision {row.revision}{row.roofId===roof.id?' · This roof revision':' · Earlier roof revision'}</h4>
    {row.removal&&<p>Removed {history.find(previous=>previous.revision===row.revision-1)?.features.find(feature=>feature.id===row.removal?.featureId)?.kind??'annotation'}: {row.removal.reason}</p>}
    {!row.features.length&&<p>No annotations in this revision.</p>}
    {row.features.map(f=><div key={f.id}><p>{label(f)}</p>
     {row.roofId!==roof.id&&<><p>{f.kind==='valley'?'Valley needs review for current plane adjacency.':'Skylight marker needs review against the current roof.'}</p>
      <button type="button" disabled={blocked||busy||f.kind==='valley'&&!candidates.length} onClick={()=>begin(f.kind,f,true)}>Review earlier {f.kind}</button>
     </>}
    </div>)}
   </section>)}
  </details>}
 </details>
}
