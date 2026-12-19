import {useState} from 'react'
import {parsePitch} from '../../../packages/jobs/roof-geometry.ts'
import {pitchFromRise,pitchMetrics} from '../../../packages/jobs/roof-rules.ts'

export function PitchConverter({pitch,onApply}:{pitch:string;onApply:(degrees:string)=>void}){
 const [run,setRun]=useState(''),[rise,setRise]=useState('')
 let angle:number|null=null,metrics:ReturnType<typeof pitchMetrics>|undefined,error=''
 if(run||rise){
  try{
   if(!/^\d+$/.test(run)||rise&&!/^\d+$/.test(rise))throw Error('Use whole millimetres for run and rise.')
   angle=rise?pitchFromRise(Number(rise),Number(run)):parsePitch(pitch)
   if(angle===null)throw Error('Enter a measured rise or provide the plane pitch.')
   metrics=pitchMetrics(angle,Number(run))
  }catch(cause){error=cause instanceof Error?cause.message:'Check the pitch inputs.'}
 }
 return <details>
  <summary>Check pitch and slope length</summary>
  <p>Enter the horizontal run along the fall direction. Leave rise empty to use the current pitch, or enter a measured rise to calculate a new angle.</p>
  <label>Horizontal run (mm)<input inputMode="numeric" value={run} onChange={e=>setRun(e.target.value)}/></label>
  <label>Measured rise (mm)<input inputMode="numeric" value={rise} onChange={e=>setRise(e.target.value)}/></label>
  {error&&<p role="alert">{error}</p>}
  {metrics&&angle!==null&&<>
   <p role="status">{(angle/100).toFixed(2)}° · Factor {metrics.factor.toFixed(3)} · Rise {metrics.riseMm} mm · Slope length {metrics.lengthMm} mm</p>
   <p>Draft check only. Length uses the angle rounded to 0.01°, excludes overhang and rounds to the nearest millimetre. Field accuracy is unknown. Only the applied angle is saved with the plane.</p>
   {rise&&<button type="button" onClick={()=>onApply(String(angle!/100))}>Apply calculated pitch</button>}
  </>}
 </details>
}
