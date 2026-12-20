import {classifyRoofTarget} from '../../../packages/jobs/roof-target.ts'
import {readMapImageFootprint,type MapCorner,type MapImage} from '../../../packages/jobs/map-image-footprint.ts'
import {reportFailure} from './diagnostics'
import {useEffect,useState,useRef} from 'react'
import type {FormEvent,MouseEvent} from 'react'
import {parseVertices} from '../../../packages/jobs/roof-geometry.ts'
import type {PointMm} from '../../../packages/jobs/roof-geometry.ts'
import {parseGroundScale,validateImageCalibration,parseImageCaptureMetadata,traceToLocalPlane,isFictionalMapSample,imageUseStatus,imageTraceFrame,hasImagePermissionDeadline} from '../../../packages/jobs/image-trace.ts'
import type {ImageEvidence} from '../../../packages/jobs/image-trace.ts'
import {listImageEvidence,saveImageEvidence} from './job-store'
import {parseRoofOutlineRun} from '../../../packages/jobs/ai-outline.ts'
import {matchNativeRoofEvidence,parsePilotFieldReference,compareNativeRoofPilot,verifyNativeRoofCapture} from '../../../packages/jobs/native-roof-pilot.ts'
import type {HostedOutline} from '../../../packages/jobs/hosted-outline.ts'
import {loadSampleRoof,type SampleId} from './sample-roof-imagery'
import type {AiOutlineReference} from '../../../packages/jobs/ai-outline.ts'

