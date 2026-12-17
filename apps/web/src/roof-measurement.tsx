import {useEffect,useState,useRef} from 'react'
import {measurePlane,parseVertices,parsePitch} from '../../../packages/jobs/roof-geometry.ts'
import type {PointMm,RoofMeasurementRevision,PlaneMeasurement} from '../../../packages/jobs/roof-geometry.ts'
import {listRoofMeasurements,saveRoofMeasurement} from './job-store'
const fmt=(value:number)=> (value/1000000).toFixed(2)+' m²'
const vertexText=(row:RoofMeasurementRevision)=>row.vertices.map(p=>p.x+','+p.y).join('\n')
const pitchText=(row:RoofMeasurementRevision)=>row.pitchCentidegrees===null?'':String(row.pitchCentidegrees/100)
function Drawing({vertices}:{vertices:PointMm[]}){
  const minX=Math.min(...vertices.map(p=>p.x)),maxX=Math.max(...vertices.map(p=>p.x)),minY=Math.min(...vertices.map(p=>p.y)),maxY=Math.max(...vertices.map(p=>p.y))
  const scale=Math.min(260/Math.max(1,maxX-minX),160/Math.max(1,maxY-minY))
  const points=vertices.map(p=>({x:160+(p.x-(minX+maxX)/2)*scale,y:100-(p.y-(minY+maxY)/2)*scale}))
  return <svg className="roof-drawing" viewBox="0 0 320 200" role="img" aria-label="Scaled plan outline, local coordinates">
    <polygon points={points.map(p=>p.x+','+p.y).join(' ')} fill="#28515b" stroke="#1fb6c9" strokeWidth="1.5"/>
    {points.map((p,i)=><g key={i}><circle cx={p.x} cy={p.y} r="3" fill="#fff"/><text x={p.x+5} y={p.y-5} fill="#e6eef5" fontSize="9">{i+1}</text></g>)}
  </svg>
}
export function RoofMeasurement({jobId,onDirty}:{jobId:string;onDirty:(dirty:boolean)=>void}){
  const [history,setHistory]=useState<RoofMeasurementRevision[]|null>(null)
  const [vertices,setVertices]=useState('')
  const [pitch,setPitch]=useState('')
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [loadError,setLoadError]=useState(false)
  const [attempt,retry]=useState(0)
  const running=useRef(false)
  const latest=history?.[0]
  const dirty=history!==null&&(vertices!==(latest?vertexText(latest):'')||pitch!==(latest?pitchText(latest):''))
  useEffect(()=>{
    let active=true
    listRoofMeasurements(jobId).then(rows=>{if(active){setHistory(rows);setVertices(rows[0]?vertexText(rows[0]):'');setPitch(rows[0]?pitchText(rows[0]):'');setLoadError(false)}},()=>{if(active)setLoadError(true)})
    return()=>{active=false}
  },[jobId,attempt])
  useEffect(()=>{onDirty(dirty||busy);return()=>onDirty(false)},[dirty,busy,onDirty])
  useEffect(()=>{
    if(!dirty&&!busy)return
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return()=>window.removeEventListener('beforeunload',warn)
  },[dirty,busy])
  let points:PointMm[]|null=null, result:PlaneMeasurement|null=null, parsedPitch:number|null=null, validation=''
  if(vertices.trim()){
    try{points=parseVertices(vertices);parsedPitch=parsePitch(pitch);result=measurePlane(points,parsedPitch)}
    catch(cause){validation=cause instanceof Error?cause.message:'Invalid measurement.'}
  }
  async function save(){
    if(!points||!result||!history||running.current)return
    running.current=true;setBusy(true);setError('');setMessage('')
    try{
      const next=await saveRoofMeasurement(jobId,latest?.revision??0,points,parsedPitch)
      setHistory([next,...history]);setVertices(vertexText(next));setPitch(pitchText(next));setMessage('Measurement revision '+next.revision+' saved on this device')
    }catch(cause){setError(cause instanceof Error?cause.message:'Measurement could not be saved.')}
    finally{running.current=false;setBusy(false)}
  }
  return <section className="panel detail roof-measurement">
    <h2>Roof measurement</h2>
    <p className="storage-status">Manual field input · Single plane · Draft only · Device storage</p>
    <p>Enter measured horizontal plan vertices in order around one roof plane. Use local X, Y coordinates in millimetres, with the first point as your reference. Do not repeat the closing vertex. An optional known pitch calculates the sloped surface; no overhang or capping allowance is included.</p>
    {loadError?<><p role="alert">Measurement history could not be loaded.</p><button onClick={()=>{setLoadError(false);retry(n=>n+1)}}>Retry measurements</button></>:history===null?<p role="status">Loading measurement history…</p>:<>
      <fieldset disabled={busy}>
        <div className="field"><label htmlFor="plane-vertices">Plane vertices (mm)</label><textarea id="plane-vertices" rows={6} placeholder={'0,0\n10000,0\n10000,5000\n0,5000'} value={vertices} onChange={e=>{setVertices(e.target.value);setMessage('')}}/></div>
        <div className="field"><label htmlFor="plane-pitch">Pitch (degrees)</label><input id="plane-pitch" inputMode="decimal" placeholder="Unknown" value={pitch} onChange={e=>{setPitch(e.target.value);setMessage('')}}/></div>
        {validation&&<p role="alert">{validation}</p>}
        {result&&points&&<><Drawing vertices={points}/><dl className="roof-results"><div><dt>Projected plan area</dt><dd>{fmt(result.planAreaMm2)}</dd></div><div><dt>Sloped surface area</dt><dd>{result.surfaceAreaMm2===null?'Pitch required':fmt(result.surfaceAreaMm2)}</dd></div><div><dt>Plan perimeter</dt><dd>{(result.perimeterMm/1000).toFixed(3)} m</dd></div></dl><details><summary>Plan edge lengths</summary><ol>{result.edgeLengthsMm.map((length,i)=><li key={i}>{length} mm</li>)}</ol></details></>}
        <p role="status">{message||(dirty?'Unsaved measurement changes':'')}</p>{error&&<p role="alert">{error}</p>}
        <div className="actions"><button disabled={!dirty} onClick={()=>{setVertices(latest?vertexText(latest):'');setPitch(latest?pitchText(latest):'');setMessage('');setError('')}}>Discard measurement edits</button><button className="primary" disabled={!dirty||!result} onClick={()=>void save()}>Save measurement draft</button></div>
        {history.length>0&&<><h3>Measurement history</h3><ul>{history.map(row=><li key={row.id}>Revision {row.revision} · {fmt(row.measurement.planAreaMm2)} plan area {row.id!==latest?.id&&<button onClick={()=>{setVertices(vertexText(row));setPitch(pitchText(row));setMessage('Previous revision loaded for editing; save creates a new revision.')}}>Restore revision {row.revision}</button>}</li>)}</ul></>}
      </fieldset>
      <p className="muted">Not for manufacture. Roof measurements are not yet synchronised to the server.</p>
    </>}
  </section>
}
