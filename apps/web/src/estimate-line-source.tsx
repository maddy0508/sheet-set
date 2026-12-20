import {useState,useRef} from 'react'
import type {EstimateRevision} from '../../../packages/jobs/estimate.ts'
import {estimateLineProvenance} from '../../../packages/jobs/estimate-provenance.ts'
import {listRoofMeasurements,listTakeoffs} from './job-store'
export function EstimateLineSource({estimate,index}:{estimate:EstimateRevision;index:number}){
 const [result,setResult]=useState<ReturnType<typeof estimateLineProvenance>>()
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const loading=useRef(false)
 const line=estimate.lines[index]!
 async function open(){
  if(loading.current)return
  loading.current=true;setBusy(true);setError('')
  try{const [roofs,takeoffs]=await Promise.all([listRoofMeasurements(estimate.jobId),listTakeoffs(estimate.jobId)]);setResult(estimateLineProvenance(estimate,roofs,takeoffs,index))}
  catch(e){setResult(undefined);setError(e instanceof Error?e.message:'Exact source unavailable.')}
  finally{loading.current=false;setBusy(false)}
 }
 return <section><button type="button" disabled={busy} onClick={()=>void open()}>Inspect saved source: {line.description}</button>
 {error&&<p role="alert">{error} No current input substituted.</p>}
 {result&&<div style={{overflowWrap:'anywhere'}}><p>Exact saved estimate r{result.estimate.revision} · {result.estimate.id}</p>
 <details><summary>Measurement r{result.roof.revision} · {result.roof.source}</summary><p>{result.roof.id}</p><ul>{result.roof.planes.map((p,i)=><li key={i}>Plane {i+1} · {p.pitchCentidegrees===null?'pitch unknown':p.pitchCentidegrees/100+'°'} · {p.vertices.map(v=>'('+v.x+', '+v.y+')').join(' ')} mm</li>)}</ul></details>
 {result.rate.kind==='profile'?<><details><summary>Takeoff r{result.takeoff.revision} · rule {result.takeoff.algorithm}</summary><p>{result.takeoff.id} · cover {result.takeoff.settings.coverWidthMm} mm · blank allowance {result.takeoff.settings.blankAllowanceMm} mm · capping allowance {result.takeoff.settings.cappingAllowanceBasisPoints/100}%</p>
 {result.stock&&<ul>{result.stock.map(s=><li key={s.plane}>Plane {s.plane}: {s.stockMm} mm stock</li>)}</ul>}
 {result.classifiedEdges&&<ul>{result.classifiedEdges.map((e,i)=><li key={i}>{e.kind} · planes {e.planes.map(n=>n+1).join('/')} · {e.lengthMm} mm geometric length</li>)}</ul>}
 <p>Draft calculation, not manufacturer approval.</p></details>
 <details><summary>Rate profile r{result.rate.profile.revision}</summary><p>{result.rate.profile.id} · {result.rate.profile.name} · saved rate {result.line.unitRateCents} cents/{result.line.unit}</p></details></>:<p>Manual input on estimate r{result.rate.estimateRevision}; no geometric quantity or product rule inferred. Saved rate {result.line.unitRateCents} cents/{result.line.unit}.</p>}
 </div>}
 </section>
}