export function ImageTrace({jobId,activeEvidenceId,onUse,disabled,runRoofAi,startOpen,sampleLocationId,online=true,onDirty,mapPoint,onMapImage}:{mapPoint?:MapCorner;onMapImage?:(image:MapImage|undefined)=>void;sampleLocationId?:string;runRoofAi?:HostedOutline;jobId:string;activeEvidenceId?:string;startOpen?:boolean;online?:boolean;onDirty?:(dirty:boolean)=>void;onUse:(id:string,vertices:PointMm[],ai?:AiOutlineReference)=>boolean;disabled:boolean}){
 const [zoom,setZoom]=useState(1)
 const [sample,setSample]=useState<SampleId>('a'),[accepted,setAccepted]=useState(''),[retry,setRetry]=useState(0)
 const [providerId,setProviderId]=useState(''),[capturedOn,setCapturedOn]=useState(''),[accuracy,setAccuracy]=useState(''),[limitations,setLimitations]=useState('')
 const [externalAiUntil,setExternalAiUntil]=useState(''),[localUseUntil,setLocalUseUntil]=useState('')
 const [rightsCheckedAt,setRightsCheckedAt]=useState(Date.now)
 const [records,setRecords]=useState<ImageEvidence[]|null>(null),[selected,setSelected]=useState('')
 const [file,setFile]=useState<File|null>(null),[source,setSource]=useState(''),[licence,setLicence]=useState(''),[scale,setScale]=useState('')
 const [allowed,setAllowed]=useState(false),[aiAllowed,setAiAllowed]=useState(false),[busy,setBusy]=useState(false)
 const [message,setMessage]=useState(''),[error,setError]=useState(''),[trace,setTrace]=useState(''),[drawing,setDrawing]=useState(false),[imageUrl,setImageUrl]=useState<{frame:string;url:string}>()
 const [runJson,setRunJson]=useState(''),[aiReference,setAiReference]=useState<AiOutlineReference|undefined>(undefined)
 const [reviewedOutline,setReviewedOutline]=useState('')
 const [pilotMode,setPilotMode]=useState(false),[manifestJson,setManifestJson]=useState(''),[fieldJson,setFieldJson]=useState('')
 const [pilotError,setPilotError]=useState('')
 const [verifiedPilot,setVerifiedPilot]=useState<{key:string;capture:Awaited<ReturnType<typeof matchNativeRoofEvidence>>;reference:ReturnType<typeof parsePilotFieldReference>}>()

 const [cloudConsent,setCloudConsent]=useState(false),[aiBusy,setAiBusy]=useState(false)
 type Step={text:string;source?:AiOutlineReference}
 const [past,setPast]=useState<Step[]>([]),[future,setFuture]=useState<Step[]>([])
 const [vertex,setVertex]=useState(-1),[snap,setSnap]=useState(false)
 const record=records?.find(row=>row.id===selected)
 const frame=record?imageTraceFrame(record):''
 const [traceFrame,setTraceFrame]=useState('')
 const [unusableFrames,setUnusableFrames]=useState<Set<string>>(()=>new Set())
 const unusable=unusableFrames.has(frame)
 useEffect(()=>{
  if(!hasImagePermissionDeadline(record?.capture))return
  const refresh=()=>setRightsCheckedAt(Date.now())
  refresh()
  const id=setInterval(refresh,1000)
  window.addEventListener('focus',refresh)
  return()=>{clearInterval(id);window.removeEventListener('focus',refresh)}
 },[frame,record?.capture])
 const rights=record?imageUseStatus(record,Math.max(rightsCheckedAt,Date.now())):undefined
 const url=rights?.local&&imageUrl?.frame===frame?imageUrl?.url:undefined
 const [mapReview,setMapReview]=useState<{frame:string;point:string;corners:MapImage['corners']}>()
 const [mapError,setMapError]=useState('')
 const mapPointKey=JSON.stringify(mapPoint)
 const mapped=!!mapReview&&mapReview.frame===frame&&mapReview.point===mapPointKey&&rights?.local
 const [targetInput,setTargetInput]=useState({x:'',y:''})
 const [markingTarget,setMarkingTarget]=useState(false)
 const markKey=JSON.stringify([frame,mapPointKey])
 const [roofTarget,setRoofTarget]=useState<{key:string;point:PointMm}>()
 const target=onMapImage&&mapped&&roofTarget?.key===markKey?roofTarget.point:undefined
 useEffect(()=>{
  setTargetInput({x:'',y:''});setRoofTarget(undefined);setMarkingTarget(false);setReviewedOutline('');setCloudConsent(false)
 },[markKey,mapped])
 function markTarget(x:number,y:number){
  if(!mapped||!record||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||x<=0||y<=0||x>=record.widthPx||y>=record.heightPx)return
  setTargetInput({x:String(x),y:String(y)});setRoofTarget({key:markKey,point:{x,y}});setMarkingTarget(false);setReviewedOutline('');setCloudConsent(false)
 }

 useEffect(()=>{
  if(!onMapImage)return
  onMapImage(mapped&&record&&mapReview?{blob:record.blob,corners:mapReview.corners}:undefined)
  return()=>onMapImage(undefined)
 },[onMapImage,mapped,record,mapReview])
 async function placeOnMap(file:File|null){
  if(!file||!record||!mapPoint||!imageUseStatus(record).local)return
  setMapReview(undefined);setMapError('')
  try{
   if(file.size>10000)throw Error('Use the small footprint.json from the calibrated capture package.')
   const corners=readMapImageFootprint(JSON.parse(await file.text()),record.sha256,mapPoint)
   setMapReview({frame,point:mapPointKey,corners})
  }catch(cause){setMapError(cause instanceof Error?cause.message:'Unable to place this image on the map.')}
 }
 const traceKey=JSON.stringify([frame,trace,aiReference])
 useEffect(()=>{onDirty?.(!!trace.trim()&&accepted!==traceKey);return()=>onDirty?.(false)},[trace,accepted,traceKey,onDirty])
 const mayReplace=()=>!trace.trim()||accepted===traceKey||window.confirm('Discard the unsaved image trace and switch image? Saved measurements are unchanged.')
 const step={text:trace,source:aiReference}
 function restoreTrace(next:Step){
  setTraceFrame(frame);setTrace(next.text);setAiReference(next.source);setVertex(-1);setReviewedOutline('')
 }
 function editTrace(text:string,source=aiReference){
  setPast([...past.slice(-49),step]);setFuture([])
  restoreTrace({text,source:text.trim()?source:undefined})
 }
 const working=useRef(false)
 const importedManifest=useRef<{sha:string;raw:string}|null>(null)

 const failureHeading=useRef<HTMLHeadingElement>(null)
 useEffect(()=>{if(error)failureHeading.current?.focus()},[error])
 const svg=useRef<SVGSVGElement>(null)
 let aiResult:ReturnType<typeof parseRoofOutlineRun>|null=null,aiError=''
 if(runJson.trim()&&record&&rights?.local){try{aiResult=parseRoofOutlineRun(runJson,record)}catch(cause){aiError=cause instanceof Error?cause.message:'Invalid AI result.'}}
 const match=target&&aiResult?classifyRoofTarget(target,aiResult.candidates):undefined
 // Map captures require a unique geometric match to the operator's target, never the score or the address pin.
 const targetAllows=!onMapImage||!!(match?.kind==='match'&&match.index===aiReference?.candidateIndex)
 const matchingOutline=!!aiReference&&aiReference.runJson===runJson&&!!aiResult?.candidates[aiReference.candidateIndex]
 const pilotKey=JSON.stringify([record?.id,manifestJson,fieldJson])
 const pilot=pilotMode&&verifiedPilot?.key===pilotKey?verifiedPilot:undefined
 async function readPilotFile(document:File|null,kind:'prefill'|'manifest'|'field'|'run'){
  if(!document||disabled||working.current||(kind!=='prefill'&&record&&!imageUseStatus(record).local))return
  const limit=kind==='run'?2000000:kind==='field'?30000:10000
  working.current=true;setBusy(true);setPilotError('');setError('');setMessage('')
  try{
   if(document.size<1||document.size>limit)throw Error('The selected pilot JSON file is empty or too large.')
   const raw=await document.text(),decoded:unknown=JSON.parse(raw)
   if(kind==='prefill'){
    if(!file||file.type!=='image/png'||file.size>10000000)throw Error('Choose the matching roof PNG first.')
    const verified=await verifyNativeRoofCapture(await file.arrayBuffer(),decoded)
    const c=verified.calibration
    if(c.sourceName.length>240)throw Error('Image source must be at most 240 characters.')
    importedManifest.current={sha:verified.imageSha256,raw}
    setSource(c.sourceName);setLicence(c.licence);setScale(String(c.micrometresPerPixel/1000))
    setProviderId(verified.capture.providerImageId);setCapturedOn(verified.capture.capturedOn)
    setAccuracy(String(verified.capture.horizontalAccuracyMm))
    setAllowed(false);setAiAllowed(false)
    setMessage('Capture details filled. Review the source permissions before saving.')
   }else if(!record)throw Error('Choose a saved image first.')
   else if(kind==='manifest'){
    await matchNativeRoofEvidence(record,decoded)
    setManifestJson(raw);setReviewedOutline('')
   }else if(kind==='field'){
    setFieldJson(raw);setReviewedOutline('')
   }else{
    parseRoofOutlineRun(raw,record)
    setRunJson(raw);setReviewedOutline('')
   }
  }catch(cause){
   const message=cause instanceof Error?cause.message:'Could not read pilot file.'
   if(kind==='manifest'||kind==='field')setPilotError(message)
   else setError(message)
  }finally{working.current=false;setBusy(false)}
 }
 async function verifyPilot(){
  if(!record||!imageUseStatus(record).local||working.current||disabled)return
  working.current=true;setBusy(true);setPilotError('');setVerifiedPilot(undefined);setReviewedOutline('')
  try{
   const capture=await matchNativeRoofEvidence(record,JSON.parse(manifestJson))
   const reference=parsePilotFieldReference(JSON.parse(fieldJson),capture)
   setVerifiedPilot({key:pilotKey,capture,reference})
  }catch(cause){setPilotError(cause instanceof Error?cause.message:'Pilot evidence could not be verified.')}
  finally{working.current=false;setBusy(false)}
 }

 useEffect(()=>{setReviewedOutline('');setTrace('');setVertex(-1);setDrawing(false);setPast([]);setFuture([]);setRunJson('');setAiReference(undefined);setCloudConsent(false);setAccepted('');setZoom(1);setPilotMode(false);setManifestJson(importedManifest.current?.sha===record?.sha256?importedManifest.current?.raw??'':'');setFieldJson('');setVerifiedPilot(undefined);setPilotError('')},[frame])
 useEffect(()=>{
  let active=true
  listImageEvidence(jobId).then(rows=>{if(active){setRecords(rows);setSelected(rows.find(row=>row.id===activeEvidenceId)?.id??rows[0]?.id??'')}},()=>{if(active)setError('Image evidence could not be loaded.')})
  return()=>{active=false}
 },[jobId,activeEvidenceId,retry])
 useEffect(()=>{
  if(!record||!rights?.local){setImageUrl(undefined);return}
  const objectUrl=URL.createObjectURL(record.blob)
  setImageUrl({frame,url:objectUrl});return()=>URL.revokeObjectURL(objectUrl)
 },[record,frame,rights?.local])
 async function detect(){
  if(!record||unusable||!imageUseStatus(record).externalAi||!online||!runRoofAi||!cloudConsent||(onMapImage&&!target)||working.current||disabled)return
  working.current=true;setBusy(true);setAiBusy(true);setError('');setMessage('');setCloudConsent(false);setReviewedOutline('')
  try{const raw=await runRoofAi(record,true);setRunJson(raw);setMessage('AI candidates received. Review before using.')}
  catch(cause){reportFailure('inference');setError('Roof analysis is unavailable. '+(cause instanceof Error?cause.message:'AI request failed.'))}
  finally{working.current=false;setBusy(false);setAiBusy(false)}
 }
 async function storeImage(file:File,capture?:SampleId){
  if(!records)return
  const localSample=capture!==undefined
  if(!localSample&&(!allowed||!source.trim()||!licence.trim()))throw Error('Confirm image source and measurement rights first.')
  if(file.size<1||file.size>10000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Use a PNG, JPEG or WebP raster under 10 MB.')
  const bitmap=await createImageBitmap(file)
  const widthPx=bitmap.width,heightPx=bitmap.height
  bitmap.close()
  const c={widthPx,heightPx,micrometresPerPixel:localSample?50000:parseGroundScale(scale),sourceName:localSample?'Sheet Set synthetic sample':source.trim(),licence:localSample?'Synthetic sample; local display, storage and measurement. Not real imagery.':licence.trim(),displayAndMeasureAllowed:true,aiAllowed:!localSample&&aiAllowed}
  validateImageCalibration(c)
  const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
  const metadata=localSample?{providerImageId:(sampleLocationId?'fictional-map-roof-':'synthetic-roof-')+capture+'-v1',limitations:sampleLocationId?'Fictional training sample. It does not depict this property; never use it to measure or quote this job.':'Synthetic sample only; not real roof imagery.'}:{
   ...(providerId.trim()?{providerImageId:providerId.trim()}:{}),...(capturedOn?{capturedOn}:{}),
   ...(externalAiUntil?{externalAiUntil}:{}),...(localUseUntil?{localUseUntil}:{}),
   ...(accuracy.trim()?{horizontalAccuracyMm:Number(accuracy)}:{}),...(limitations.trim()?{limitations:limitations.trim()}:{}),
  }
  const next:ImageEvidence={...c,...(Object.keys(metadata).length?{capture:parseImageCaptureMetadata(metadata)}:{}),id:crypto.randomUUID(),jobId,createdAt:new Date().toISOString(),filename:file.name,sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''),blob:file}
  if(!imageUseStatus(next).local)throw Error('Local imagery permission has already expired. Do not save this image.')
  await saveImageEvidence(next,localSample?sampleLocationId:undefined)
  setRecords([next,...records]);setSelected(next.id);setMessage('Image evidence saved on this device')
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(working.current||disabled||!file||!records||!mayReplace())return
  working.current=true;setBusy(true);setError('');setMessage('')
  try{await storeImage(file)}
  catch(cause){reportFailure('image');setError(cause instanceof Error?cause.message:'Could not save image evidence.')}
  finally{working.current=false;setBusy(false)}
 }
 async function useSample(){
  if(working.current||disabled||!records||!mayReplace())return
  working.current=true;setBusy(true);setError('');setMessage('Preparing sample image…')
  try{await storeImage(await loadSampleRoof(sample),sample)}
  catch(cause){setMessage('');setError(sampleLocationId&&cause instanceof Error?cause.message:'Sample imagery could not be loaded. Retry or enter measurements manually.')}
  finally{working.current=false;setBusy(false)}
 }
 let scaleUsable=false
 try{const value=parseGroundScale(scale);scaleUsable=value>=1&&value<=1000000}catch{/* Uncalibrated images cannot produce geometry. */}
 let pixels:PointMm[]=[],local:PointMm[]|null=null,validation=''
 if(trace.trim()&&record&&rights?.local&&traceFrame===frame){
  try{pixels=parseVertices(trace);local=traceToLocalPlane(record,pixels)}catch(cause){validation=cause instanceof Error?cause.message:'Invalid trace.'}
 }
 let comparison:ReturnType<typeof compareNativeRoofPilot>|undefined,comparisonError=''
 if(pilot&&matchingOutline&&aiReference&&local){
  try{comparison=compareNativeRoofPilot(pilot.capture,pilot.reference,runJson,aiReference.candidateIndex,pixels)}
  catch(cause){comparisonError=cause instanceof Error?cause.message:'Pilot comparison failed.'}
 }
 const reviewedTargetMatches=!onMapImage||!!target&&classifyRoofTarget(target,[{pixels}]).kind==='match'
 const outlineReady=!aiReference||(reviewedTargetMatches&&targetAllows&&matchingOutline&&reviewedOutline===traceKey&&(!pilotMode||!!comparison))
 function downloadPilotComparison(){
  if(!comparison||!outlineReady||!record||!imageUseStatus(record).local)return
  const report={...comparison,evidenceId:record.id,operatorConfirmedCorrectBuilding:true,operatorConfirmedCornerCorrespondence:true}
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  const link=document.createElement('a');link.href=url;link.download='roof-pilot-comparison.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 function click(event:MouseEvent<SVGSVGElement>){
  if((!markingTarget&&!drawing&&vertex<0)||!record||!imageUseStatus(record).local||disabled||busy)return
  const matrix=svg.current?.getScreenCTM()
  if(!matrix)return
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse())
  let x=Math.round(point.x),y=Math.round(point.y)
  if(x<0||x>record.widthPx||y<0||y>record.heightPx)return
  if(markingTarget){markTarget(x,y);return}
  const target=vertex>=0?vertex:pixels.length
  if(snap&&pixels.length){
   const previous=pixels[(target+pixels.length-1)%pixels.length]!
   if(Math.abs(previous.x-x)<Math.abs(previous.y-y))x=previous.x
   else y=previous.y
  }
  if(vertex>=0)editTrace(pixels.map((p,i)=>i===vertex?x+','+y:p.x+','+p.y).join('\n'))
  else editTrace(trace.trim()?trace.trimEnd()+'\n'+x+','+y:x+','+y)
 }
 function focusManualCoordinates(){
  const field=document.getElementById('plane-vertices')
  field?.focus({preventScroll:true})
  field?.scrollIntoView({block:'center'})
 }
 const manualLink=(label="Trace manually without an image")=><a href="#plane-vertices" onClick={event=>{event.preventDefault();focusManualCoordinates()}}>{label}</a>
 return <details className="image-trace" open={startOpen||undefined}><summary>Calibrated image tracing</summary>
  <p>Use only an orthorectified raster with a known ground scale and permission for commercial storage, display and measurement. Pixels map to a local image frame, not a georeferenced map. Connected mode can send a permitted PNG to Roboflow only with explicit consent for each request. Local mode supports importing pilot results.</p>
  <p>Live aerial coverage is not configured. {online?'Use a permitted local image or enter your own roof coordinates.':'Offline: saved local images and manual measurements are available.'} {manualLink()}</p>
  {records===null&&!error&&<p role="status">Loading saved imagery…</p>}
  {records===null&&error&&<button onClick={()=>{setError('');setRetry(n=>n+1)}}>Retry saved imagery</button>}
  {activeEvidenceId&&records&&!records.some(row=>row.id===activeEvidenceId)&&<p role="alert">Saved source image unavailable. Measurement retains evidence ID {activeEvidenceId}.</p>}
  {sampleLocationId&&<p role="alert">Fictional training sample for the map handoff. It does not depict this property. Its own 50 mm/pixel scale is for practice only.</p>}
  <div className="actions"><label>Sample roof image <select value={sample} onChange={e=>setSample(e.target.value==='b'?'b':'a')} disabled={busy||disabled}><option value="a">Synthetic A</option><option value="b">Synthetic B</option></select></label><button type="button" disabled={busy||disabled||!records} onClick={()=>void useSample()}>{busy&&!file?'Preparing imagery…':sampleLocationId?'Load fictional sample for practice':'Load sample roof image'}</button></div>
  <form onSubmit={save}><fieldset disabled={busy||disabled||records===null}>
   <div className="field"><label htmlFor="roof-image-file">Roof image file</label><input id="roof-image-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{importedManifest.current=null;setFile(event.target.files?.[0]??null);setAllowed(false);setAiAllowed(false);setSource('');setLicence('');setScale('');setProviderId('');setCapturedOn('');setAccuracy('');setLimitations('');setExternalAiUntil('');setLocalUseUntil('')}}/></div>
   {file?.type==='image/png'&&<label>Fill capture details from manifest (optional) <input type="file" accept=".json,application/json" onChange={e=>{const chosen=e.currentTarget.files?.[0]??null;e.currentTarget.value='';void readPilotFile(chosen,'prefill')}}/></label>}
   <div className="field"><label htmlFor="roof-image-source">Image source</label><input id="roof-image-source" value={source} onChange={event=>setSource(event.target.value)} maxLength={240}/></div>
   <div className="field"><label htmlFor="roof-image-licence">Image licence or permission</label><textarea id="roof-image-licence" value={licence} onChange={event=>setLicence(event.target.value)} maxLength={1000}/></div>
   <div className="field"><label htmlFor="roof-image-scale">Ground scale (mm/pixel)</label><input id="roof-image-scale" inputMode="decimal" value={scale} onChange={event=>setScale(event.target.value)}/></div>
   <details><summary>Optional imagery provenance</summary>
    <label>Provider image ID <input value={providerId} onChange={e=>setProviderId(e.target.value)} maxLength={120}/></label>
    <label>Image capture date <input type="date" value={capturedOn} onChange={e=>setCapturedOn(e.target.value)}/></label>
    <label>Reported horizontal accuracy (mm) <input inputMode="numeric" value={accuracy} onChange={e=>setAccuracy(e.target.value)}/></label>
    <label>External AI permission ends (UTC date) <input type="date" value={externalAiUntil} onChange={e=>setExternalAiUntil(e.target.value)}/></label>
    <label>Local imagery permission ends (UTC date) <input type="date" value={localUseUntil} onChange={e=>setLocalUseUntil(e.target.value)}/></label>
    <p className="muted">Optional. Access ends at the start of the stated date (UTC). Use the dates in the source terms.</p>
    <label>Known imagery limitations <textarea value={limitations} onChange={e=>setLimitations(e.target.value)} maxLength={500}/></label>
   </details>
   <label className="check-field"><input type="checkbox" checked={allowed} onChange={event=>setAllowed(event.target.checked)}/> I confirm this is a calibrated orthorectified image and commercial display, storage and manual measurement are permitted.</label>
   <label className="check-field"><input type="checkbox" checked={aiAllowed} onChange={event=>setAiAllowed(event.target.checked)}/> The source licence also explicitly permits commercial AI analysis (recorded for proposal imports).</label>
   <button className="primary" type="submit" disabled={!file||!allowed||!source.trim()||!licence.trim()||!scaleUsable}>Save image evidence</button>
   {file&&!scaleUsable&&<p role="status">{scale.trim()?'Use a positive ground scale no greater than 1000 mm/pixel.':'Ground scale is required for image-derived dimensions.'} {manualLink("Enter manual coordinates")}</p>}
  </fieldset></form>
  {message&&<p role="status">{message}</p>}{error&&<div><h3 ref={failureHeading} role="alert" tabIndex={-1}>{error}</h3><p>{manualLink("Continue with manual coordinates")}. Existing measurements remain unchanged.</p></div>}
  {records!==null&&records.length>0&&<><label htmlFor="roof-image-selected">Saved image evidence</label><select id="roof-image-selected" value={selected} disabled={busy||disabled} onChange={event=>{if(mayReplace())setSelected(event.target.value)}}>{records.map(row=><option key={row.id} value={row.id}>{row.filename} · {row.sourceName}</option>)}</select></>}
  {record&&<><p className="muted">Image: {record.filename} · evidence {record.id} · provider image ID {record.capture?.providerImageId??'unknown'} · local image frame (no map CRS)</p>
   <p className="muted">Capture date: {record.capture?.capturedOn??'unknown'} · horizontal accuracy: {record.capture?.horizontalAccuracyMm===undefined?'unknown':record.capture.horizontalAccuracyMm+' mm (reported)'} · {record.capture?.limitations??'limitations unknown'}</p>
   <p className="muted">{record.widthPx} × {record.heightPx} px · {record.micrometresPerPixel/1000} mm/pixel · {record.sourceName} · {record.licence} · AI permission: {record.aiAllowed?'operator attested':'not granted'}</p>
   {hasImagePermissionDeadline(record.capture)&&<p className="muted">Images with a permission deadline do not sync between devices.</p>}
   {rights&&!rights.local&&<p role="alert">Local imagery permission has expired. This image is withheld; its evidence reference and saved measurements are unchanged. {manualLink("Enter manual measurements")}.</p>}
   {record.aiAllowed&&rights?.local&&!rights.externalAi&&<p role="status">External AI permission has expired. No new request is allowed. Local imagery and previously obtained results remain available where permitted.</p>}
   {rights?.local&&<>
   {onMapImage&&<div><p>To place the saved crop on this same map, use its matching survey footprint. Drawing it on the map does not establish roof dimensions or identify a building.</p>
    {mapPoint?<><label>Survey map footprint (JSON)<input type="file" accept=".json,application/json" onChange={event=>{const file=event.target.files?.[0]??null;event.target.value='';void placeOnMap(file)}}/></label>
    {mapped&&<button type="button" onClick={()=>setMapReview(undefined)}>Hide aerial crop from map</button>}</>:<p>Confirm this job’s property point first to place a crop on the map. Tracing the calibrated image still works independently.</p>}
    {mapError&&<p role="alert">{mapError}</p>}
   </div>}

   {url&&<><label htmlFor="image-trace-zoom">Image zoom</label><select id="image-trace-zoom" value={zoom} onChange={e=>setZoom(Number(e.target.value))}><option value={1}>Fit</option><option value={2}>2×</option><option value={3}>3×</option></select>
   <div className="trace-scroll"><svg ref={svg} className="roof-drawing trace-canvas" viewBox={'0 0 '+record.widthPx+' '+record.heightPx} role="img" aria-label="Calibrated roof image and tracing overlay" onClick={click} style={{cursor:markingTarget||drawing||vertex>=0?'crosshair':'default',width:(zoom*100)+'%',maxHeight:zoom===1?undefined:'none'}}>
    <image href={url} x="0" y="0" width={record.widthPx} height={record.heightPx}/>
    <polygon points={pixels.map(p=>p.x+','+p.y).join(' ')} fill="#1fb6c9" fillOpacity=".25" stroke="#1fb6c9" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    {target&&<circle cx={target.x} cy={target.y} r={Math.max(record.widthPx,record.heightPx)/45} stroke="#fff" fill="#de6714" vectorEffect="non-scaling-stroke"><title>Selected roof target</title></circle>}
    {pixels.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={Math.max(record.widthPx,record.heightPx)/100} fill={i===vertex?'#ffb548':'#fff'}/>)}
   </svg></div></>}
   {onMapImage&&record.aiAllowed&&<section aria-label="Choose the roof for AI">
    <h3>Choose the roof for AI</h3>
    <p>{mapped?'Mark a point well inside the actual roof on the image. The property address pin does not identify the roof.':'Match the crop to the confirmed property using its survey footprint before selecting an AI roof. Manual tracing remains available.'}</p>
    {mapped&&<fieldset disabled={busy||disabled}>
     <button type="button" aria-pressed={markingTarget} onClick={()=>{setDrawing(false);setVertex(-1);setMarkingTarget(v=>!v)}}>{markingTarget?'Cancel target selection':'Mark roof on image'}</button>
     <label>Roof target X (px)<input inputMode="numeric" value={targetInput.x} onChange={e=>{setTargetInput({...targetInput,x:e.target.value});setRoofTarget(undefined);setReviewedOutline('');setCloudConsent(false)}}/></label>
     <label>Roof target Y (px)<input inputMode="numeric" value={targetInput.y} onChange={e=>{setTargetInput({...targetInput,y:e.target.value});setRoofTarget(undefined);setReviewedOutline('');setCloudConsent(false)}}/></label>
     <button type="button" disabled={!/^\d+$/.test(targetInput.x)||!/^\d+$/.test(targetInput.y)||Number(targetInput.x)<=0||Number(targetInput.x)>=record.widthPx||Number(targetInput.y)<=0||Number(targetInput.y)>=record.heightPx} onClick={()=>markTarget(Number(targetInput.x),Number(targetInput.y))}>Set roof target</button>
     {target&&<p role="status">Roof target set at {target.x}, {target.y} px.</p>}
    </fieldset>}
    {match&&<p role="status">{match.kind==='match'?'Candidate '+(match.index+1)+' contains the target. Review the outline before using.':match.kind==='none'?'No candidate contains the roof target. Trace manually or recheck the marked point.':'The roof target touches a boundary or matches multiple candidates. Trace manually or mark a clearer point.'}</p>}
   </section>}
   <p className="muted">If trees, glare or blur hide roof edges, do not measure from this image. {manualLink("Use manual coordinates instead")}.</p>
   <label className="check-field"><input type="checkbox" checked={unusable} disabled={busy||disabled} onChange={event=>{
    const marked=event.target.checked
    setUnusableFrames(prior=>{const next=new Set(prior);if(marked)next.add(frame);else next.delete(frame);return next})
    setCloudConsent(false);setReviewedOutline('')
   }}/> Essential roof edges are hidden or unclear</label>
   {unusable&&<p role="status">This image is not suitable for measurement. {manualLink("Trace manually without this image")}.</p>}
   {record.aiAllowed&&<section><label className="check-field"><input type="checkbox" checked={pilotMode} disabled={busy||disabled} onChange={e=>{setPilotMode(e.target.checked);setReviewedOutline('')}}/> Verify native survey pilot against independent field measurements</label>
    {pilotMode&&<fieldset disabled={busy||disabled}>
     <p>Open or paste the native crop manifest and independent field/survey record for this exact image. No imagery is sent. Candidate and field-check corners must match; vertex numbers start at 1.</p>
     <label>Open native manifest file <input type="file" accept=".json,application/json" onChange={e=>{const chosen=e.currentTarget.files?.[0]??null;e.currentTarget.value='';void readPilotFile(chosen,'manifest')}}/></label>
     <label>Native pilot manifest JSON <textarea value={manifestJson} maxLength={10000} rows={4} onChange={e=>{setManifestJson(e.target.value);setReviewedOutline('');setPilotError('')}}/></label>
     <label>Open independent field record file <input type="file" accept=".json,application/json" onChange={e=>{const chosen=e.currentTarget.files?.[0]??null;e.currentTarget.value='';void readPilotFile(chosen,'field')}}/></label>
     <label>Independent field record JSON <textarea value={fieldJson} maxLength={30000} rows={5} onChange={e=>{setFieldJson(e.target.value);setReviewedOutline('');setPilotError('')}}/></label>
     <button type="button" disabled={!manifestJson.trim()||!fieldJson.trim()} onClick={()=>void verifyPilot()}>Verify pilot capture and field record</button>
     {pilotError&&<p role="alert">{pilotError}</p>}
     {pilot&&<p role="status">Exact PNG bytes, calibration and capture record matched. Independent reference {pilot.reference.referenceId} · target {pilot.reference.buildingReference}. Declared rights still require human review.</p>}
    </fieldset>}
   </section>}
   {!unusable&&rights.externalAi&&runRoofAi&&!pilotMode&&<section><h3>Detect roof with AI</h3><p>Send the selected PNG (maximum 4 MB) through Supabase to Roboflow SAM 3. One attempt may consume credits; no automatic retry. Limits: 3 attempts per 24 hours, 10 per 30 days.</p><label className="check-field"><input type="checkbox" checked={cloudConsent} disabled={busy||disabled} onChange={e=>setCloudConsent(e.target.checked)}/> I authorise third-party processing of this exact image and confirm the source licence permits it.</label><button type="button" className="primary" disabled={!online||!cloudConsent||(!!onMapImage&&!target)||busy||disabled||record.blob.type!=='image/png'||record.blob.size>4000000} onClick={()=>void detect()}>{aiBusy?'Detecting roof…':'Detect roof with AI'}</button></section>}
   {record.aiAllowed&&<details open={runJson?true:undefined}><summary>Import Roboflow roof candidates</summary><p>Open or paste the result JSON from the authorised SAM 3 pilot for this exact image. Select the correct building; Confidence is a model score, not measured accuracy. Low confidence or a wrong building? Reject it and trace manually. Outlines are not roof planes or pitch evidence.</p><label>Open Roboflow result file <input type="file" accept=".json,application/json" disabled={busy||disabled} onChange={e=>{const chosen=e.currentTarget.files?.[0]??null;e.currentTarget.value='';void readPilotFile(chosen,'run')}}/></label><label htmlFor="sam3-result">Roboflow pilot JSON</label><textarea id="sam3-result" rows={5} maxLength={2000000} value={runJson} disabled={busy||disabled} onChange={e=>{setRunJson(e.target.value);setReviewedOutline('')}}/>{aiError&&<p role="alert">{aiError}</p>}{aiResult&&<><p>{aiResult.candidates.length} valid candidates · {aiResult.rejected} rejected</p>{aiReference&&<button type="button" disabled={busy||disabled} onClick={()=>{if(window.confirm('Reject this candidate and continue with manual roof coordinates? The saved image and measurements remain unchanged.')){editTrace('',undefined);setFuture([]);setPast([]);setRunJson('');setMessage('AI candidate rejected. Enter manual roof coordinates; saved measurements were not changed.');focusManualCoordinates()}}}>Reject candidate and trace manually</button>}{aiResult.candidates.map((c,i)=><button type="button" key={i} aria-pressed={matchingOutline&&aiReference?.candidateIndex===i} disabled={busy||disabled} onClick={()=>{editTrace(c.pixels.map(p=>p.x+','+p.y).join('\n'),{runJson,candidateIndex:i});setDrawing(false)}}>Preview candidate {i+1} ({Math.round(c.confidence*100)}%)</button>)}</>}</details>}
   <div className="actions"><button type="button" disabled={busy||disabled} aria-pressed={drawing} onClick={()=>{setMarkingTarget(false);setVertex(-1);setDrawing(v=>!v)}}>{drawing?'Stop adding vertices':'Start adding vertices'}</button><button type="button" disabled={!trace.trim()||busy||disabled} onClick={()=>editTrace(trace.trimEnd().split('\n').slice(0,-1).join('\n'))}>Undo last vertex</button><button type="button" disabled={!trace.trim()||busy||disabled} onClick={()=>editTrace('')}>Clear trace</button></div>
   <fieldset disabled={busy||disabled}>
    <label htmlFor="edit-vertex">Edit vertex</label><select id="edit-vertex" value={vertex} onChange={e=>{setMarkingTarget(false);setDrawing(false);setVertex(Number(e.target.value))}}>
     <option value={-1}>Choose a point</option>
     {pixels.map((p,i)=><option key={i} value={i}>{i+1} · {p.x}, {p.y} px</option>)}
    </select>
    {vertex>=0&&<p role="status">Tap the image to move vertex {vertex+1}, or edit its coordinates below.</p>}
    <label className="check-field"><input type="checkbox" checked={snap} onChange={e=>setSnap(e.target.checked)}/> Snap to horizontal or vertical from the previous vertex</label>
    <div className="actions">
     <button type="button" disabled={vertex<0} onClick={()=>editTrace(pixels.filter((_,i)=>i!==vertex).map(p=>p.x+','+p.y).join('\n'))}>Delete selected vertex</button>
     <button type="button" disabled={!past.length} onClick={()=>{setFuture([...future,step]);restoreTrace(past.at(-1)!);setPast(past.slice(0,-1))}}>Undo edit</button>
     <button type="button" disabled={!future.length} onClick={()=>{setPast([...past,step]);restoreTrace(future.at(-1)!);setFuture(future.slice(0,-1))}}>Redo edit</button>
    </div>
   </fieldset>
   <div className="field"><label htmlFor="roof-image-trace">Trace pixel vertices</label><textarea id="roof-image-trace" rows={5} value={trace} onChange={event=>editTrace(event.target.value)} disabled={busy||disabled} placeholder={'0,0\n100,0\n100,50\n0,50'}/></div>
   {validation&&<p role="alert">{validation}</p>}
   {pilotMode&&aiReference&&!pilot&&<p role="alert">Verify the native capture and independent field record before using a pilot candidate.</p>}
   {comparisonError&&<p role="alert">{comparisonError}</p>}
   {comparison&&<section><h3>Independent plan comparison</h3>
    <p>Original candidate area {(comparison.proposed.planAreaMm2/1000000).toFixed(2)} m² · reviewed area {(comparison.reviewed.planAreaMm2/1000000).toFixed(2)} m² · independent area {(comparison.reference.planAreaMm2/1000000).toFixed(2)} m².</p>
    <p>Reviewed area difference {(comparison.reviewed.areaDeltaMm2/1000000).toFixed(3)} m² ({comparison.reviewed.areaErrorPercent.toFixed(2)}%). Reference uncertainty ±{comparison.reference.areaUncertaintyMm2/1000000} m². Pitch unknown; surface area unknown.</p>
    <ul>{comparison.reviewed.checks.map((c,i)=><li key={i}>{c.label}: original {comparison.proposed.checks[i]!.proposedMm} mm · reviewed {c.proposedMm} mm · field {c.lengthMm} mm ±{c.uncertaintyMm} mm · difference {c.deltaMm} mm.</li>)}</ul>
    <p>Confirm field-check corner correspondence before use. This comparison is not an accuracy certification or manufacture release.</p>
    <button type="button" disabled={!outlineReady||busy||disabled} onClick={downloadPilotComparison}>Download pilot comparison</button>
   </section>}
   {aiReference&&<div>
    {targetAllows&&!reviewedTargetMatches&&<p role="status">The edited outline must still contain the marked roof target.</p>}
    {matchingOutline?<p>Reviewing candidate {aiReference.candidateIndex+1} on this exact image. A higher score does not prove it is the right roof.</p>:<p role="alert">The AI result changed. Select a candidate from this result or clear the trace and start manually.</p>}
    <label className="check-field"><input type="checkbox" disabled={!reviewedTargetMatches||!targetAllows||!matchingOutline||!local||busy||disabled||(pilotMode&&!comparison)} checked={matchingOutline&&reviewedOutline===traceKey} onChange={e=>setReviewedOutline(e.target.checked?traceKey:'')}/> I checked that this outline is on the correct building for this job.{pilotMode?' I also checked the field-check corner correspondence.':''}</label>
   </div>}
   {isFictionalMapSample(record.capture)&&<p>Practice only. Use permitted real imagery or manual site measurements for this job.</p>}
   <button className="primary" type="button" disabled={unusable||!local||!outlineReady||busy||disabled||isFictionalMapSample(record.capture)} onClick={()=>{if(!unusable&&local&&traceFrame===frame&&imageUseStatus(record).local&&outlineReady&&!isFictionalMapSample(record.capture)&&onUse(record.id,local,aiReference)){setAccepted(traceKey);setDrawing(false)}}}>Use traced plane</button>
   <p className="muted">Trace is temporary until used in a measurement draft. Confirm geometry and save separately. Scale and source permissions are operator-supplied, not independently certified.</p>
   </>}
  </>}
 </details>
}
