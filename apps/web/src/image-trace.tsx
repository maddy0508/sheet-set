import {reportFailure} from './diagnostics'
import {useEffect,useState,useRef} from 'react'
import type {FormEvent,MouseEvent} from 'react'
import {parseVertices} from '../../../packages/jobs/roof-geometry.ts'
import type {PointMm} from '../../../packages/jobs/roof-geometry.ts'
import {parseGroundScale,validateImageCalibration,parseImageCaptureMetadata,traceToLocalPlane} from '../../../packages/jobs/image-trace.ts'
import type {ImageEvidence} from '../../../packages/jobs/image-trace.ts'
import {listImageEvidence,saveImageEvidence} from './job-store'
import {parseRoofOutlineRun} from '../../../packages/jobs/ai-outline.ts'
import {matchNativeRoofEvidence,parsePilotFieldReference,compareNativeRoofPilot,verifyNativeRoofCapture} from '../../../packages/jobs/native-roof-pilot.ts'
import type {HostedOutline} from '../../../packages/jobs/hosted-outline.ts'
import {loadSampleRoof,type SampleId} from './sample-roof-imagery'
import type {AiOutlineReference} from '../../../packages/jobs/ai-outline.ts'

export function ImageTrace({jobId,activeEvidenceId,onUse,disabled,runRoofAi,startOpen,online=true,onDirty}:{runRoofAi?:HostedOutline;jobId:string;activeEvidenceId?:string;startOpen?:boolean;online?:boolean;onDirty?:(dirty:boolean)=>void;onUse:(id:string,vertices:PointMm[],ai?:AiOutlineReference)=>boolean;disabled:boolean}){
 const [zoom,setZoom]=useState(1)
 const [sample,setSample]=useState<SampleId>('a'),[accepted,setAccepted]=useState(''),[retry,setRetry]=useState(0)
 const [providerId,setProviderId]=useState(''),[capturedOn,setCapturedOn]=useState(''),[accuracy,setAccuracy]=useState(''),[limitations,setLimitations]=useState('')
 const [records,setRecords]=useState<ImageEvidence[]|null>(null),[selected,setSelected]=useState('')
 const [file,setFile]=useState<File|null>(null),[source,setSource]=useState(''),[licence,setLicence]=useState(''),[scale,setScale]=useState('')
 const [allowed,setAllowed]=useState(false),[aiAllowed,setAiAllowed]=useState(false),[busy,setBusy]=useState(false)
 const [message,setMessage]=useState(''),[error,setError]=useState(''),[trace,setTrace]=useState(''),[drawing,setDrawing]=useState(false),[url,setUrl]=useState('')
 const [runJson,setRunJson]=useState(''),[aiReference,setAiReference]=useState<AiOutlineReference|undefined>(undefined)
 const [reviewedOutline,setReviewedOutline]=useState('')
 const [pilotMode,setPilotMode]=useState(false),[manifestJson,setManifestJson]=useState(''),[fieldJson,setFieldJson]=useState('')
 const [pilotError,setPilotError]=useState('')
 const [verifiedPilot,setVerifiedPilot]=useState<{key:string;capture:Awaited<ReturnType<typeof matchNativeRoofEvidence>>;reference:ReturnType<typeof parsePilotFieldReference>}>()

 const [cloudConsent,setCloudConsent]=useState(false),[aiBusy,setAiBusy]=useState(false)
 type Step={text:string;source?:AiOutlineReference}
 const [past,setPast]=useState<Step[]>([]),[future,setFuture]=useState<Step[]>([])
 const [vertex,setVertex]=useState(-1),[snap,setSnap]=useState(false)
 const traceKey=JSON.stringify([trace,aiReference])
 useEffect(()=>{onDirty?.(!!trace.trim()&&accepted!==traceKey);return()=>onDirty?.(false)},[trace,accepted,traceKey,onDirty])
 const mayReplace=()=>!trace.trim()||accepted===traceKey||window.confirm('Discard the unsaved image trace and switch image? Saved measurements are unchanged.')
 const step={text:trace,source:aiReference}
 function restoreTrace(next:Step){
  setTrace(next.text);setAiReference(next.source);setVertex(-1);setReviewedOutline('')
 }
 function editTrace(text:string,source=aiReference){
  setPast([...past.slice(-49),step]);setFuture([])
  restoreTrace({text,source:text.trim()?source:undefined})
 }
 const working=useRef(false)
 const importedManifest=useRef<{sha:string;raw:string}|null>(null)

 const svg=useRef<SVGSVGElement>(null)
 const record=records?.find(row=>row.id===selected)
 let aiResult:ReturnType<typeof parseRoofOutlineRun>|null=null,aiError=''
 if(runJson.trim()&&record){try{aiResult=parseRoofOutlineRun(runJson,record)}catch(cause){aiError=cause instanceof Error?cause.message:'Invalid AI result.'}}
 const matchingOutline=!!aiReference&&aiReference.runJson===runJson&&!!aiResult?.candidates[aiReference.candidateIndex]
 const pilotKey=JSON.stringify([record?.id,manifestJson,fieldJson])
 const pilot=pilotMode&&verifiedPilot?.key===pilotKey?verifiedPilot:undefined
 async function readPilotFile(document:File|null,kind:'prefill'|'manifest'|'field'|'run'){
  if(!document||disabled||working.current)return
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
  if(!record||working.current||disabled)return
  working.current=true;setBusy(true);setPilotError('');setVerifiedPilot(undefined);setReviewedOutline('')
  try{
   const capture=await matchNativeRoofEvidence(record,JSON.parse(manifestJson))
   const reference=parsePilotFieldReference(JSON.parse(fieldJson),capture)
   setVerifiedPilot({key:pilotKey,capture,reference})
  }catch(cause){setPilotError(cause instanceof Error?cause.message:'Pilot evidence could not be verified.')}
  finally{working.current=false;setBusy(false)}
 }

 useEffect(()=>{setReviewedOutline('');setTrace('');setVertex(-1);setDrawing(false);setPast([]);setFuture([]);setRunJson('');setAiReference(undefined);setCloudConsent(false);setAccepted('');setZoom(1);setPilotMode(false);setManifestJson(importedManifest.current?.sha===record?.sha256?importedManifest.current?.raw??'':'');setFieldJson('');setVerifiedPilot(undefined);setPilotError('')},[selected])
 useEffect(()=>{
  let active=true
  listImageEvidence(jobId).then(rows=>{if(active){setRecords(rows);setSelected(rows.find(row=>row.id===activeEvidenceId)?.id??rows[0]?.id??'')}},()=>{if(active)setError('Image evidence could not be loaded.')})
  return()=>{active=false}
 },[jobId,activeEvidenceId,retry])
 useEffect(()=>{
  if(!record){setUrl('');return}
  const objectUrl=URL.createObjectURL(record.blob)
  setUrl(objectUrl);return()=>URL.revokeObjectURL(objectUrl)
 },[record])
 async function detect(){
  if(!record||!online||!runRoofAi||!cloudConsent||working.current||disabled)return
  working.current=true;setBusy(true);setAiBusy(true);setError('');setMessage('');setCloudConsent(false);setReviewedOutline('')
  try{const raw=await runRoofAi(record,true);setRunJson(raw);setMessage('AI candidates received. Review before using.')}
  catch(cause){reportFailure('inference');setError(cause instanceof Error?cause.message:'AI request failed.')}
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
  const metadata=localSample?{providerImageId:'synthetic-roof-'+capture+'-v1',limitations:'Synthetic sample only; not real roof imagery.'}:{
   ...(providerId.trim()?{providerImageId:providerId.trim()}:{}),...(capturedOn?{capturedOn}:{}),
   ...(accuracy.trim()?{horizontalAccuracyMm:Number(accuracy)}:{}),...(limitations.trim()?{limitations:limitations.trim()}:{}),
  }
  const next:ImageEvidence={...c,...(Object.keys(metadata).length?{capture:parseImageCaptureMetadata(metadata)}:{}),id:crypto.randomUUID(),jobId,createdAt:new Date().toISOString(),filename:file.name,sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''),blob:file}
  await saveImageEvidence(next)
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
  catch{setMessage('');setError('Sample imagery could not be loaded. Retry or enter measurements manually.')}
  finally{working.current=false;setBusy(false)}
 }
 let scaleUsable=false
 try{const value=parseGroundScale(scale);scaleUsable=value>=1&&value<=1000000}catch{/* Uncalibrated images cannot produce geometry. */}
 let pixels:PointMm[]=[],local:PointMm[]|null=null,validation=''
 if(trace.trim()&&record){
  try{pixels=parseVertices(trace);local=traceToLocalPlane(record,pixels)}catch(cause){validation=cause instanceof Error?cause.message:'Invalid trace.'}
 }
 let comparison:ReturnType<typeof compareNativeRoofPilot>|undefined,comparisonError=''
 if(pilot&&matchingOutline&&aiReference&&local){
  try{comparison=compareNativeRoofPilot(pilot.capture,pilot.reference,runJson,aiReference.candidateIndex,pixels)}
  catch(cause){comparisonError=cause instanceof Error?cause.message:'Pilot comparison failed.'}
 }
 const outlineReady=!aiReference||(matchingOutline&&reviewedOutline===traceKey&&(!pilotMode||!!comparison))
 function downloadPilotComparison(){
  if(!comparison||!outlineReady||!record)return
  const report={...comparison,evidenceId:record.id,operatorConfirmedCorrectBuilding:true,operatorConfirmedCornerCorrespondence:true}
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  const link=document.createElement('a');link.href=url;link.download='roof-pilot-comparison.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 function click(event:MouseEvent<SVGSVGElement>){
  if((!drawing&&vertex<0)||!record||disabled||busy)return
  const matrix=svg.current?.getScreenCTM()
  if(!matrix)return
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse())
  let x=Math.round(point.x),y=Math.round(point.y)
  if(x<0||x>record.widthPx||y<0||y>record.heightPx)return
  const target=vertex>=0?vertex:pixels.length
  if(snap&&pixels.length){
   const previous=pixels[(target+pixels.length-1)%pixels.length]!
   if(Math.abs(previous.x-x)<Math.abs(previous.y-y))x=previous.x
   else y=previous.y
  }
  if(vertex>=0)editTrace(pixels.map((p,i)=>i===vertex?x+','+y:p.x+','+p.y).join('\n'))
  else editTrace(trace.trim()?trace.trimEnd()+'\n'+x+','+y:x+','+y)
 }
 return <details className="image-trace" open={startOpen||undefined}><summary>Calibrated image tracing</summary>
  <p>Use only an orthorectified raster with a known ground scale and permission for commercial storage, display and measurement. Pixels map to a local image frame, not a georeferenced map. Connected mode can send a permitted PNG to Roboflow only with explicit consent for each request. Local mode supports importing pilot results.</p>
  <p>Live aerial coverage is not configured. {online?'Use a permitted local image or a synthetic sample.':'Offline: saved local images and manual measurements are available.'} <a href="#plane-vertices">Trace manually without an image</a></p>
  {records===null&&!error&&<p role="status">Loading saved imagery…</p>}
  {records===null&&error&&<button onClick={()=>{setError('');setRetry(n=>n+1)}}>Retry saved imagery</button>}
  {activeEvidenceId&&records&&!records.some(row=>row.id===activeEvidenceId)&&<p role="alert">Saved source image unavailable. Measurement retains evidence ID {activeEvidenceId}.</p>}
  <div className="actions"><label>Sample roof image <select value={sample} onChange={e=>setSample(e.target.value==='b'?'b':'a')} disabled={busy||disabled}><option value="a">Synthetic A</option><option value="b">Synthetic B</option></select></label><button type="button" disabled={busy||disabled||!records} onClick={()=>void useSample()}>{busy&&!file?'Preparing imagery…':'Load sample roof image'}</button></div>
  <form onSubmit={save}><fieldset disabled={busy||disabled||records===null}>
   <div className="field"><label htmlFor="roof-image-file">Roof image file</label><input id="roof-image-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{importedManifest.current=null;setFile(event.target.files?.[0]??null);setAllowed(false);setAiAllowed(false);setSource('');setLicence('');setScale('');setProviderId('');setCapturedOn('');setAccuracy('');setLimitations('')}}/></div>
   {file?.type==='image/png'&&<label>Fill capture details from manifest (optional) <input type="file" accept=".json,application/json" onChange={e=>{const chosen=e.currentTarget.files?.[0]??null;e.currentTarget.value='';void readPilotFile(chosen,'prefill')}}/></label>}
   <div className="field"><label htmlFor="roof-image-source">Image source</label><input id="roof-image-source" value={source} onChange={event=>setSource(event.target.value)} maxLength={240}/></div>
   <div className="field"><label htmlFor="roof-image-licence">Image licence or permission</label><textarea id="roof-image-licence" value={licence} onChange={event=>setLicence(event.target.value)} maxLength={1000}/></div>
   <div className="field"><label htmlFor="roof-image-scale">Ground scale (mm/pixel)</label><input id="roof-image-scale" inputMode="decimal" value={scale} onChange={event=>setScale(event.target.value)}/></div>
   <details><summary>Optional imagery provenance</summary>
    <label>Provider image ID <input value={providerId} onChange={e=>setProviderId(e.target.value)} maxLength={120}/></label>
    <label>Image capture date <input type="date" value={capturedOn} onChange={e=>setCapturedOn(e.target.value)}/></label>
    <label>Reported horizontal accuracy (mm) <input inputMode="numeric" value={accuracy} onChange={e=>setAccuracy(e.target.value)}/></label>
    <label>Known imagery limitations <textarea value={limitations} onChange={e=>setLimitations(e.target.value)} maxLength={500}/></label>
   </details>
   <label className="check-field"><input type="checkbox" checked={allowed} onChange={event=>setAllowed(event.target.checked)}/> I confirm this is a calibrated orthorectified image and commercial display, storage and manual measurement are permitted.</label>
   <label className="check-field"><input type="checkbox" checked={aiAllowed} onChange={event=>setAiAllowed(event.target.checked)}/> The source licence also explicitly permits commercial AI analysis (recorded for proposal imports).</label>
   <button className="primary" type="submit" disabled={!file||!allowed||!source.trim()||!licence.trim()||!scaleUsable}>Save image evidence</button>
   {file&&!scaleUsable&&<p role="status">{scale.trim()?'Use a positive ground scale no greater than 1000 mm/pixel.':'Ground scale is required for image-derived dimensions.'} Manual measurements remain available.</p>}
  </fieldset></form>
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  {records!==null&&records.length>0&&<><label htmlFor="roof-image-selected">Saved image evidence</label><select id="roof-image-selected" value={selected} disabled={busy||disabled} onChange={event=>{if(mayReplace())setSelected(event.target.value)}}>{records.map(row=><option key={row.id} value={row.id}>{row.filename} · {row.sourceName}</option>)}</select></>}
  {record&&<><p className="muted">Image: {record.filename} · evidence {record.id} · provider image ID {record.capture?.providerImageId??'unknown'} · local image frame (no map CRS)</p>
   <p className="muted">Capture date: {record.capture?.capturedOn??'unknown'} · horizontal accuracy: {record.capture?.horizontalAccuracyMm===undefined?'unknown':record.capture.horizontalAccuracyMm+' mm (reported)'} · {record.capture?.limitations??'limitations unknown'}</p>
   <p className="muted">{record.widthPx} × {record.heightPx} px · {record.micrometresPerPixel/1000} mm/pixel · {record.sourceName} · {record.licence} · AI permission: {record.aiAllowed?'operator attested':'not granted'}</p>
   {url&&<><label htmlFor="image-trace-zoom">Image zoom</label><select id="image-trace-zoom" value={zoom} onChange={e=>setZoom(Number(e.target.value))}><option value={1}>Fit</option><option value={2}>2×</option><option value={3}>3×</option></select>
   <div className="trace-scroll"><svg ref={svg} className="roof-drawing trace-canvas" viewBox={'0 0 '+record.widthPx+' '+record.heightPx} role="img" aria-label="Calibrated roof image and tracing overlay" onClick={click} style={{cursor:drawing||vertex>=0?'crosshair':'default',width:(zoom*100)+'%',maxHeight:zoom===1?undefined:'none'}}>
    <image href={url} x="0" y="0" width={record.widthPx} height={record.heightPx}/>
    <polygon points={pixels.map(p=>p.x+','+p.y).join(' ')} fill="#1fb6c9" fillOpacity=".25" stroke="#1fb6c9" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    {pixels.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={Math.max(record.widthPx,record.heightPx)/100} fill={i===vertex?'#ffb548':'#fff'}/>)}
   </svg></div></>}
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
   {record.aiAllowed&&runRoofAi&&!pilotMode&&<section><h3>Detect roof with AI</h3><p>Send the selected PNG (maximum 4 MB) through Supabase to Roboflow SAM 3. One attempt may consume credits; no automatic retry. Limits: 3 attempts per 24 hours, 10 per 30 days.</p><label className="check-field"><input type="checkbox" checked={cloudConsent} disabled={busy||disabled} onChange={e=>setCloudConsent(e.target.checked)}/> I authorise third-party processing of this exact image and confirm the source licence permits it.</label><button type="button" className="primary" disabled={!online||!cloudConsent||busy||disabled||record.blob.type!=='image/png'||record.blob.size>4000000} onClick={()=>void detect()}>{aiBusy?'Detecting roof…':'Detect roof with AI'}</button></section>}
   {record.aiAllowed&&<details open={runJson?true:undefined}><summary>Import Roboflow roof candidates</summary><p>Open or paste the result JSON from the authorised SAM 3 pilot for this exact image. Select the correct building; Confidence is a model score, not measured accuracy. Low confidence or a wrong building? Reject it and trace manually. Outlines are not roof planes or pitch evidence.</p><label>Open Roboflow result file <input type="file" accept=".json,application/json" disabled={busy||disabled} onChange={e=>{const chosen=e.currentTarget.files?.[0]??null;e.currentTarget.value='';void readPilotFile(chosen,'run')}}/></label><label htmlFor="sam3-result">Roboflow pilot JSON</label><textarea id="sam3-result" rows={5} maxLength={2000000} value={runJson} disabled={busy||disabled} onChange={e=>{setRunJson(e.target.value);setReviewedOutline('')}}/>{aiError&&<p role="alert">{aiError}</p>}{aiResult&&<><p>{aiResult.candidates.length} valid candidates · {aiResult.rejected} rejected</p>{aiReference&&<button type="button" disabled={busy||disabled} onClick={()=>{if(window.confirm('Discard this candidate trace and continue manually? The saved image remains unchanged.')){editTrace('',undefined);setRunJson('')}}}>Reject candidate and trace manually</button>}{aiResult.candidates.map((c,i)=><button type="button" key={i} aria-pressed={matchingOutline&&aiReference?.candidateIndex===i} disabled={busy||disabled} onClick={()=>{editTrace(c.pixels.map(p=>p.x+','+p.y).join('\n'),{runJson,candidateIndex:i});setDrawing(false)}}>Preview candidate {i+1} ({Math.round(c.confidence*100)}%)</button>)}</>}</details>}
   <div className="actions"><button type="button" disabled={busy||disabled} aria-pressed={drawing} onClick={()=>{setVertex(-1);setDrawing(v=>!v)}}>{drawing?'Stop adding vertices':'Start adding vertices'}</button><button type="button" disabled={!trace.trim()||busy||disabled} onClick={()=>editTrace(trace.trimEnd().split('\n').slice(0,-1).join('\n'))}>Undo last vertex</button><button type="button" disabled={!trace.trim()||busy||disabled} onClick={()=>editTrace('')}>Clear trace</button></div>
   <fieldset disabled={busy||disabled}>
    <label htmlFor="edit-vertex">Edit vertex</label><select id="edit-vertex" value={vertex} onChange={e=>{setDrawing(false);setVertex(Number(e.target.value))}}>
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
    {matchingOutline?<p>Reviewing candidate {aiReference.candidateIndex+1} on this exact image. A higher score does not prove it is the right roof.</p>:<p role="alert">The AI result changed. Select a candidate from this result or clear the trace and start manually.</p>}
    <label className="check-field"><input type="checkbox" disabled={!matchingOutline||!local||busy||disabled||(pilotMode&&!comparison)} checked={matchingOutline&&reviewedOutline===traceKey} onChange={e=>setReviewedOutline(e.target.checked?traceKey:'')}/> I checked that this outline is on the correct building for this job.{pilotMode?' I also checked the field-check corner correspondence.':''}</label>
   </div>}
   <button className="primary" type="button" disabled={!local||!outlineReady||busy||disabled} onClick={()=>{if(local&&outlineReady&&onUse(record.id,local,aiReference)){setAccepted(traceKey);setDrawing(false)}}}>Use traced plane</button>
   <p className="muted">Trace is temporary until used in a measurement draft. Confirm geometry and save separately. Scale and source permissions are operator-supplied, not independently certified.</p>
  </>}
 </details>
}
