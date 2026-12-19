import {MeasurementRelease} from './measurement-release'
import {GeometryReview} from './geometry-review'
import {PitchConverter} from './pitch-converter'
import {useEffect,useState,useRef} from 'react'
import {parseVertices,parsePitch} from '../../../packages/jobs/roof-geometry.ts'
import type {PointMm,RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import {measureRoof} from '../../../packages/jobs/roof-model.ts'
import type {RoofPlane,RoofTotals} from '../../../packages/jobs/roof-model.ts'
import {listRoofMeasurements,saveRoofMeasurement,roofChangeChannel} from './job-store'
import {DraftTakeoff} from './draft-takeoff'
import {AutomaticTakeoff} from './automatic-takeoff'
import {ImportRoofProposal} from './import-roof-proposal'
import {parseModelProposal} from '../../../packages/jobs/roof-proposal.ts'
import {buildRoof3d,parseFall,parseAnchor} from '../../../packages/jobs/roof-3d.ts'
import type {Roof3d} from '../../../packages/jobs/roof-3d.ts'
import {Roof3dPreview} from './roof-3d-preview'
import {ImageTrace} from './image-trace'
import type {HostedOutline} from '../../../packages/jobs/hosted-outline.ts'
import type {AiOutlineReference} from '../../../packages/jobs/ai-outline.ts'
const fmt=(value:number)=> (value/1000000).toFixed(2)+' m²'
type Input={vertices:string;pitch:string;fall:string;anchor:string}
const blank=():Input=>({vertices:'',pitch:'',fall:'',anchor:''})
const fromRow=(row?:RoofMeasurementRevision):Input[]=>row?(row.planes??[{vertices:row.vertices,pitchCentidegrees:row.pitchCentidegrees}]).map(p=>({vertices:p.vertices.map(v=>v.x+','+v.y).join('\n'),pitch:p.pitchCentidegrees===null?'':String(p.pitchCentidegrees/100),fall:p.fallAzimuthCentidegrees===undefined?'':String(p.fallAzimuthCentidegrees/100),anchor:p.anchorHeightMm===undefined?'':String(p.anchorHeightMm)})):[blank()]
function Drawing({planes,totals,selected}:{planes:RoofPlane[];totals:RoofTotals;selected:number}){
 const vertices=planes.flatMap(p=>p.vertices)
 const minX=Math.min(...vertices.map(p=>p.x)),maxX=Math.max(...vertices.map(p=>p.x)),minY=Math.min(...vertices.map(p=>p.y)),maxY=Math.max(...vertices.map(p=>p.y))
 const scale=Math.min(260/Math.max(1,maxX-minX),160/Math.max(1,maxY-minY))
 const x=(v:number)=>160+(v-(minX+maxX)/2)*scale,y=(v:number)=>100-(v-(minY+maxY)/2)*scale
 return <svg className="roof-drawing" viewBox="0 0 320 200" role="img" aria-label="Scaled roof plan, shared boundaries dashed">
  {planes.map((plane,i)=><polygon key={i} points={plane.vertices.map(p=>x(p.x)+','+y(p.y)).join(' ')} fill={selected===i?'#3c7989':'#28515b'} stroke="#1fb6c9" strokeWidth="1.2"/>)}
  {totals.edges.filter(e=>e.planes.length===2).map((e,i)=><line key={i} x1={x(e.a.x)} y1={y(e.a.y)} x2={x(e.b.x)} y2={y(e.b.y)} stroke="#fff" strokeDasharray="4 3" strokeWidth="1.5"/>)}
 </svg>
}
import type {Release} from '../../../packages/jobs/measurement-release.ts'
export function RoofMeasurement({jobId,onDirty,runRoofAi}:{jobId:string;onDirty:(dirty:boolean)=>void;runRoofAi?:HostedOutline}){
 const [release,setRelease]=useState<Release>()
 const [history,setHistory]=useState<RoofMeasurementRevision[]|null>(null)
 const [inputs,setInputs]=useState<Input[]>([blank()])
 const [selected,setSelected]=useState(0)
 const [imageEvidenceId,setImageEvidenceId]=useState<string|undefined>(undefined)
 const [proposalJson,setProposalJson]=useState<string|undefined>(undefined)
 const [aiOutline,setAiOutline]=useState<AiOutlineReference|undefined>(undefined)
 const [error,setError]=useState(''),[message,setMessage]=useState('')
 const [busy,setBusy]=useState(false),[loadError,setLoadError]=useState(false),[attempt,retry]=useState(0)
 const running=useRef(false),latest=history?.[0],current=inputs[selected]??inputs[0]!
 const dirty=history!==null&&(JSON.stringify(inputs)!==JSON.stringify(fromRow(latest))||imageEvidenceId!==latest?.imageEvidenceId||proposalJson!==latest?.proposalJson||JSON.stringify(aiOutline)!==JSON.stringify(latest?.aiOutline))
 function restore(row?:RoofMeasurementRevision){setInputs(fromRow(row));setSelected(0);setImageEvidenceId(row?.imageEvidenceId);setProposalJson(row?.proposalJson);setAiOutline(row?.aiOutline)}
 useEffect(()=>{
  let active=true
  listRoofMeasurements(jobId).then(rows=>{if(active){setHistory(rows);restore(rows[0]);setLoadError(false)}},()=>{if(active)setLoadError(true)})
  return()=>{active=false}
 },[jobId,attempt])
 const [freshness,setFreshness]=useState<'current'|'stale'|'unknown'>('current')
 useEffect(()=>{
  if(!history)return
  let generation=0
  async function check(){
   const request=++generation
   try{
    const rows=await listRoofMeasurements(jobId)
    if(request===generation)setFreshness(rows[0]?.id===latest?.id?'current':'stale')
   }catch{if(request===generation)setFreshness('unknown')}
  }
  let channel:BroadcastChannel|undefined
  try{channel=new BroadcastChannel(roofChangeChannel);channel.onmessage=check}catch{/* focus fallback */}
  window.addEventListener('focus',check)
  void check()
  return ()=>{generation++;channel?.close();window.removeEventListener('focus',check)}
 },[jobId,history])
 useEffect(()=>{onDirty(dirty||busy);return()=>onDirty(false)},[dirty,busy,onDirty])
 useEffect(()=>{if(!dirty&&!busy)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty,busy])
 let planes:RoofPlane[]|null=null,result:RoofTotals|null=null,model3d:Roof3d|null=null,validation=''
 if(inputs.some(p=>p.vertices.trim())){
  try{planes=inputs.map((p,i)=>{try{return {vertices:parseVertices(p.vertices),pitchCentidegrees:parsePitch(p.pitch),fallAzimuthCentidegrees:parseFall(p.fall),anchorHeightMm:parseAnchor(p.anchor)}}catch(cause){throw Error('Plane '+(i+1)+': '+(cause instanceof Error?cause.message:'Invalid input'))}});result=measureRoof(planes);model3d=buildRoof3d(planes,result)}
  catch(cause){result=null;model3d=null;validation=cause instanceof Error?cause.message:'Invalid measurement.'}
 }
 function change(patch:Partial<Input>){setInputs(rows=>rows.map((p,i)=>i===selected?{...p,...patch}:p));setMessage('')}
 async function save(){
  if(freshness!=='current'||!planes||!result||!history||running.current)return
  running.current=true;setBusy(true);setError('');setMessage('')
  try{const next=await saveRoofMeasurement(jobId,latest?.revision??0,planes,imageEvidenceId,proposalJson,aiOutline);setHistory([next,...history]);restore(next);setMessage('Measurement revision '+next.revision+' saved on this device')}
  catch(cause){setError(cause instanceof Error?cause.message:'Measurement could not be saved.')}
  finally{running.current=false;setBusy(false)}
 }
 return <section className="panel detail roof-measurement">
  <h2>Roof measurement</h2>
  {freshness!=='current'&&<p role="alert">{freshness==='stale'?'A newer roof revision is saved.':'Could not verify the latest roof revision.'} This view retains your edits. Reopen the job before using the takeoff, estimate or quote.</p>}
  <p className="storage-status">{proposalJson?'Imported 3D geometry · '+parseModelProposal(proposalJson).evidence.sourceName+' · Editable proposal':imageEvidenceId?(aiOutline?'Calibrated image geometry · AI-assisted draft':'Calibrated image geometry · Local image frame'):'Manual field input · Local millimetres'} · Draft only</p>
  <p>Enter each plane's horizontal plan vertices in boundary order, using one common local X, Y reference for the entire roof. Split shared edges at matching vertices. Do not repeat the closing vertex. Enter known pitch separately for each plane.</p>
  {loadError?<><p role="alert">Measurement history could not be loaded.</p><button onClick={()=>{setLoadError(false);retry(n=>n+1)}}>Retry measurements</button></>:history===null?<p role="status">Loading measurement history…</p>:<>
   <ImportRoofProposal disabled={busy} onUse={(raw,proposal)=>{if(inputs.some(p=>p.vertices.trim())&&!window.confirm('Replace this roof draft with the imported source frame? Saved revisions remain unchanged.'))return;setInputs(proposal.planes.map(p=>({vertices:p.vertices.map(v=>v.x+','+v.y).join('\n'),pitch:String(p.pitchCentidegrees!/100),fall:String(p.fallAzimuthCentidegrees!/100),anchor:String(p.anchorHeightMm)})));setSelected(0);setImageEvidenceId(undefined);setProposalJson(raw);setAiOutline(undefined);setMessage('')}}/>
   <ImageTrace runRoofAi={runRoofAi} jobId={jobId} activeEvidenceId={imageEvidenceId} disabled={busy} onUse={(id,vertices,ai)=>{const text=vertices.map(p=>p.x+','+p.y).join('\n');if(id!==imageEvidenceId){if(inputs.some(p=>p.vertices.trim())&&!window.confirm('Replace the current roof draft with this image-frame plane? Saved revisions remain unchanged.'))return;setInputs([{...blank(),vertices:text}]);setSelected(0);setImageEvidenceId(id);setProposalJson(undefined)}else change({vertices:text});setAiOutline(ai);setMessage('')}}/>
   {(imageEvidenceId||proposalJson)&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm('Start a new manual local frame? Saved revisions remain unchanged.')){setImageEvidenceId(undefined);setProposalJson(undefined);setAiOutline(undefined);setInputs([blank()]);setSelected(0);setMessage('')}}}>Start new manual roof frame</button>}
   <fieldset disabled={busy}>
    <div className="actions plane-tabs">{inputs.map((_,i)=><button type="button" key={i} aria-pressed={selected===i} onClick={()=>setSelected(i)}>Plane {i+1}</button>)}<button type="button" disabled={inputs.length>=20} onClick={()=>{setSelected(inputs.length);setInputs([...inputs,blank()]);setMessage('')}}>Add roof plane</button>{inputs.length>1&&<button type="button" onClick={()=>{if(window.confirm('Remove this plane from the draft?')){setInputs(inputs.filter((_,i)=>i!==selected));setSelected(0);setMessage('')}}}>Remove selected plane</button>}</div>
    <div className="field"><label htmlFor="plane-vertices">Plane vertices (mm)</label><textarea id="plane-vertices" rows={6} placeholder={'0,0\n10000,0\n10000,5000\n0,5000'} value={current.vertices} onChange={e=>change({vertices:e.target.value})}/></div>
    <div className="field"><label htmlFor="plane-pitch">Pitch (degrees)</label><input id="plane-pitch" inputMode="decimal" placeholder="Unknown" value={current.pitch} onChange={e=>change({pitch:e.target.value})}/></div>
    <PitchConverter key={selected} pitch={current.pitch} onApply={pitch=>change({pitch})}/>
    <details><summary>Optional 3D plane inputs</summary><p>Enter fall direction clockwise from local +Y (north = 0°, east = 90°), and the elevation of the first vertex relative to one shared roof datum. Supply both for every plane and known pitch to construct the 3D model.</p><div className="field"><label htmlFor="plane-fall">Fall direction (degrees)</label><input id="plane-fall" inputMode="decimal" value={current.fall} onChange={e=>change({fall:e.target.value})}/></div><div className="field"><label htmlFor="plane-anchor">First vertex elevation (mm)</label><input id="plane-anchor" inputMode="numeric" value={current.anchor} onChange={e=>change({anchor:e.target.value})}/></div></details>
    {validation&&<p role="alert">Cannot save draft — {validation}</p>}
    {result&&planes&&<><Drawing planes={planes} totals={result} selected={selected}/><dl className="roof-results"><div><dt>Projected plan area</dt><dd>{fmt(result.planAreaMm2)}</dd></div><div><dt>Sloped surface area</dt><dd>{result.surfaceAreaMm2===null?'Pitch required for all planes':fmt(result.surfaceAreaMm2)}</dd></div><div><dt>Exterior plan perimeter</dt><dd>{(result.exteriorPerimeterMm/1000).toFixed(3)} m</dd></div><div><dt>Shared plan edges</dt><dd>{(result.sharedEdgeLengthMm/1000).toFixed(3)} m</dd></div></dl><details><summary>Selected plane edge lengths</summary><ol>{result.measurements[selected]?.edgeLengthsMm.map((length,i)=><li key={i}>{length} mm</li>)}</ol></details></>}
    {result&&planes&&<GeometryReview key={JSON.stringify([selected,current,imageEvidenceId])} index={selected} plane={planes[selected]!} measurement={result.measurements[selected]!} source={imageEvidenceId?'Image '+imageEvidenceId:proposalJson?'Imported model':'Manual field entry'}/>}
    {result&&(model3d?<Roof3dPreview model={model3d}/>:<p className="muted">3D preview requires known pitch, fall direction and first-vertex elevation for every plane.</p>)}
    <p role="status">{message||(dirty?'Unsaved measurement changes':'')}</p>{error&&<p role="alert">{error}</p>}
    <div className="actions"><button disabled={!dirty} onClick={()=>{restore(latest);setMessage('');setError('')}}>Discard measurement edits</button><button className="primary" disabled={freshness!=='current'||!dirty||!result} onClick={()=>void save()}>Save measurement draft</button></div>
    {history.length>0&&<><h3>Measurement history</h3><ul>{history.map(row=><li key={row.id}>Revision {row.revision} · {fmt(row.roofTotals?.planAreaMm2??row.measurement.planAreaMm2)} plan area {row.id!==latest?.id&&<button onClick={()=>{if(!dirty||window.confirm('Replace unsaved edits with previous revision?')){restore(row);setMessage('Previous revision loaded for editing; save creates a new revision.')}}}>Restore revision {row.revision}</button>}</li>)}</ul></>}
   </fieldset>
   <p className="muted">Not for manufacture. Use Sync jobs in a connected workspace to transfer saved geometry. Automatic draft edge classification and stock layout require complete 3D geometry.</p>
  </>}
  {latest&&<MeasurementRelease onRelease={setRelease} key={latest.id} roof={latest} dirty={dirty||busy||freshness!=='current'}/>}
  <AutomaticTakeoff releaseId={release?.roof.id===latest?.id?release?.id:undefined} jobId={jobId} measurement={latest} geometryDirty={dirty||busy||freshness!=='current'}/>
  <DraftTakeoff/>
 </section>
}
