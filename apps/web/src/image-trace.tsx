import {reportFailure} from './diagnostics'
import {useEffect,useState,useRef} from 'react'
import type {FormEvent,MouseEvent} from 'react'
import {parseVertices} from '../../../packages/jobs/roof-geometry.ts'
import type {PointMm} from '../../../packages/jobs/roof-geometry.ts'
import {parseGroundScale,validateImageCalibration,traceToLocalPlane} from '../../../packages/jobs/image-trace.ts'
import type {ImageEvidence} from '../../../packages/jobs/image-trace.ts'
import {listImageEvidence,saveImageEvidence} from './job-store'
import {parseRoofOutlineRun} from '../../../packages/jobs/ai-outline.ts'
import type {HostedOutline} from '../../../packages/jobs/hosted-outline.ts'
import type {AiOutlineReference} from '../../../packages/jobs/ai-outline.ts'

export function ImageTrace({jobId,activeEvidenceId,onUse,disabled,runRoofAi}:{runRoofAi?:HostedOutline;jobId:string;activeEvidenceId?:string;onUse:(id:string,vertices:PointMm[],ai?:AiOutlineReference)=>void;disabled:boolean}){
 const [records,setRecords]=useState<ImageEvidence[]|null>(null),[selected,setSelected]=useState('')
 const [file,setFile]=useState<File|null>(null),[source,setSource]=useState(''),[licence,setLicence]=useState(''),[scale,setScale]=useState('')
 const [allowed,setAllowed]=useState(false),[aiAllowed,setAiAllowed]=useState(false),[busy,setBusy]=useState(false)
 const [message,setMessage]=useState(''),[error,setError]=useState(''),[trace,setTrace]=useState(''),[drawing,setDrawing]=useState(false),[url,setUrl]=useState('')
 const [runJson,setRunJson]=useState(''),[aiReference,setAiReference]=useState<AiOutlineReference|undefined>(undefined)
 const [cloudConsent,setCloudConsent]=useState(false),[aiBusy,setAiBusy]=useState(false)
 type Step={text:string;source?:AiOutlineReference}
 const [past,setPast]=useState<Step[]>([]),[future,setFuture]=useState<Step[]>([])
 const [vertex,setVertex]=useState(-1),[snap,setSnap]=useState(false)
 const step={text:trace,source:aiReference}
 function restoreTrace(next:Step){
  setTrace(next.text);setAiReference(next.source);setVertex(-1)
 }
 function editTrace(text:string,source=aiReference){
  setPast([...past.slice(-49),step]);setFuture([])
  restoreTrace({text,source:text.trim()?source:undefined})
 }
 const working=useRef(false)
 const svg=useRef<SVGSVGElement>(null)
 const record=records?.find(row=>row.id===selected)
 let aiResult:ReturnType<typeof parseRoofOutlineRun>|null=null,aiError=''
 if(runJson.trim()&&record){try{aiResult=parseRoofOutlineRun(runJson,record)}catch(cause){aiError=cause instanceof Error?cause.message:'Invalid AI result.'}}
 useEffect(()=>{setTrace('');setVertex(-1);setDrawing(false);setPast([]);setFuture([]);setRunJson('');setAiReference(undefined);setCloudConsent(false)},[selected])
 useEffect(()=>{
  let active=true
  listImageEvidence(jobId).then(rows=>{if(active){setRecords(rows);setSelected(rows.find(row=>row.id===activeEvidenceId)?.id??rows[0]?.id??'')}},()=>{if(active)setError('Image evidence could not be loaded.')})
  return()=>{active=false}
 },[jobId,activeEvidenceId])
 useEffect(()=>{
  if(!record){setUrl('');return}
  const objectUrl=URL.createObjectURL(record.blob)
  setUrl(objectUrl);return()=>URL.revokeObjectURL(objectUrl)
 },[record])
 async function detect(){
  if(!record||!runRoofAi||!cloudConsent||working.current||disabled)return
  working.current=true;setBusy(true);setAiBusy(true);setError('');setTrace('');setVertex(-1);setDrawing(false);setPast([]);setFuture([]);setRunJson('');setAiReference(undefined);setCloudConsent(false)
  try{const raw=await runRoofAi(record,true);setRunJson(raw);setMessage('AI candidates received. Review before using.')}
  catch(cause){reportFailure('inference');setError(cause instanceof Error?cause.message:'AI request failed.')}
  finally{working.current=false;setBusy(false);setAiBusy(false)}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(working.current||disabled||!file||!records)return
  working.current=true;setBusy(true);setError('');setMessage('')
  try{
   if(!allowed||!source.trim()||!licence.trim())throw Error('Confirm image source and measurement rights first.')
   if(file.size<1||file.size>10000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Use a PNG, JPEG or WebP raster under 10 MB.')
   const bitmap=await createImageBitmap(file)
   const widthPx=bitmap.width,heightPx=bitmap.height
   bitmap.close()
   const c={widthPx,heightPx,micrometresPerPixel:parseGroundScale(scale),sourceName:source.trim(),licence:licence.trim(),displayAndMeasureAllowed:allowed,aiAllowed}
   validateImageCalibration(c)
   const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
   const next:ImageEvidence={...c,id:crypto.randomUUID(),jobId,createdAt:new Date().toISOString(),filename:file.name,sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''),blob:file}
   await saveImageEvidence(next)
   setRecords([next,...records]);setSelected(next.id);setTrace('');setDrawing(false);setMessage('Image evidence saved on this device')
  }catch(cause){reportFailure('image');setError(cause instanceof Error?cause.message:'Could not save image evidence.')}
  finally{working.current=false;setBusy(false)}
 }
 let pixels:PointMm[]=[],local:PointMm[]|null=null,validation=''
 if(trace.trim()&&record){
  try{pixels=parseVertices(trace);local=traceToLocalPlane(record,pixels)}catch(cause){validation=cause instanceof Error?cause.message:'Invalid trace.'}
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
 return <details className="image-trace"><summary>Calibrated image tracing</summary>
  <p>Use only an orthorectified raster with a known ground scale and permission for commercial storage, display and measurement. Pixels map to a local image frame, not a georeferenced map. Connected mode can send a permitted PNG to Roboflow only with explicit consent for each request. Local mode supports importing pilot results.</p>
  <form onSubmit={save}><fieldset disabled={busy||disabled||records===null}>
   <div className="field"><label htmlFor="roof-image-file">Roof image file</label><input id="roof-image-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>setFile(event.target.files?.[0]??null)}/></div>
   <div className="field"><label htmlFor="roof-image-source">Image source</label><input id="roof-image-source" value={source} onChange={event=>setSource(event.target.value)} maxLength={240}/></div>
   <div className="field"><label htmlFor="roof-image-licence">Image licence or permission</label><textarea id="roof-image-licence" value={licence} onChange={event=>setLicence(event.target.value)} maxLength={1000}/></div>
   <div className="field"><label htmlFor="roof-image-scale">Ground scale (mm/pixel)</label><input id="roof-image-scale" inputMode="decimal" value={scale} onChange={event=>setScale(event.target.value)}/></div>
   <label className="check-field"><input type="checkbox" checked={allowed} onChange={event=>setAllowed(event.target.checked)}/> I confirm this is a calibrated orthorectified image and commercial display, storage and manual measurement are permitted.</label>
   <label className="check-field"><input type="checkbox" checked={aiAllowed} onChange={event=>setAiAllowed(event.target.checked)}/> The source licence also explicitly permits commercial AI analysis (recorded for proposal imports).</label>
   <button className="primary" type="submit" disabled={!file||!allowed||!source.trim()||!licence.trim()||!scale.trim()}>Save image evidence</button>
  </fieldset></form>
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  {records!==null&&records.length>0&&<><label htmlFor="roof-image-selected">Saved image evidence</label><select id="roof-image-selected" value={selected} disabled={busy||disabled} onChange={event=>{setSelected(event.target.value);setTrace('');setDrawing(false)}}>{records.map(row=><option key={row.id} value={row.id}>{row.filename} · {row.sourceName}</option>)}</select></>}
  {record&&<><p className="muted">{record.widthPx} × {record.heightPx} px · {record.micrometresPerPixel/1000} mm/pixel · {record.sourceName} · AI permission: {record.aiAllowed?'operator attested':'not granted'}</p>
   {url&&<svg ref={svg} className="roof-drawing trace-canvas" viewBox={'0 0 '+record.widthPx+' '+record.heightPx} role="img" aria-label="Calibrated roof image and tracing overlay" onClick={click} style={{cursor:drawing||vertex>=0?'crosshair':'default'}}>
    <image href={url} x="0" y="0" width={record.widthPx} height={record.heightPx}/>
    <polygon points={pixels.map(p=>p.x+','+p.y).join(' ')} fill="#1fb6c9" fillOpacity=".25" stroke="#1fb6c9" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    {pixels.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={Math.max(record.widthPx,record.heightPx)/100} fill={i===vertex?'#ffb548':'#fff'}/>)}
   </svg>}
   {record.aiAllowed&&runRoofAi&&<section><h3>Detect roof with AI</h3><p>Send the selected PNG (maximum 4 MB) through Supabase to Roboflow SAM 3. One attempt may consume credits; no automatic retry. Limits: 3 attempts per 24 hours, 10 per 30 days.</p><label className="check-field"><input type="checkbox" checked={cloudConsent} disabled={busy||disabled} onChange={e=>setCloudConsent(e.target.checked)}/> I authorise third-party processing of this exact image and confirm the source licence permits it.</label><button type="button" className="primary" disabled={!cloudConsent||busy||disabled||record.blob.type!=='image/png'||record.blob.size>4000000} onClick={()=>void detect()}>{aiBusy?'Detecting roof…':'Detect roof with AI'}</button></section>}
   {record.aiAllowed&&<details open={runJson?true:undefined}><summary>Import Roboflow roof candidates</summary><p>Paste the result JSON from the authorised SAM 3 pilot for this exact image. Select the correct building; confidence is a model score, not measured accuracy. Outlines are not roof planes or pitch evidence.</p><label htmlFor="sam3-result">Roboflow pilot JSON</label><textarea id="sam3-result" rows={5} maxLength={2000000} value={runJson} disabled={busy||disabled} onChange={e=>{setRunJson(e.target.value);setAiReference(undefined)}}/>{aiError&&<p role="alert">{aiError}</p>}{aiResult&&<><p>{aiResult.candidates.length} valid candidates · {aiResult.rejected} rejected</p>{aiResult.candidates.map((c,i)=><button type="button" key={i} disabled={busy||disabled} onClick={()=>{editTrace(c.pixels.map(p=>p.x+','+p.y).join('\n'),{runJson,candidateIndex:i});setDrawing(false)}}>Preview candidate {i+1} ({Math.round(c.confidence*100)}%)</button>)}</>}</details>}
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
   <button className="primary" type="button" disabled={!local||busy||disabled} onClick={()=>{if(local){onUse(record.id,local,aiReference);setDrawing(false)}}}>Use traced plane</button>
   <p className="muted">Trace is temporary until used in a measurement draft. Confirm geometry and save separately. Scale and source permissions are operator-supplied, not independently certified.</p>
  </>}
 </details>
}
