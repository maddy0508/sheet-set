import {useState} from 'react'
import {comparePlanLength} from '../../../packages/jobs/geometry-review.ts'
import type {FieldCheck,FieldCheckInput} from '../../../packages/jobs/geometry-review.ts'
import type {RoofPlane} from '../../../packages/jobs/roof-model.ts'
import type {PlaneMeasurement} from '../../../packages/jobs/roof-geometry.ts'

export function GeometryReview({index,plane,measurement,source,previous,previousRevision,validated,checks,onSave}:{
 index:number;plane:RoofPlane;measurement:PlaneMeasurement;source:string;previous?:PlaneMeasurement;previousRevision?:number;validated?:boolean;checks?:FieldCheck[];onSave?:(input:FieldCheckInput)=>Promise<void>
}){
 const [edge,setEdge]=useState(0)
 const [field,setField]=useState(''),[tolerance,setTolerance]=useState('')
 const [evidence,setEvidence]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const saved=checks?.find(r=>r.plane===index&&r.edge===edge)
 const pitch=plane.pitchCentidegrees
 let valid=false
 async function save(){
  if(!onSave||!valid||!evidence.trim()||busy)return
  setBusy(true);setError('')
  try{await onSave({plane:index,edge,fieldMm:Number(field),toleranceMm:Number(tolerance),evidence})}
  catch(e){setError(e instanceof Error?e.message:'Field check could not be saved.')}
  finally{setBusy(false)}
 }

 let message=''
 if(field&&tolerance){
  try{
   if(!/^\d+$/.test(field)||!/^\d+$/.test(tolerance))throw Error('Use whole millimetres.')
   const check=comparePlanLength(measurement.edgeLengthsMm[edge]!,Number(field),Number(tolerance))
   valid=true
   message=(check.exceeds?'Discrepancy — check the source before use':'Within entered tolerance')+
    ' · field minus plan '+check.differenceMm+' mm'
  }catch(error){message=error instanceof Error?error.message:'Invalid comparison.'}
 }
 return <details>
  <summary>Check plane {index+1} against field measurements</summary>
  <p>{validated?'Locally validated for estimating':'Draft'} · {source} · Local XY in mm. Source accuracy is unknown. Save a comparison to include it in this revision’s review.</p>
  <p>Plan area uses the polygon vertices. Surface area divides unrounded plan area by the cosine of the pitch. Areas round to whole mm² per plane. Plan edges round individually to whole mm.</p>
  <p>Plane {index+1} · {(measurement.planAreaMm2/1e6).toFixed(2)} m² plan · {pitch===null?'pitch unknown':pitch/100+'° pitch'}. {previous&&'Plan area change vs revision '+previousRevision+': '+((measurement.planAreaMm2-previous.planAreaMm2)/1e6).toFixed(2)+' m².'}</p>
  {pitch===null&&<p>Warning — missing pitch on plane {index+1}. Surface area is unavailable.</p>}
  <label htmlFor="check-edge">Horizontal plan edge</label>
  <select id="check-edge" value={edge} onChange={e=>{setEdge(Number(e.target.value));setField('')}}>
   {measurement.edgeLengthsMm.map((length,i)=>{
    const a=plane.vertices[i]!,b=plane.vertices[(i+1)%plane.vertices.length]!
    return <option key={i} value={i}>{i+1} · ({a.x}, {a.y}) → ({b.x}, {b.y}) · {length} mm</option>
   })}
  </select>
  <label>Field horizontal length (mm)<input inputMode="numeric" value={field} onChange={e=>setField(e.target.value)}/></label>
  <label>Comparison tolerance (mm)<input inputMode="numeric" value={tolerance} onChange={e=>setTolerance(e.target.value)}/></label>
  {message&&<p role="status">{message}</p>}
  {onSave?<><label>Comparison evidence reference<input value={evidence} maxLength={200} onChange={e=>setEvidence(e.target.value)}/></label>
  <button type="button" disabled={!valid||!evidence.trim()||busy||!checks} onClick={()=>void save()}>Save field check</button>
  {saved&&<p role="status">Saved check · field {saved.fieldMm} mm · plan {saved.planMm} mm · tolerance {saved.toleranceMm} mm · {saved.evidence} · {saved.exceeds?'Outside tolerance':'Within tolerance'}</p>}</>:<p>Save the current measurement to record this comparison.</p>}
  {error&&<p role="alert">{error}</p>}
 </details>
}
