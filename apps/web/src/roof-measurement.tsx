import {SavedPlaneDecision} from './saved-plane-decision'
import {AiPitchSuggestion} from './ai-pitch-suggestion'
import {proposalDraftPlanes} from '../../../packages/jobs/ai-pitch-suggestion.ts'
import {roofFeatureView} from '../../../packages/jobs/roof-feature-view.ts'
import {listRoofFeatures} from './job-store'
import type {RoofAnnotationView} from '../../../packages/jobs/roof-annotation-render.ts'
import type {MapCorner,MapImage} from '../../../packages/jobs/map-image-footprint.ts'
import {RoofFeatures} from './roof-features'
import {useManualRoofRecovery} from './manual-roof-recovery'
import type {ManualPlaneInput} from './manual-roof-recovery'
import type {FieldReview,FieldCheckInput} from '../../../packages/jobs/geometry-review.ts'
import {MeasurementRelease} from './measurement-release'
import {GeometryReview} from './geometry-review'
import {PitchConverter} from './pitch-converter'
import {PitchEvidenceReview} from './pitch-evidence-review'
import {useEffect,useState,useRef,useMemo} from 'react'
import {parseVertices,parsePitch,rectangleVertices} from '../../../packages/jobs/roof-geometry.ts'
import type {PointMm,RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import {measureRoof} from '../../../packages/jobs/roof-model.ts'
import type {RoofPlane,RoofTotals} from '../../../packages/jobs/roof-model.ts'
import {listRoofMeasurements,saveRoofMeasurement,roofChangeChannel,listImageEvidence,readFieldReview,saveFieldCheck,fieldCheckChannel} from './job-store'
import {RoofPlanExport} from './roof-plan-export'
import {RoofTopologyControls} from './roof-topology-controls'
import {RoofPerimeterReview,usePerimeterReview} from './roof-perimeter-review'
import {replayTopology,revisionPlanes,sameTopologyGeometry} from '../../../packages/jobs/roof-topology.ts'
import type {TopologyOperation} from '../../../packages/jobs/roof-topology.ts'
import {RoofPlanEditor} from './roof-plan-editor'
import {parseRoofOutlineRun} from '../../../packages/jobs/ai-outline.ts'
import {measurePlane} from '../../../packages/jobs/roof-geometry.ts'
import {DraftTakeoff} from './draft-takeoff'
import {AutomaticTakeoff} from './automatic-takeoff'
import {ImportRoofProposal} from './import-roof-proposal'
import {parseModelProposal} from '../../../packages/jobs/roof-proposal.ts'
import {buildRoof3d,parseFall,parseAnchor} from '../../../packages/jobs/roof-3d.ts'
import type {Roof3d} from '../../../packages/jobs/roof-3d.ts'
import {Roof3dPreview} from './roof-3d-preview'
import {ImageTrace} from './image-trace'
import {imageUseStatus} from '../../../packages/jobs/image-trace.ts'
import type {HostedOutline} from '../../../packages/jobs/hosted-outline.ts'
import type {AiOutlineReference} from '../../../packages/jobs/ai-outline.ts'
const fmt=(value:number)=> (value/1000000).toFixed(2)+' m²'
type Input=ManualPlaneInput
const blank=():Input=>({vertices:'',pitch:'',fall:'',anchor:''})
const fromRow=(row?:RoofMeasurementRevision):Input[]=>row?(row.planes??[{vertices:row.vertices,pitchCentidegrees:row.pitchCentidegrees}]).map(fromPlane):[blank()]
type SourceRevision={id:string;revision:number}
type Draft={inputs:Input[];selected:number;baseRevision?:SourceRevision;operations?:TopologyOperation[];imageEvidenceId?:string;proposalJson?:string;aiOutline?:AiOutlineReference}
const verticesText=(points:PointMm[])=>points.map(p=>p.x+','+p.y).join('\n')
const fromPlane=(p:RoofPlane):Input=>({vertices:verticesText(p.vertices),pitch:p.pitchCentidegrees===null?'':String(p.pitchCentidegrees/100),fall:p.fallAzimuthCentidegrees===undefined?'':String(p.fallAzimuthCentidegrees/100),anchor:p.anchorHeightMm===undefined?'':String(p.anchorHeightMm)})
import type {Release} from '../../../packages/jobs/measurement-release.ts'
function jumpToJobStage(id:string){
 const target=document.getElementById(id)
 if(!target)return
 for(let el:HTMLElement|null=target;el;el=el.parentElement)if(el instanceof HTMLDetailsElement)el.open=true
 const focus=target instanceof HTMLDetailsElement?target.querySelector('summary'):target
 focus?.focus({preventScroll:true})
 focus?.scrollIntoView({block:'start'})
}
export function RoofMeasurement({jobId,onDirty,runRoofAi,capture,sampleLocationId,mapCapture,mapPoint,onMapImage,online=true}:{mapPoint?:MapCorner;onMapImage?:(image:MapImage|undefined)=>void;mapCapture?:boolean;sampleLocationId?:string;capture?:'image'|'manual';online?:boolean;jobId:string;onDirty:(dirty:boolean)=>void;runRoofAi?:HostedOutline}){
 const [traceDirty,setTraceDirty]=useState(false)
 const [rectangle,setRectangle]=useState({width:'',run:'',pitch:''})
 const [rectangleError,setRectangleError]=useState('')

 const [release,setRelease]=useState<Release>()
 const [history,setHistory]=useState<RoofMeasurementRevision[]|null>(null)
 const [inputs,setInputs]=useState<Input[]>([blank()])
 const [selected,setSelected]=useState(0)
 const [pitchImage,setPitchImage]=useState<{id:string;jobId:string;sha256:string;micrometresPerPixel:number}>()
 const [imageEvidenceId,setImageEvidenceId]=useState<string|undefined>(undefined)
 const [proposalJson,setProposalJson]=useState<string|undefined>(undefined)
 const [aiOutline,setAiOutline]=useState<AiOutlineReference|undefined>(undefined)
 const [editorReset,setEditorReset]=useState(0)
 const [gestureActive,setGestureActive]=useState(false)
 const [baseRevision,setBaseRevision]=useState<SourceRevision>()
 const [operations,setOperations]=useState<TopologyOperation[]>([])
 const [undoStack,setUndoStack]=useState<Draft[]>([])
 const [originalOutline,setOriginalOutline]=useState<{reference:AiOutlineReference;id:string;vertices:PointMm[]}>()
 const [error,setError]=useState(''),[message,setMessage]=useState('')
 const [busy,setBusy]=useState(false),[loadError,setLoadError]=useState(false),[attempt,retry]=useState(0)
 const running=useRef(false),latest=history?.[0],current=inputs[selected]??inputs[0]!
 const [featureEpoch,setFeatureEpoch]=useState(0)
 const [featureView,setFeatureView]=useState<{id:string;view:RoofAnnotationView;epoch:number}>()
 useEffect(()=>{
  if(!latest)return
  const row=latest
  let active=true,generation=0
  const refresh=()=>{
   const n=++generation
   void listRoofFeatures(jobId).then(rows=>roofFeatureView(row,rows)).then(view=>{
    if(active&&n===generation)setFeatureView({id:row.id,view,epoch:featureEpoch})
   },()=>{if(active&&n===generation)setFeatureView(undefined)})
  }
  window.addEventListener('focus',refresh)
  refresh()
  return()=>{active=false;window.removeEventListener('focus',refresh)}
 },[jobId,latest?.id,featureEpoch])
 const recovery=useManualRoofRecovery(jobId)
 const recoveryBase=latest?latest.id+':'+latest.revision:null
 const manualBase=!latest||(latest.source==='manual-field'&&!latest.imageEvidenceId&&!latest.proposalJson&&!latest.aiOutline)

 const [reviewChecks,setReviewChecks]=useState<{roofId:string;review?:FieldReview}>()
 const [refreshChecks,setRefreshChecks]=useState(0)
 const fieldReview=reviewChecks?.roofId===latest?.id?reviewChecks?.review:undefined
 const checks=fieldReview?.checks
 useEffect(()=>{
  if(!latest)return
  const roof=latest,roofId=roof.id
  let generation=0
  const refresh=()=>{
   const n=++generation
   void readFieldReview(roof).then(review=>{
    if(n===generation)setReviewChecks(prev=>prev?.roofId===roofId&&JSON.stringify(prev.review)===JSON.stringify(review)?prev:{roofId,review})
   },()=>{if(n===generation)setReviewChecks({roofId})})
  }
  let channel:BroadcastChannel|undefined
  try{channel=new BroadcastChannel(fieldCheckChannel);channel.onmessage=refresh}catch{/* focus fallback */}
  window.addEventListener('focus',refresh)
  refresh()
  return()=>{generation++;channel?.close();window.removeEventListener('focus',refresh)}
 },[latest?.id,refreshChecks])
 async function recordFieldCheck(input:FieldCheckInput){
  if(!latest||dirty||freshness!=='current')throw Error('Save the current measurement before saving a field check.')
  await saveFieldCheck(latest,input)
  setRefreshChecks(n=>n+1)
 }
 const dirty=history!==null&&(JSON.stringify(inputs)!==JSON.stringify(fromRow(latest))||imageEvidenceId!==latest?.imageEvidenceId||proposalJson!==latest?.proposalJson||JSON.stringify(aiOutline)!==JSON.stringify(latest?.aiOutline)||operations.length>0)
 function snapshot():Draft{return {inputs,selected,imageEvidenceId,proposalJson,aiOutline,baseRevision,operations}}
 function apply(draft:Draft){setInputs(draft.inputs);setSelected(draft.selected);setImageEvidenceId(draft.imageEvidenceId);setProposalJson(draft.proposalJson);setAiOutline(draft.aiOutline);setBaseRevision(draft.baseRevision);setOperations(draft.operations??[])}
 function updateRecovery(draft:Draft){
  if(history===null||freshness!=='current')return
  if(!manualBase||draft.imageEvidenceId||draft.proposalJson||draft.aiOutline||draft.operations?.length||
     draft.baseRevision?.id!==latest?.id||JSON.stringify(draft.inputs)===JSON.stringify(fromRow(latest))){
   recovery.clear();return
  }
  recovery.stash(recoveryBase,draft.inputs)
 }
 function record(draft:Draft){setUndoStack(stack=>[...stack.slice(-49),snapshot()]);apply(draft);updateRecovery(draft);setError('');setMessage('')}
 async function restoreUnfinished(){
  if(!manualBase||!recovery.offer||recovery.offer.base!==recoveryBase||dirty||traceDirty||rectangleDirty||
     freshness!=='current'||gestureActive||running.current)return
  running.current=true;setBusy(true);setError('')
  try{
   const rows=await listRoofMeasurements(jobId)
   const current=rows[0]?rows[0].id+':'+rows[0].revision:null
   if(current!==recoveryBase){setFreshness('stale');return}
   const kept=recovery.take(recoveryBase)
   if(kept){apply({inputs:kept,selected:0,baseRevision:latest?{id:latest.id,revision:latest.revision}:undefined});setEditorReset(n=>n+1);setMessage('Unfinished manual roof restored for review. It has not been saved.')}
  }catch{setError('Could not verify the saved roof. The unfinished copy was kept.')}
  finally{running.current=false;setBusy(false)}
 }
 function restore(row?:RoofMeasurementRevision,keepUndo=false){setEditorReset(n=>n+1);const draft={inputs:fromRow(row),selected:0,baseRevision:row?{id:row.id,revision:row.revision}:undefined,imageEvidenceId:row?.imageEvidenceId,proposalJson:row?.proposalJson,aiOutline:row?.aiOutline};if(keepUndo)record(draft);else{apply(draft);setUndoStack([])}}
 useEffect(()=>{
  let active=true
  if(imageEvidenceId)listImageEvidence(jobId).then(rows=>{
   if(!active)return
   const evidence=rows.find(r=>r.id===imageEvidenceId)
   if(!evidence)return
   if(imageUseStatus(evidence).local)setPitchImage({jobId,id:evidence.id,sha256:evidence.sha256,micrometresPerPixel:evidence.micrometresPerPixel})
   if(!aiOutline)return
   try{const candidate=parseRoofOutlineRun(aiOutline.runJson,evidence).candidates[aiOutline.candidateIndex];if(candidate)setOriginalOutline({reference:aiOutline,id:imageEvidenceId,vertices:candidate.vertices})}catch{/* Original cannot be reconstructed; retain recorded reference. */}
  },()=>{/* Original reference is retained even if evidence cannot be read. */})
  return()=>{active=false}
 },[jobId,imageEvidenceId,aiOutline])
 const boundPitchImage=pitchImage?.id===imageEvidenceId&&pitchImage?.jobId===jobId?pitchImage:undefined
 const outline=originalOutline?.reference===aiOutline&&originalOutline?.id===imageEvidenceId?originalOutline:undefined
 const proposal=useMemo(()=>proposalJson?parseModelProposal(proposalJson):undefined,[proposalJson])
 const sourceInput=useMemo(()=>(proposal?proposalDraftPlanes(proposal).map(fromPlane):undefined)??(outline?[{...blank(),vertices:verticesText(outline.vertices)}]:undefined),[proposal,outline])
 const aiSource=!!aiOutline||proposal?.evidence.sourceKind==='ai-derived'
 const comparable=(rows:Input[])=>rows.map(p=>({vertices:parseVertices(p.vertices),pitch:parsePitch(p.pitch),fall:parseFall(p.fall),anchor:parseAnchor(p.anchor)}))
 let matchesSource=false
 try{matchesSource=!!sourceInput&&JSON.stringify(comparable(inputs))===JSON.stringify(comparable(sourceInput))}catch{/* Incomplete coordinate or measurement draft is a correction. */}
 const sourceLabel=aiSource?(!sourceInput?'AI-linked draft · original comparison unavailable':matchesSource?'AI-proposed geometry · draft':'Manual correction of AI proposal · draft'):proposal?'Imported geometry · draft':imageEvidenceId?'Manual image trace · draft':'Manual geometry · draft'
 const editorRows=inputs.map(p=>{try{const points=p.vertices.trim()?parseVertices(p.vertices):[];return points.every(v=>Number.isSafeInteger(v.x)&&Number.isSafeInteger(v.y)&&Math.abs(v.x)<=1000000&&Math.abs(v.y)<=1000000)?points:null}catch{return null}})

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
 const canUseRectangle=history!==null&&!latest&&!dirty&&!busy&&!gestureActive
 const rectangleDirty=canUseRectangle&&Object.values(rectangle).some(v=>v.trim())
 useEffect(()=>{onDirty(dirty||traceDirty||busy||gestureActive||rectangleDirty);return()=>onDirty(false)},[dirty,traceDirty,busy,gestureActive,rectangleDirty,onDirty])
 useEffect(()=>{if(!dirty&&!traceDirty&&!busy&&!gestureActive&&!rectangleDirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty,traceDirty,busy,gestureActive,rectangleDirty])
 let planes:RoofPlane[]|null=null,result:RoofTotals|null=null,model3d:Roof3d|null=null,validation=''
 if(inputs.some(p=>p.vertices.trim())){
  try{planes=inputs.map((p,i)=>{try{return {vertices:parseVertices(p.vertices),pitchCentidegrees:parsePitch(p.pitch),fallAzimuthCentidegrees:parseFall(p.fall),anchorHeightMm:parseAnchor(p.anchor)}}catch(cause){throw Error('Plane '+(i+1)+': '+(cause instanceof Error?cause.message:'Invalid input'))}});result=measureRoof(planes);model3d=buildRoof3d(planes,result)}
  catch(cause){result=null;model3d=null;validation=cause instanceof Error?cause.message:'Invalid measurement.'}
 }
 const localPerimeterEnabled=!mapCapture&&!imageEvidenceId&&!proposalJson
 const perimeterReview=usePerimeterReview(result?planes:null,localPerimeterEnabled)
 const topologyBase=history?.find(row=>row.id===baseRevision?.id)
 let topologyMatches=false
 try{topologyMatches=!!topologyBase&&!!planes&&sameTopologyGeometry(planes,replayTopology(revisionPlanes(topologyBase),operations))}catch{/* Undo to the recorded topology chain. */}
 const topologyBlocked=operations.length>0&&!topologyMatches
 function change(patch:Partial<Input>){record({...snapshot(),inputs:inputs.map((p,i)=>i===selected?{...p,...patch}:p)})}
 const validated=!dirty&&!gestureActive&&!!latest&&release?.roof.id===latest.id&&!!checks&&JSON.stringify(checks)===JSON.stringify(release.review.fieldChecks??[])&&freshness==='current'
 const comparison=dirty?latest:history?.[1]
 const comparisonInputs=fromRow(comparison)
 const changedPlanes=comparison?inputs.flatMap((p,i)=>{const old=comparisonInputs[i];return !old?['Plane '+(i+1)+' added']:[...(p.vertices!==old.vertices?['Plane '+(i+1)+' vertices changed']:[]),...(p.pitch!==old.pitch?['Plane '+(i+1)+' pitch '+(old.pitch||'unknown')+' → '+(p.pitch||'unknown')+'°']:[]),...(p.fall!==old.fall||p.anchor!==old.anchor?['Plane '+(i+1)+' 3D inputs changed']:[])]}):[]
 const baseline= comparison?(comparison.roofTotals??{planAreaMm2:comparison.measurement.planAreaMm2,surfaceAreaMm2:comparison.measurement.surfaceAreaMm2}):undefined
 const sourceArea=useMemo(()=>sourceInput?sourceInput.reduce((sum,p)=>sum+measurePlane(parseVertices(p.vertices),null).planAreaMm2,0):undefined,[sourceInput])
 function useRectangle(){
  if(!canUseRectangle)return
  try{
   const vertices=rectangleVertices(rectangle.width,rectangle.run)
   const pitch=parsePitch(rectangle.pitch)
   record({...snapshot(),selected:0,inputs:[{vertices:verticesText(vertices),pitch:pitch===null?'':String(pitch/100),fall:'180',anchor:'0'}]})
   setRectangle({width:'',run:'',pitch:''});setRectangleError('')
   setMessage('Rectangle entered. Check the dimensions and save the measurement draft.')
  }catch(cause){setRectangleError(cause instanceof Error?cause.message:'Invalid rectangle.')}
 }
 async function save(){
  if(topologyBlocked||perimeterReview.blocks||gestureActive||freshness!=='current'||!planes||!result||!history||running.current)return
  running.current=true;setBusy(true);setError('');setMessage('')
  try{const next=await saveRoofMeasurement(jobId,latest?.revision??0,planes,imageEvidenceId,proposalJson,aiOutline,operations.length&&baseRevision?{sourceRevisionId:baseRevision.id,sourceRevision:baseRevision.revision,operations}:undefined);recovery.clear();setHistory([next,...history]);restore(next);setMessage('Measurement revision '+next.revision+' saved on this device')}
  catch(cause){setError(cause instanceof Error?cause.message:'Measurement could not be saved.')}
  finally{running.current=false;setBusy(false)}
 }
 return <section className="panel detail roof-measurement">
  <h2>Roof measurement</h2>
  {!mapCapture&&<nav aria-label="Job workflow" className="job-stages">
   <button type="button" onClick={()=>jumpToJobStage('plane-vertices')}>Go to measurement</button>
   <button type="button" disabled={!latest} onClick={()=>jumpToJobStage('job-stage-materials')}>Go to materials</button>
   <button type="button" disabled={!latest} onClick={()=>jumpToJobStage('job-stage-estimate')}>Go to estimate</button>
   <button type="button" disabled={!latest} onClick={()=>jumpToJobStage('job-stage-commercial')}>Go to quote &amp; invoice</button>
  </nav>}
  {!mapCapture&&!latest&&<p className="muted">Save a roof measurement draft to open materials, estimates and commercial records.</p>}
  {freshness!=='current'&&<p role="alert">{freshness==='stale'?'A newer roof revision is saved.':'Could not verify the latest roof revision.'} This view retains your edits. Reopen the job before using the takeoff, estimate or quote.</p>}
  <p className="storage-status">{proposalJson?'Imported 3D geometry · '+proposal!.evidence.sourceName+' · Editable proposal':imageEvidenceId?(aiOutline?'Calibrated image geometry · AI-assisted draft':'Calibrated image geometry · Local image frame'):'Manual field input · Local millimetres'} · {validated?'Local review recorded':'Draft only'}</p>
  <p>Enter each plane's horizontal plan vertices in boundary order, using one common local X, Y reference for the entire roof. Split shared edges at matching vertices. Do not repeat the closing vertex. Enter known pitch separately for each plane.</p>
  {loadError?<><p role="alert">Measurement history could not be loaded.</p><button onClick={()=>{setLoadError(false);retry(n=>n+1)}}>Retry measurements</button></>:history===null?<p role="status">Loading measurement history…</p>:<>
   <p className="storage-status">{validated?'Validated locally for estimating · revision '+latest!.revision:sourceLabel}</p>
   {canUseRectangle&&<details><summary>Quick rectangular roof plane</summary>
    <p>For one measured rectangular plane. Enter the width along the eave and the horizontal run, not the length along the slope. Leave pitch blank if you haven’t measured it.</p>
    <p>The rectangle uses a local frame aligned to the fall, with the eave as a zero-height reference. These are drawing coordinates, not a site bearing or surveyed height.</p>
    {([['width','Width along the eave (mm)'],['run','Horizontal run from high edge to eave (mm)'],['pitch','Measured pitch (degrees)']] as const).map(([key,label])=><label key={key}>{label}<input inputMode={key==='pitch'?'decimal':'numeric'} value={rectangle[key]} onChange={e=>{setRectangle({...rectangle,[key]:e.target.value});setRectangleError('')}}/></label>)}
    <button type="button" onClick={useRectangle}>Use rectangle</button>
    {rectangleError&&<p role="alert">{rectangleError}</p>}
   </details>}
   <ImportRoofProposal disabled={busy||gestureActive} onUse={(raw,proposal)=>{if(inputs.some(p=>p.vertices.trim())&&!window.confirm('Replace this roof draft with the imported source frame? Saved revisions remain unchanged.'))return;record({inputs:proposalDraftPlanes(proposal).map(fromPlane),selected:0,proposalJson:raw})}}/>
   {capture==='manual'&&<a href="#plane-vertices">Skip to manual roof coordinates</a>}
   <ImageTrace mapPoint={mapPoint} onMapImage={onMapImage} startOpen={capture==='image'} sampleLocationId={sampleLocationId} online={online} onDirty={setTraceDirty} runRoofAi={runRoofAi} jobId={jobId} activeEvidenceId={imageEvidenceId} disabled={busy||gestureActive} onUse={(id,vertices,ai)=>{const text=verticesText(vertices);if(id!==imageEvidenceId){if(inputs.some(p=>p.vertices.trim())&&!window.confirm('Replace the current roof draft with this image-frame plane? Saved revisions remain unchanged.'))return false;record({inputs:[{...blank(),vertices:text}],selected:0,imageEvidenceId:id,aiOutline:ai})}else if(ai&&JSON.stringify(ai)!==JSON.stringify(aiOutline)){if(inputs.some(p=>p.vertices.trim())&&!window.confirm('Replace this draft with the newly reviewed AI candidate? Pitch and 3D inputs will be cleared.'))return false;record({inputs:[{...blank(),vertices:text}],selected:0,imageEvidenceId:id,aiOutline:ai})}else {record({...snapshot(),inputs:inputs.map((p,i)=>i===selected?{...p,vertices:text}:p),aiOutline:ai??aiOutline})}return true}}/>
   {(imageEvidenceId||proposalJson)&&<button type="button" disabled={busy||gestureActive} onClick={()=>{if(window.confirm('Start a new manual local frame? Saved revisions remain unchanged.'))record({inputs:[blank()],selected:0})}}>Start new manual roof frame</button>}
   {sourceInput&&<div><p>Original {aiSource?'AI proposal':'imported model'} retained separately. {sourceArea!==undefined&&'Original plan area '+fmt(sourceArea)+'.'} {result&&sourceArea!==undefined&&'Current minus original: '+fmt(result.planAreaMm2-sourceArea)+'.'}</p><button type="button" disabled={busy||gestureActive||matchesSource} onClick={()=>{if(window.confirm('Restore the untouched source as a new draft? Recorded revisions and evidence remain unchanged.'))record({...snapshot(),inputs:sourceInput,selected:0,operations:[]})}}>Restore original proposal as draft</button></div>}
   <fieldset disabled={busy||gestureActive}>
    <div className="actions plane-tabs">{inputs.map((_,i)=><button type="button" key={i} aria-pressed={selected===i} onClick={()=>setSelected(i)}>Plane {i+1}</button>)}<button type="button" disabled={inputs.length>=20} onClick={()=>{record({...snapshot(),selected:inputs.length,inputs:[...inputs,blank()]})}}>Add roof plane</button>{inputs.length>1&&<button type="button" onClick={()=>{if(window.confirm('Remove this plane from the draft?')){record({...snapshot(),inputs:inputs.filter((_,i)=>i!==selected),selected:0})}}}>Remove selected plane</button>}</div>
    <RoofPlanEditor key={'plan:'+selected+':'+editorReset} rows={editorRows} selected={selected} onSelect={setSelected} onChange={vertices=>change({vertices:verticesText(vertices)})} totals={result} invalid={!!validation} disabled={busy} original={sourceInput?.map(p=>parseVertices(p.vertices))} pitch={current.pitch} onGesture={setGestureActive} annotations={latest&&featureView?.id===latest.id&&featureView.epoch===featureEpoch?{roof:latest,view:featureView.view}:undefined}/>
    {localPerimeterEnabled&&<RoofPerimeterReview review={perimeterReview}/>}
    <RoofTopologyControls key={'topology:'+selected+':'+editorReset} planes={result?planes:null} selected={selected} canEdit={!!baseRevision&&freshness==='current'} onApply={(next,operation)=>{
     if(!topologyMatches)throw Error('Save other geometry corrections first, or undo them before continuing topology edits.')
     if(!baseRevision||operations.length>=50)throw Error('Save this draft before making more topology operations.')
     const selection=operation.kind==='merge'&&operation.planes[1]<operation.planes[0]?selected-1:selected
     record({...snapshot(),inputs:next.map(fromPlane),selected:selection,operations:[...operations,operation]})
     setEditorReset(n=>n+1)
    }}/>
    {topologyBlocked&&<p role="alert">Undo other geometry changes before saving this topology correction, or discard and save them separately.</p>}
    {operations.length>0&&<p className="storage-status">Pending topology operations: {operations.map(op=>op.kind).join(', ')} · source revision {baseRevision?.revision}. Save records these operations.</p>}
    <div className="field"><label htmlFor="plane-vertices">Plane vertices (mm)</label><textarea id="plane-vertices" rows={6} placeholder={'0,0\n10000,0\n10000,5000\n0,5000'} value={current.vertices} onChange={e=>change({vertices:e.target.value})}/></div>
    <div className="field"><label htmlFor="plane-pitch">Pitch (degrees)</label><input id="plane-pitch" inputMode="decimal" placeholder="Unknown" value={current.pitch} onChange={e=>change({pitch:e.target.value})}/></div>
    <PitchConverter key={'pitch:'+selected} pitch={current.pitch} onApply={pitch=>change({pitch})}/>
    <AiPitchSuggestion key={'ai-pitch:'+JSON.stringify([jobId,selected,current.vertices,editorReset,imageEvidenceId,boundPitchImage?.sha256])} vertices={current.vertices} source={proposal} jobId={jobId} planeNumber={selected+1} image={boundPitchImage} imagePending={!!imageEvidenceId&&!boundPitchImage}/>
    <PitchEvidenceReview key={'verified-pitch:'+JSON.stringify([jobId,selected,current.vertices,editorReset])} planeNumber={selected+1} vertices={current.vertices} disabled={busy} existingPitch={current.pitch} onApply={pitch=>change({pitch})}/>
    <details><summary>Optional 3D plane inputs</summary><p>Enter fall direction clockwise from local +Y (north = 0°, east = 90°), and the elevation of the first vertex relative to one shared roof datum. Supply both for every plane and known pitch to construct the 3D model. If a correction changes the first vertex, recheck its measured elevation and the fall direction.</p><div className="field"><label htmlFor="plane-fall">Fall direction (degrees)</label><input id="plane-fall" inputMode="decimal" value={current.fall} onChange={e=>change({fall:e.target.value})}/></div><div className="field"><label htmlFor="plane-anchor">First vertex elevation (mm)</label><input id="plane-anchor" inputMode="numeric" value={current.anchor} onChange={e=>change({anchor:e.target.value})}/></div></details>
    {recovery.offer&&<section aria-label="Unfinished manual roof">
     <p role="status">{manualBase&&recovery.offer.base===recoveryBase&&freshness==='current'?'An unfinished manual roof is available on this browser. Review it before saving.':'An unfinished manual roof belongs to a different saved revision and cannot be applied here.'}</p>
     {dirty&&<p>Edits in this tab are not kept by browser recovery while another unfinished copy is waiting.</p>}
     {manualBase&&recovery.offer.base===recoveryBase&&freshness==='current'&&<button type="button" disabled={dirty||traceDirty||rectangleDirty} onClick={()=>void restoreUnfinished()}>Restore unfinished manual roof</button>}
     <button type="button" onClick={recovery.discardOffer}>Discard unfinished manual roof copy</button>
    </section>}
    {recovery.retained&&!recovery.unavailable&&<p className="muted">Unfinished manual roof inputs kept in this browser only.</p>}
    {recovery.unavailable&&<p role="status">Browser recovery is unavailable for these roof inputs. Save before leaving.</p>}
    {validation&&<p role="alert">Cannot save draft — {validation}</p>}
    {!result&&!validation&&<p>Save blocked: enter at least three boundary vertices for each plane.</p>}
    {result&&!dirty&&<p>No unsaved measurement changes.</p>}
    {result&&planes&&<><dl className="roof-results"><div><dt>Projected plan area</dt><dd>{fmt(result.planAreaMm2)}</dd></div><div><dt>Sloped surface area</dt><dd>{result.surfaceAreaMm2===null?'Pitch required for all planes':fmt(result.surfaceAreaMm2)}</dd></div><div><dt>Exterior plan perimeter</dt><dd>{(result.exteriorPerimeterMm/1000).toFixed(3)} m</dd></div><div><dt>Shared plan edges</dt><dd>{(result.sharedEdgeLengthMm/1000).toFixed(3)} m</dd></div></dl><details><summary>Selected plane edge lengths</summary><ol>{result.measurements[selected]?.edgeLengthsMm.map((length,i)=><li key={i}>{length} mm</li>)}</ol></details></>}
    {result&&baseline&&<p className="storage-status">Compared with revision {comparison!.revision}: plan change {fmt(result.planAreaMm2-baseline.planAreaMm2)} · surface change {result.surfaceAreaMm2===null||baseline.surfaceAreaMm2===null?'unavailable without known pitch':fmt(result.surfaceAreaMm2-baseline.surfaceAreaMm2)}. {dirty?'Save creates a new draft revision.':'Saved as a separate revision.'} Older linked takeoffs and estimates require recalculation after a correction; existing quotes remain unchanged. {changedPlanes.join(' · ')} {comparison&&comparisonInputs.length>inputs.length&&'Plane(s) removed.'}</p>}
    {result&&planes&&<GeometryReview key={JSON.stringify([latest?.id,selected,current,imageEvidenceId])} index={selected} plane={planes[selected]!} measurement={result.measurements[selected]!} source={(validated?'Manual field geometry':sourceLabel)+' · '+(imageEvidenceId?'Image '+imageEvidenceId:proposalJson?'Imported model':'Manual field entry')} previous={comparison?(comparison.roofTotals?.measurements[selected]??(selected===0?comparison.measurement:undefined)):undefined} previousRevision={comparison?.revision} validated={validated} checks={checks} onSave={!latest||dirty||freshness!=='current'?undefined:recordFieldCheck}/>}
    {result&&(model3d?<Roof3dPreview model={model3d}/>:<p className="muted">3D preview requires known pitch, fall direction and first-vertex elevation for every plane.</p>)}
    <p role="status">{message||(dirty?'Unsaved measurement changes':'')}</p>{error&&<p role="alert">{error}</p>}
    <div className="actions roof-editor-actions"><button type="button" disabled={!undoStack.length} onClick={()=>{const prior=undoStack.at(-1)!;apply(prior);updateRecovery(prior);setEditorReset(n=>n+1);setUndoStack(stack=>stack.slice(0,-1));setMessage('');setError('')}}>Undo roof edit</button><button disabled={!dirty} onClick={()=>{recovery.clear();restore(latest);setMessage('');setError('')}}>Discard measurement edits</button><button className="primary" disabled={freshness!=='current'||!dirty||!result||topologyBlocked||perimeterReview.blocks} onClick={()=>void save()}>Save measurement draft</button></div>
    {history.length>0&&<><h3>Measurement history</h3><ul>{history.map(row=><li key={row.id}>Revision {row.revision} · {fmt(row.roofTotals?.planAreaMm2??row.measurement.planAreaMm2)} plan area {row.topologyEdit&&<>· {row.topologyEdit.operations.map(op=>op.kind).join(', ')} from revision {row.topologyEdit.sourceRevision} </>}{row.id!==latest?.id&&<button onClick={()=>{if(!dirty||window.confirm('Replace unsaved edits with previous revision?')){restore(row,true);setMessage('Previous revision loaded for editing; save creates a new revision.')}}}>Restore revision {row.revision}</button>}</li>)}</ul></>}
   </fieldset>
   {latest&&selected<(latest.planes?.length??1)&&<SavedPlaneDecision key={latest.id+':'+selected} roof={latest} plane={selected} history={history} blocked={dirty||busy||gestureActive||freshness!=='current'}/>}
   {history.length>0&&<RoofPlanExport jobId={jobId} history={history} loadAnnotations={async row=>roofFeatureView(row,await listRoofFeatures(jobId))}/>}
   <p className="muted">Not for manufacture. Use Sync jobs in a connected workspace to transfer saved geometry. Automatic draft edge classification and stock layout require complete 3D geometry.</p>
  </>}
  {latest&&<RoofFeatures key={'features:'+latest.id} roof={latest} blocked={dirty||busy||gestureActive||freshness!=='current'} onSaved={()=>setFeatureEpoch(value=>value+1)}/>}
  {!mapCapture&&latest&&<MeasurementRelease onRelease={setRelease} key={latest.id} roof={latest} fieldReview={fieldReview} onRefresh={()=>setRefreshChecks(n=>n+1)} dirty={dirty||busy||gestureActive||freshness!=='current'}/>}
  {!mapCapture&&<><AutomaticTakeoff onEditPlane={(plane,input)=>{setSelected(plane);requestAnimationFrame(()=>jumpToJobStage("plane-"+input))}} releaseId={release?.roof.id===latest?.id?release?.id:undefined} jobId={jobId} measurement={latest} geometryDirty={dirty||busy||gestureActive||freshness!=='current'}/>
  <DraftTakeoff/></>}
 </section>
}
