import {TakeoffDiagnostics} from './takeoff-diagnostics'
import type {QuoteRepair} from './quote-repair'
import {missingRoofInputs,type RoofInput} from '../../../packages/jobs/roof-3d.ts'
import {MeasuredRuns} from './measured-runs'
import {useEffect,useState,useRef} from 'react'
import {deriveRoofTakeoff} from '../../../packages/jobs/roof-takeoff.ts'
import type {RoofTakeoff,TakeoffRevision,TakeoffSettings} from '../../../packages/jobs/roof-takeoff.ts'
import type {RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import {DraftEstimate} from './draft-estimate'
import {SavedMaterialSummaries} from './saved-material-summaries'
import type {MaterialProfile} from '../../../packages/jobs/estimate.ts'
import {materialSummary} from '../../../packages/jobs/material-summary.ts'
import {takeoffRelease,profileChannel,listMaterialProfiles,listTakeoffs,saveTakeoff,listRoofMeasurements} from './job-store'
const metres=(mm:number)=>(mm/1000).toFixed(2)+' m'
const formatMm=new Intl.NumberFormat('en-AU',{maximumFractionDigits:0})
function Layout({result,pitches}:{result:RoofTakeoff;pitches:readonly (number|null)[]}){
 const [selected,setSelected]=useState<number|null>(null)
 const highlighted=result.planes.some(p=>p.planeIndex===selected)?selected:null
 const label=highlighted===null?'Derived sheet layout':'Derived sheet layout: plane '+(highlighted+1)+' highlighted'
 const points=result.planes.flatMap(p=>p.sheets.flatMap(s=>s.polygon))
 const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y))
 const scale=Math.min(280/Math.max(1,maxX-minX),180/Math.max(1,maxY-minY))
 const x=(v:number)=>160+(v-(minX+maxX)/2)*scale,y=(v:number)=>110-(v-(minY+maxY)/2)*scale
 return <><svg className="roof-drawing" viewBox="0 0 320 220" role="img" aria-label={label}>
 {result.planes.flatMap(p=>p.sheets.map((s,i)=><polygon key={p.planeIndex+':'+i} points={s.polygon.map(v=>x(v.x)+','+y(v.y)).join(' ')} opacity={highlighted===null||highlighted===p.planeIndex?1:.32} fill={i%2?'#28515b':'#3c7989'} stroke="#a0b8d0" strokeWidth=".7"/>))}
 {result.edges.map((e,i)=><line key={i} x1={x(e.a.x)} y1={y(e.a.y)} x2={x(e.b.x)} y2={y(e.b.y)} stroke={e.kind==='valley'?'#9eb5d1':e.kind==='ridge'||e.kind==='hip'?'#fff':'#1fb6c9'} strokeDasharray={e.kind==='unknown'||e.kind==='transition'?'3 2':undefined} strokeWidth="1.3"/>)}
 </svg>
 <section className="takeoff-plane-summary" aria-label="Draft stock by plane">
  <h3>Draft stock by plane</h3>
  {result.planes.length>1&&<button type="button" aria-pressed={highlighted===null} onClick={()=>setSelected(null)}>Show all planes</button>}
  <ul>{result.planes.map(({planeIndex,sheets})=>{
   const pitch=pitches[planeIndex],total=sheets.reduce((sum,s)=>sum+s.lengthMm,0)
   return <li key={planeIndex}><div><strong>Plane {planeIndex+1}</strong><span>{pitch==null?'Pitch unknown':pitch/100+'° pitch'} · {sheets.length} {sheets.length===1?'blank':'blanks'}</span><span>{formatMm.format(total)} mm stock</span></div>
    {result.planes.length>1&&<button type="button" aria-pressed={highlighted===planeIndex} onClick={()=>setSelected(planeIndex)}>Inspect plane {planeIndex+1}</button>}
   </li>
  })}</ul>
 </section></>
}
export function AutomaticTakeoff({jobId,measurement,geometryDirty,releaseId,onEditPlane}:{onEditPlane:(plane:number,input:RoofInput)=>void;releaseId?:string;jobId:string;measurement?:RoofMeasurementRevision;geometryDirty:boolean}){
 const [history,setHistory]=useState<TakeoffRevision[]|null>(null),[cover,setCover]=useState(''),[allowance,setAllowance]=useState('50'),[lap,setLap]=useState('5')
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const [profiles,setProfiles]=useState<MaterialProfile[]>([])
 const [profileId,setProfileId]=useState('')
 const [profileRefresh,setProfileRefresh]=useState(0)
 const selectedProfile=profiles.find(p=>p.id===profileId)
 const staleWidth=!!profileId&&(!selectedProfile||String(selectedProfile.coverWidthMm)!==cover)
 useEffect(()=>{
  let generation=0
  const refresh=()=>{
   const request=++generation
   listMaterialProfiles().then(rows=>{if(request===generation)setProfiles(rows)},()=>{
    if(request===generation){setProfiles([]);setError('Material profiles could not be loaded.')}
   })
  }
  let channel:BroadcastChannel|undefined
  try{channel=new BroadcastChannel(profileChannel);channel.onmessage=refresh}catch{/* focus fallback */}
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  refresh()
  return()=>{generation++;channel?.close();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[jobId,profileRefresh])
 const running=useRef(false)
 useEffect(()=>{
  let active=true
  listTakeoffs(jobId).then(rows=>{if(active){setHistory(rows);const last=rows.find(r=>r.measurementId===measurement?.id)??rows[0];if(last){setCover(String(last.settings.coverWidthMm));setAllowance(String(last.settings.blankAllowanceMm));setLap(String(last.settings.cappingAllowanceBasisPoints/100))}setMessage('')}},()=>{if(active)setError('Takeoff history could not be loaded.')})
  return()=>{active=false}
 },[jobId,measurement?.id])
 const saved=history?.find(r=>r.measurementId===measurement?.id)
 const [check,setCheck]=useState<{takeoffId:string;link?:string;failed?:boolean}>()
 const checked=check&&check.takeoffId===saved?.id?check:undefined
 const link=checked?.link
 useEffect(()=>{
  let active=true
  if(saved)takeoffRelease(saved).then(
   link=>{if(active)setCheck({takeoffId:saved.id,link})},
   ()=>{if(active)setCheck({takeoffId:saved.id,failed:true})}
  )
  return()=>{active=false}
 },[saved?.id])
 const planes=measurement?.planes??(measurement?[{vertices:measurement.vertices,pitchCentidegrees:measurement.pitchCentidegrees}]:[])
 const labels:Record<RoofInput,string>={pitch:'pitch',fall:'fall direction',anchor:'first vertex elevation'}
 const missing=missingRoofInputs(planes)
 let result:RoofTakeoff|null=null,settings:TakeoffSettings|null=null,validation=''
 if(measurement&&cover.trim()&&allowance.trim()&&lap.trim()){
  try{
   if(!/^\d+$/.test(cover.trim())||!/^\d+$/.test(allowance.trim())||!/^\d+(?:\.\d{1,2})?$/.test(lap.trim()))throw Error('Use whole millimetres and a percentage with at most two decimals.')
   settings={coverWidthMm:Number(cover),blankAllowanceMm:Number(allowance),cappingAllowanceBasisPoints:Math.round(Number(lap)*100)}
   result=deriveRoofTakeoff(planes,settings)
  }catch(cause){validation=cause instanceof Error?cause.message:'Takeoff unavailable.'}
 }
 const needsLink=!!checked&&!checked.failed&&!!releaseId&&link!==releaseId
 const same=!needsLink&&!!saved&&!!settings&&saved.settings.coverWidthMm===settings.coverWidthMm&&saved.settings.blankAllowanceMm===settings.blankAllowanceMm&&saved.settings.cappingAllowanceBasisPoints===settings.cappingAllowanceBasisPoints
 const takeoffRepair:QuoteRepair|undefined=geometryDirty
  ?{message:'Save or discard the roof edits before updating this quote.',label:'Review roof measurement',target:'plane-vertices'}
  :missing.length
   ?{message:'The saved roof has missing measurements. Complete those before recalculating.',label:'Review missing measurements',target:'takeoff-missing-inputs'}
   :staleWidth
    ?{message:'The material profile cover width changed. Update the takeoff inputs and save a new takeoff.',label:'Review takeoff profile',target:'takeoff-profile'}
    :!same
     ?{message:'Save a takeoff for the current roof and stock settings before updating this estimate.',label:'Review roof takeoff',target:'job-stage-materials'}
     :undefined
 async function downloadSummary(){
  if(!measurement||!same||!saved||geometryDirty||staleWidth||running.current)return
  running.current=true;setBusy(true);setError('');setMessage('')
  try{
   const [roofs,takeoffs,currentProfiles]=await Promise.all([listRoofMeasurements(jobId),listTakeoffs(jobId),profileId?listMaterialProfiles():[]])
   if(profileId&&currentProfiles.find(p=>p.id===profileId)?.coverWidthMm!==saved.settings.coverWidthMm){setProfileRefresh(n=>n+1);throw Error('Material profile changed before export. Review the latest cover width.')}
   if(roofs[0]?.id!==measurement.id||takeoffs[0]?.id!==saved.id)throw Error('Saved revisions changed. Reopen the job before exporting.')
   const text=materialSummary(roofs[0],takeoffs[0])+'Local measurement release '+(await takeoffRelease(saved)??'missing on this device. Draft only. Not approved for manufacture.')+'\n'
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
   link.download='sheet-set-draft-'+saved.id+'.txt'
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000)
   setMessage('Draft material summary prepared.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not prepare material summary.')}
  finally{running.current=false;setBusy(false)}
 }
 async function save(){
  if(!measurement||geometryDirty||!settings||!result||!history||staleWidth||running.current)return
  running.current=true;setBusy(true);setError('');setMessage('')
  try{const next=await saveTakeoff(jobId,measurement,history[0]?.revision??0,settings,releaseId,profileId||undefined);setHistory([next,...history]);setMessage('Takeoff saved for measurement revision '+measurement.revision)}
  catch(cause){setError(cause instanceof Error?cause.message:'Could not save takeoff.');if(profileId)setProfileRefresh(n=>n+1)}
  finally{running.current=false;setBusy(false)}
 }
 return <details id="job-stage-materials" className="draft-takeoff"><summary>Automatic roof takeoff</summary>
 <p>convex-strip-v1 · Unverified profile, overhang and capping rules. Allowances are draft inputs only. Final cuts unavailable.</p>
 <p>Derived from the latest saved roof geometry. Convex pitched planes only. Sheet lengths are conservative stock blanks covering each strip's full slope extent, rounded up to a whole mm, plus the explicit blank allowance. Not final cut dimensions or manufacturer-approved quantities.</p>
 {!measurement?<p>Save a roof measurement first.</p>:<>
 <p className="storage-status">Measurement revision {measurement.revision} · Draft only · Device storage</p>
 {geometryDirty&&<p role="alert">Save or discard the roof edits before saving a new takeoff. The displayed result uses the last saved geometry.</p>}
 {history?.length&&history[0]!.measurementId!==measurement.id?<p>Previous takeoff belongs to an older geometry revision. Recalculate before use: takeoff r{history[0]!.revision} uses measurement r{history[0]!.measurementRevision}, not r{measurement.revision}.</p>:null}
 <fieldset disabled={busy||history===null}>
 <label htmlFor="takeoff-profile">Use material profile</label><select id="takeoff-profile" value={profileId} onChange={e=>{setProfileId(e.target.value);const p=profiles.find(v=>v.id===e.target.value);if(p)setCover(String(p.coverWidthMm));setMessage('')}}><option value="">Manual cover width</option>{profileId&&!selectedProfile&&<option value={profileId}>Selected profile unavailable</option>}{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
 <div className="field"><label htmlFor="auto-cover">Profile cover width (mm)</label><input id="auto-cover" inputMode="numeric" value={cover} onChange={e=>{setCover(e.target.value);setProfileId('');setMessage('')}}/></div>
 {staleWidth&&<><p role="alert">{selectedProfile?`Cover width changed from ${cover} mm to ${selectedProfile.coverWidthMm} mm. The quantities below still use the old width.`:'Selected material profile is unavailable. Choose another profile or enter a manual cover width.'}</p>
 {selectedProfile&&<button type="button" onClick={()=>{setCover(String(selectedProfile.coverWidthMm));setError('');setMessage('')}}>Use updated cover width</button>}</>}
 <div className="field"><label htmlFor="auto-allowance">Stock blank allowance (mm)</label><input id="auto-allowance" inputMode="numeric" value={allowance} onChange={e=>{setAllowance(e.target.value);setMessage('')}}/></div>
 <div className="field"><label htmlFor="auto-lap">Ridge and hip capping allowance (%)</label><input id="auto-lap" inputMode="decimal" value={lap} onChange={e=>{setLap(e.target.value);setMessage('')}}/></div>
 {validation&&<p role="alert">{validation}</p>}
 {!validation&&missing.length>0&&<section aria-label="Missing roof measurements" id="takeoff-missing-inputs" tabIndex={-1}>
  <p>Complete pitch, fall direction and shared-datum elevations for every plane first.</p>
  <ul>{missing.map(({plane,missing:fields})=><li key={plane}>Plane {plane+1} is missing {fields.map(field=>labels[field]).join(', ')}. <button type="button" disabled={geometryDirty||busy}
   onClick={()=>onEditPlane(plane,fields[0]!)}>Enter {labels[fields[0]!]} for plane {plane+1}</button></li>)}</ul>
 </section>}
 {settings&&!result&&<TakeoffDiagnostics roof={measurement} settings={settings}/>}
 {result&&history?.[0]&&history[0].measurementId!==measurement.id&&<p>Draft quantity change vs takeoff r{history[0].revision}: {result.sheetCount-history[0].result.sheetCount} sheets · {metres(result.totalSheetLengthMm-history[0].result.totalSheetLengthMm)} stock length. Uses current draft settings, not a replacement for the saved takeoff.</p>}
 {result&&<><Layout key={measurement.id} result={result} pitches={(measurement.planes??[measurement]).map(p=>p.pitchCentidegrees)}/><dl className="roof-results"><div><dt>Stock sheet count</dt><dd>{result.sheetCount} sheets</dd></div><div><dt>Total stock length</dt><dd>{metres(result.totalSheetLengthMm)}</dd></div><div><dt>Ridge/hip capping estimate</dt><dd>{metres(result.cappingEstimateMm)}</dd></div></dl>
 {(result.edgeTotalsMm.unknown>0||result.edgeTotalsMm.transition>0)&&<p role="alert">Incomplete edge classification. Capping includes only classified ridge and hip lengths. Unresolved edges are excluded.</p>}
 <h3>Derived edge lengths</h3><dl>{Object.entries(result.edgeTotalsMm).map(([kind,length])=><div key={kind}><dt>{kind}</dt><dd>{metres(length)}</dd></div>)}</dl>
 <p className="muted">Unknown and transition edges require operator classification. Eave length is geometric only; gutters, flashings, valley materials, fasteners, minimum pitch, laps and profile constraints are not inferred.</p>
 <details><summary>Stock blank schedule</summary>{result.planes.map(p=><section key={p.planeIndex}><h4>Plane {p.planeIndex+1}</h4><ol>{p.sheets.map(s=><li key={s.number}>{s.lengthMm} mm</li>)}</ol></section>)}</details></>}
 {needsLink&&<p>New measurement release available. Save a new takeoff revision to use it.</p>}
 <button className="primary" type="button" disabled={!result||geometryDirty||staleWidth||same} onClick={()=>void save()}>Save takeoff draft</button>
 {saved&&<><button type="button" disabled={!result||geometryDirty||staleWidth||!same} onClick={()=>void downloadSummary()}>Download draft material summary</button>
 <p>Plain text includes job and revision IDs, geometry and stock lengths. Keep the file private.</p></>}
 </fieldset>
 {!!history?.length&&<SavedMaterialSummaries jobId={jobId} history={history}/>}
 {saved&&<>
 <p>Saved takeoff revision {saved.revision} · measurement revision {saved.measurementRevision} · {saved.algorithm}</p>
 {!checked?<p>Checking local measurement sign-off…</p>:checked.failed?
  <p role="alert">Cannot verify local measurement sign-off. Draft only. Not approved for manufacture.</p>:link?
  <p>Linked measurement release r{link.split(':').at(-1)} · Device only. Not approved for manufacture.</p>:
  <p role="status">Measurement sign-off missing on this device for this takeoff. Sync transfers drafts and quotes without sign-offs. Not approved for manufacture.</p>}
 </>}
 <MeasuredRuns key={measurement.id} roof={measurement} blocked={geometryDirty}/>
 <DraftEstimate jobId={jobId} takeoff={history?.[0]?.measurementId===measurement.id?history[0]:undefined} profiles={profiles} blocked={geometryDirty||staleWidth||!same||busy} takeoffRepair={takeoffRepair}/>
 </>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 </details>
}
