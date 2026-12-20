import {useState} from 'react'
import {reviewPitch,type PitchEvidence,type PitchReview} from '../../../packages/jobs/pitch-evidence.ts'
import {parseVertices,measurePlane} from '../../../packages/jobs/roof-geometry.ts'
import {parseModelProposal} from '../../../packages/jobs/roof-proposal.ts'

const explanation:Record<PitchReview['reason'],string>={
 missing:'Pitch unknown: enter evidence for this plane.',
 unsupported:'Pitch unknown: terrain and overhead images do not establish roof pitch.',
 invalid:'Pitch unknown: check the source, reading and exact roof plane coordinates.',
 conflict:'Pitch unknown: the evidence disagrees. Check the readings before applying pitch.',
 supported:''
}
export function PitchEvidenceReview({planeNumber,vertices,disabled,existingPitch,onApply}:{planeNumber:number;vertices:string;disabled:boolean;existingPitch:string;onApply:(pitch:string)=>void}){
 const [field,setField]=useState(''),[fieldSource,setFieldSource]=useState('')
 const [kind,setKind]=useState<'none'|'field'|'roof-surface'|'terrain'|'rgb'>('none')
 const [extra,setExtra]=useState(''),[extraSource,setExtraSource]=useState('')
 const [agreed,setAgreed]=useState(false)
 let result:PitchReview={pitchCentidegrees:null,reason:'missing'}
 const planeRef='Plane '+planeNumber
 function reset(){setAgreed(false)}
 try{
  const points=parseVertices(vertices)
  measurePlane(points,null)
  const records:PitchEvidence[]=[]
  if(field.trim()||fieldSource.trim())records.push({planeRef,kind:'field',source:fieldSource,degrees:field})
  if(kind==='roof-surface'){
   const model=parseModelProposal(extra).evidence
   records.push({planeRef,kind,source:model.sourceName+' · '+model.sourceId,units:['mm','mm','mm'],model})
  }else if(kind==='field')records.push({planeRef,kind,source:extraSource,degrees:extra})
  if(kind==='terrain'||kind==='rgb')result={pitchCentidegrees:null,reason:'unsupported'}
  else result=reviewPitch(planeRef,{vertices:points,pitchCentidegrees:null},records)
 }catch{result={pitchCentidegrees:null,reason:'invalid'}}
 const pitch=result.pitchCentidegrees===null?'':String(result.pitchCentidegrees/100)
 return <details><summary>Review pitch evidence for {planeRef.toLowerCase()}</summary>
  <p>Review observed pitch for this exact plane. Nothing is applied automatically. Only the applied pitch is saved with the draft; this comparison does not archive the source records.</p>
  <fieldset disabled={disabled}>
   <label>Field pitch reading (degrees)<input inputMode="decimal" value={field} onChange={e=>{setField(e.target.value);reset()}}/></label>
   <label>Field reading source<input value={fieldSource} maxLength={240} onChange={e=>{setFieldSource(e.target.value);reset()}}/></label>
   <label>Other pitch evidence<select value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setExtra('');setExtraSource('');reset()}}>
    <option value="none">None</option><option value="field">Second field reading</option><option value="roof-surface">Roof-surface model (local mm)</option><option value="terrain">Bare-earth terrain</option><option value="rgb">Overhead image only</option>
   </select></label>
   {kind==='field'&&<><label>Second field pitch reading (degrees)<input inputMode="decimal" value={extra} onChange={e=>{setExtra(e.target.value);reset()}}/></label><label>Second field reading source<input maxLength={240} value={extraSource} onChange={e=>{setExtraSource(e.target.value);reset()}}/></label></>}
   {kind==='roof-surface'&&<label>Roof-surface model JSON<textarea rows={5} maxLength={250000} value={extra} onChange={e=>{setExtra(e.target.value);reset()}}/></label>}
   <p role="status">{pitch?('Supported review: '+pitch+'° for '+planeRef.toLowerCase()+'.'):explanation[result.reason]}</p>
   {result.reason==='conflict'&&existingPitch.trim()&&<p>The existing draft pitch is unchanged and does not resolve this disagreement. No reviewed pitch can be applied.</p>}
   {pitch&&<label className="check-field"><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/> I checked that the evidence applies to this exact roof plane.</label>}
   <button type="button" disabled={!pitch||!agreed} onClick={()=>{if(pitch&&agreed){onApply(pitch);reset()}}}>Apply reviewed pitch to draft</button>
  </fieldset>
 </details>
}
