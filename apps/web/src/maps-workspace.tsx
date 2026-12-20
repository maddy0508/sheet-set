import {archiveSource,fetchArchiveImage,inArchivePilotArea,inBundledEchucaCoverage,publicEchucaArchive,verifyBundledArchive} from '../../../packages/jobs/aerial-archive.ts'
import type {MapImage} from '../../../packages/jobs/map-image-footprint.ts'
import {reportFailure} from './diagnostics'
import {useEffect,useRef,useState} from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {manualLocator,searchAddress,GNAF_ATTRIBUTION,GNAF_MAIL_RESTRICTION} from '../../../packages/jobs/address-search.ts'
import type {AddressCandidate,Locator,PropertyLocationRevision} from '../../../packages/jobs/address-search.ts'
import type {JobRecord} from '../../../packages/jobs/jobs'
import {listPropertyLocations,savePropertyLocation} from './job-store'
import {RoofMeasurement} from './roof-measurement'
import type {HostedOutline} from '../../../packages/jobs/hosted-outline.ts'

function MapViewport({online,location,picking,onPick,image,archived}:{archived?:boolean;image?:MapImage;online:boolean;location:Locator|null;picking:boolean;onPick:(lng:number,lat:number)=>void}){
 const container=useRef<HTMLDivElement>(null)
 const map=useRef<maplibregl.Map|null>(null)
 const marker=useRef<maplibregl.Marker|null>(null)
 const mode=useRef(picking),callback=useRef(onPick)
 const [status,setStatus]=useState('Loading general map…')
 const [attempt,retry]=useState(0)
 const offlineImage=!online&&!!image
 const [imageVisible,setImageVisible]=useState(false)
 useEffect(()=>{mode.current=picking;callback.current=onPick;if(map.current)map.current.getCanvas().style.cursor=picking?'crosshair':''},[picking,onPick])
 useEffect(()=>{
  if((!online&&!offlineImage)||!container.current)return
  let instance:maplibregl.Map|undefined
  let active=true
  setStatus(offlineImage?'Offline · loading saved aerial imagery…':'Loading general map…')
  try{
   instance=new maplibregl.Map({container:container.current,style:offlineImage?{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#102028'}}]}:'https://tiles.openfreemap.org/styles/liberty',center:[144.28,-36.76],zoom:8,maxZoom:20,attributionControl:{compact:true}})
   map.current=instance
   instance.getCanvas().style.cursor=mode.current?'crosshair':''
   instance.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right')
   instance.on('load',()=>{if(active)setStatus(offlineImage?'Offline · loading saved aerial imagery…':'General map · not aerial imagery')})
   instance.on('error',()=>{if(active){reportFailure('map');setStatus('Map service unavailable or incomplete. You can still trace the roof manually or enter a numeric location.')}})
   instance.on('click',event=>{if(mode.current)callback.current(event.lngLat.lng,event.lngLat.lat)})
  }catch{reportFailure('map');setStatus('Map renderer unavailable. You can still trace the roof manually or enter a numeric location.')}
  const observer=new ResizeObserver(()=>instance?.resize());observer.observe(container.current)
  return()=>{active=false;observer.disconnect();marker.current?.remove();marker.current=null;instance?.remove();map.current=null}
 },[online,offlineImage,attempt])
 useEffect(()=>{
  const instance=map.current
  if(!instance)return
  marker.current?.remove();marker.current=null
  if(location){marker.current=new maplibregl.Marker({color:'#1fb6c9'}).setLngLat([location.longitude,location.latitude]).addTo(instance);instance.jumpTo({center:[location.longitude,location.latitude],zoom:17})}
 },[location,online,offlineImage,attempt])
 useEffect(()=>{
  const instance=map.current
  setImageVisible(false)
  if(!image||!instance)return
  const id='local-capture'
  const url=URL.createObjectURL(image.blob)
  const drawn=()=>{if(instance.getSource(id)&&instance.isSourceLoaded(id))setImageVisible(true)}
  const attach=()=>{
   try{
    instance.on('sourcedata',drawn)
    instance.on('idle',drawn)
    instance.addSource(id,{type:'image',url,coordinates:image.corners})
    instance.addLayer({id,type:'raster',source:id,paint:{'raster-fade-duration':0}})
   }catch{
    setStatus('Saved image could not be drawn on the map. The capture editor remains available.')
   }
  }
  if(instance.isStyleLoaded())attach()
  else instance.once('load',attach)
  return()=>{
   instance.off('load',attach)
   instance.off('sourcedata',drawn)
   instance.off('idle',drawn)
   if(map.current===instance){
    if(instance.getLayer(id))instance.removeLayer(id)
    if(instance.getSource(id))instance.removeSource(id)
   }
   URL.revokeObjectURL(url)
  }
 },[image,online,offlineImage,attempt])
 return <section className="map-viewport" aria-label="Property map">
   <div ref={container} className="map-canvas" hidden={!online&&!offlineImage}/>
   <div className="map-status">
   {!online&&!offlineImage&&<p className="empty">Offline — general map unavailable. Saved locations and manual entry remain available.</p>}
   {(online||offlineImage)&&<p className="storage-status" role="status">{imageVisible?(archived?'Archive aerial · October 2015 · display only':'Saved aerial crop overlaid · display only'):status}</p>}
   {imageVisible&&archived&&<p className="caption">{archiveSource.provider} · <a href={archiveSource.licence} target="_blank" rel="noreferrer">CC BY 3.0 AU</a> · RGB crop from the source, positioned for display.</p>}
   <p className="caption">Street context: OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors. Not a measurement source.</p>
   {online&&status.includes('unavailable')&&<button onClick={()=>retry(n=>n+1)}>Retry map</button>}
   </div>
 </section>
}
export function MapsWorkspace({rows,initialJobId,online,allowMapSample,onLocationDirty,onRoofDirty,onOpenJob,onNewJob,runRoofAi}:{allowMapSample?:boolean;rows:JobRecord[];initialJobId:string|null;online:boolean;onLocationDirty:(dirty:boolean)=>void;onRoofDirty:(dirty:boolean)=>void;onOpenJob:(record:JobRecord)=>void;onNewJob:()=>void;runRoofAi?:HostedOutline}){
 const [selected,setSelected]=useState(initialJobId??rows.find(r=>r.job.status!=='archived')?.job.id??'')
 const job=rows.find(r=>r.job.id===selected)
 const [capture,setCapture]=useState<{mode:'manual'|'image';sample?:string}>()
 const [mapImage,setMapImage]=useState<MapImage>()
 const [roofDirty,setRoofDirty]=useState(false)
 const roofSheet=useRef<HTMLElement>(null),lastCaptureButton=useRef<HTMLElement|null>(null)
 const [candidate,setCandidate]=useState<Locator|null>(null)
 const [picking,setPicking]=useState(false)
 const [toolsOpen,setToolsOpen]=useState(!!initialJobId||!online)
 useEffect(()=>{if(!online)setToolsOpen(true)},[online])
 const [error,setError]=useState('')
 const [query,setQuery]=useState(job?.property.address??'')
 const [results,setResults]=useState<AddressCandidate[]|null>(null)
 const [truncated,setTruncated]=useState(false)
 const [history,setHistory]=useState<PropertyLocationRevision[]|null>(null)
 const [busy,setBusy]=useState(false),[saving,setSaving]=useState(false)
 const [message,setMessage]=useState('')
 const [lat,setLat]=useState(''),[lng,setLng]=useState('')
 const generation=useRef(0)
 const latest=history?.[0]
 const appliedLng=candidate?String(candidate.longitude):'',appliedLat=candidate?String(candidate.latitude):''
 const coordinatesEdited=!!job&&(lng.trim()!==appliedLng||lat.trim()!==appliedLat)
 const candidateChanged=!!job&&!!candidate&&(!latest||latest.jobAddress!==job.property.address||candidate.longitude!==latest.longitude||candidate.latitude!==latest.latitude||candidate.addressId!==latest.addressId||candidate.source!==latest.source||candidate.address!==latest.address)
 const changed=coordinatesEdited||candidateChanged
 const confirmedSampleLocation=job&&latest?.jobId===job.job.id&&latest.jobAddress===job.property.address&&latest.source==='gnaf-address'&&!changed&&!busy&&!saving?latest.id:undefined
 function openCapture(mode:'manual'|'image',sample?:string){
  if(roofDirty&&!window.confirm('Switch capture mode? Only manual inputs marked as kept in this browser can be restored.'))return
  lastCaptureButton.current=document.activeElement as HTMLElement|null
  setToolsOpen(false);setPicking(false);setCapture({mode,sample})
 }
 function closeCapture(){
  if(roofDirty&&!window.confirm('Close roof capture? Saved measurements are unchanged. Only manual inputs marked as kept in this browser can be restored.'))return
  setCapture(undefined)
  requestAnimationFrame(()=>lastCaptureButton.current?.focus())
 }
 useEffect(()=>{if(capture)roofSheet.current?.querySelector('h2')?.focus()},[capture])
 function allowCoordinateReplacement(action:string){return !coordinatesEdited||window.confirm(action)}

 useEffect(()=>{
  const gen=++generation.current
  setCandidate(null);setPicking(false);setError('');setMessage('');setResults(null);setTruncated(false);setBusy(false);setLat('');setLng('');setHistory(null);setQuery(job?.property.address??'')
  if(!job)return
  listPropertyLocations(job.job.id).then(saved=>{if(generation.current===gen){setHistory(saved);if(saved[0]?.jobAddress===job.property.address){setCandidate(saved[0]);setLat(String(saved[0].latitude));setLng(String(saved[0].longitude))}}},()=>{if(generation.current===gen)setError('Saved property location could not be loaded.')})
  return()=>{generation.current++}
 },[job?.job.id,job?.property.address])
 function choose(value:Locator){setCandidate(value);setLng(String(value.longitude));setLat(String(value.latitude));setError('');setMessage('');setPicking(false);setResults(null);if(job)setToolsOpen(true)}
 function pick(longitude:number,latitude:number){try{choose(manualLocator(job?.property.address??query,longitude,latitude))}catch(cause){setError(cause instanceof Error?cause.message:'Invalid location.')}}
 async function search(){
  if(!online||busy||!query.trim())return
  if(changed&&!window.confirm('Discard unconfirmed property location and search again?'))return
  const gen=generation.current
  setBusy(true);setError('');setMessage('');setResults(null);setTruncated(false);setPicking(false)
  // A failed or empty search must not erase the last confirmed point.
  const confirmed=latest?.jobAddress===job?.property.address?latest:null
  setCandidate(confirmed??null);setLng(confirmed?String(confirmed.longitude):'');setLat(confirmed?String(confirmed.latitude):'')
  try{const found=await searchAddress(query);if(generation.current===gen){setResults(found.candidates);setTruncated(found.truncated)}}catch(cause){if(generation.current===gen){reportFailure('address');setError(cause instanceof Error?cause.message:'Address search unavailable.')}}finally{if(generation.current===gen)setBusy(false)}
 }
 async function confirm(){
  if(!job||!candidate||history===null||busy||coordinatesEdited||!candidateChanged)return
  if(candidate.source==='gnaf-address'&&candidate.qualityCode==='review'&&!window.confirm('This search result is approximate. Have you checked that the selected address and point match the job?'))return
  const gen=generation.current
  setBusy(true);setSaving(true);setError('');setMessage('')
  try{const next=await savePropertyLocation(job.job.id,job.property.address,latest?.revision??0,candidate);if(generation.current===gen){setHistory([next,...history]);setCandidate(next);setMessage('Location revision '+next.revision+' saved on this device')}}catch(cause){if(generation.current===gen)setError(cause instanceof Error?cause.message:'Location could not be saved.')}finally{setSaving(false);if(generation.current===gen)setBusy(false)}
 }
 useEffect(()=>{onLocationDirty(changed);return()=>onLocationDirty(false)},[changed,onLocationDirty])
 useEffect(()=>{onRoofDirty(roofDirty);return()=>onRoofDirty(false)},[roofDirty,onRoofDirty])
 useEffect(()=>{if(!changed)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[changed])
 const toolsToggle=<button className={job?'primary':'map-tools-toggle primary'} aria-expanded={toolsOpen} aria-controls="map-tools" onClick={()=>setToolsOpen(v=>!v)}>{toolsOpen?'Hide property tools':'Property tools'}</button>
 const confirmedPoint=job&&latest?.jobId===job.job.id&&latest.jobAddress===job.property.address&&!changed?[latest.longitude,latest.latitude] as [number,number]:undefined
 const bundled=!!confirmedPoint&&inBundledEchucaCoverage(confirmedPoint)
 // The archive server returns 403 from the test environment. Do not present an
 // unqualified live service by default; bundled licensed coverage works now.
 const archiveLookup=import.meta.env.VITE_ENABLE_MDBA_ARCHIVE_LOOKUP==='true'&&online&&!!confirmedPoint&&inArchivePilotArea(confirmedPoint)
 const archiveEligible=bundled||archiveLookup
 const archiveKey=archiveEligible?JSON.stringify([job!.job.id,latest!.id]):''
 const archiveAbort=useRef<AbortController|undefined>(undefined)
 const [archive,setArchive]=useState<{key:string;image?:MapImage;status:string;loading?:boolean}|undefined>()
 const visibleArchive=archiveKey&&archive?.key===archiveKey?archive:undefined
 useEffect(()=>{
  setArchive(previous=>previous?.key===archiveKey?previous:undefined)
  return()=>{archiveAbort.current?.abort();archiveAbort.current=undefined}
 },[archiveKey])
 async function loadArchive(){
  if(!confirmedPoint||!archiveKey||archiveAbort.current)return
  const controller=new AbortController()
  archiveAbort.current=controller
  setArchive({key:archiveKey,status:'Checking the 2015 archive…',loading:true})
  try{
   const result=bundled?({kind:'available',image:await verifyBundledArchive(await fetch(
    new URL(import.meta.env.BASE_URL+publicEchucaArchive.path,location.origin),{signal:controller.signal,credentials:'same-origin'}
   ).then(r=>{if(!r.ok)throw Error('Bundled image unavailable');return r.blob()}))} as const):
    await fetchArchiveImage(confirmedPoint,controller.signal)
   if(controller.signal.aborted)return
   if(result.kind==='available'){
    // Decode before passing to the map, and reject an opaque/blank source pixel.
    const decoded=await createImageBitmap(result.image.blob)
    try{
     const canvas=document.createElement('canvas')
     canvas.width=canvas.height=1
     const context=canvas.getContext('2d',{willReadFrequently:true})
     if(!context)throw Error('Image decode unavailable')
     context.drawImage(decoded,decoded.width/2,decoded.height/2,1,1,0,0,1,1)
     if(context.getImageData(0,0,1,1).data[3]===0){
      if(!controller.signal.aborted)setArchive({key:archiveKey,status:'No archive imagery at this property point.'})
      return
     }
    }finally{decoded.close()}
    if(!controller.signal.aborted)setArchive({key:archiveKey,image:result.image,status:'Showing the 2015 archive. It may not match the current roof.'})
   }else setArchive({key:archiveKey,status:result.kind==='unavailable'?'The archive service is unavailable. Import a calibrated image or trace manually.':'No archive imagery at this property point.'})
  }catch{
   if(!controller.signal.aborted)setArchive({key:archiveKey,status:'The archive image could not be displayed. Manual capture remains available.'})
  }finally{
   if(archiveAbort.current===controller)archiveAbort.current=undefined
  }
 }
 const localImage=capture&&confirmedPoint?mapImage:undefined
 return <div className="maps-layout"><MapViewport image={localImage??visibleArchive?.image} archived={!localImage&&!!visibleArchive?.image} online={online} location={candidate} picking={picking} onPick={pick}/>
  <div className="map-search-overlay panel" inert={!!capture}>
   <form onSubmit={event=>{event.preventDefault();void search()}} className="map-address-search">
    <label htmlFor="address-search">Search property address</label>
    <div><input id="address-search" type="search" placeholder="Enter an Australian address" value={query} onChange={e=>{setQuery(e.target.value);setResults(null)}} disabled={busy}/><button type="submit" className="primary" disabled={!online||busy||!query.trim()}>Search</button></div>
   </form>
   {job&&<div className="map-capture-shortcuts"><p className="caption">Roof capture · {job.property.address}</p><div className="actions"><button disabled={saving} onClick={()=>openCapture('manual')}>Trace manually</button><button disabled={saving} onClick={()=>openCapture('image')}>Trace from imagery</button>{allowMapSample&&<button type="button" disabled={!confirmedSampleLocation} onClick={()=>{if(confirmedSampleLocation&&window.confirm('Open a fictional training sample? It does not depict this property. Do not use it to measure or quote this job.'))openCapture('image',confirmedSampleLocation)}}>Open fictional roof sample</button>}{toolsToggle}</div></div>}
   {results!==null&&<section className="map-search-results"><h3>Address candidates</h3>{truncated&&<p>Results limited. Refine the address.</p>}{!results.length?<p>No matching address. Refine the search or enter coordinates manually.</p>:<ul className="job-list">{results.map((value,i)=><li key={value.addressId+':'+i}><button className="job-row" onClick={()=>{if(allowCoordinateReplacement('Replace the unapplied manual coordinates with this address result?'))choose(value)}}>{value.address}<span className={'match-quality '+(value.qualityCode==='exact'?'exact':'review')}>{value.qualityCode==='exact'?'Exact match':'Check address'}</span></button></li>)}</ul>}</section>}
   {job&&confirmedPoint&&!archiveEligible&&<p className="caption" role="status">Aerial imagery is not available for this property.</p>}
   {job&&archiveEligible&&<details className="provider-credit"><summary>Optional historic aerial</summary>
    <p>October 2015, 20 cm native imagery. Display only; not today’s roof. {bundled?'This saved crop loads locally.':'Loading sends only the confirmed coordinates to the public MDBA archive.'}</p>
    <div className="actions">{visibleArchive?.image?<button type="button" onClick={()=>setArchive(undefined)}>Hide historic aerial</button>:
    <button type="button" disabled={!archiveKey||!!visibleArchive?.loading} onClick={()=>void loadArchive()}>Load 2015 archive aerial</button>}</div>
    {visibleArchive?.status&&<p role="status">{visibleArchive.status}</p>}
   </details>}
   <details className="provider-credit"><summary>G-NAF / Open Land Fabric · CC BY 4.0</summary><p>{GNAF_ATTRIBUTION} {GNAF_MAIL_RESTRICTION} Only the search address is sent. <a href="https://openlandfabric.org/licence" target="_blank" rel="noreferrer">Licence</a></p></details>
   {error&&!toolsOpen&&<p role="alert">{error}</p>}
  </div>
  {!job&&toolsToggle}
  {picking&&<div className="map-pick-notice panel" role="status">Select a point on the map. <button onClick={()=>{setPicking(false);setToolsOpen(true)}}>Cancel pin selection</button></div>}
  <section id="map-tools" className="panel detail map-controls" hidden={!toolsOpen||!!capture} aria-label="Property locator"><h2>Property locator</h2>
  {rows.length===0?<><p>No jobs available. Search the map or create a job to save a location.</p><button className="primary" onClick={onNewJob}>Create job</button></>:<>
   <label htmlFor="map-job">Map job</label><select id="map-job" value={selected} disabled={saving} onChange={e=>{if(changed&&!window.confirm('Discard unconfirmed property location?'))return;generation.current++;setSelected(e.target.value)}}><option value="">Choose job</option>{rows.map(row=><option key={row.job.id} value={row.job.id}>{row.property.address} · {row.customer.name}</option>)}</select>
   {job&&<><p className="storage-status">Job address: {job.property.address}</p>
    {latest&&latest.jobAddress!==job.property.address&&<p role="alert">Job address changed. Confirm a new location before using it.</p>}
    <h3>Manual locator</h3><div className="field"><label htmlFor="map-lng">Longitude</label><input id="map-lng" disabled={saving||history===null} value={lng} inputMode="decimal" onChange={e=>setLng(e.target.value)}/></div><div className="field"><label htmlFor="map-lat">Latitude</label><input id="map-lat" disabled={saving||history===null} value={lat} inputMode="decimal" onChange={e=>setLat(e.target.value)}/></div>
    {coordinatesEdited&&<p role="status">Use manual coordinates to apply these edits before confirming the property location.</p>}
    <div className="actions"><button disabled={history===null||!lng.trim()||!lat.trim()||busy} onClick={()=>pick(Number(lng),Number(lat))}>Use manual coordinates</button><button disabled={!online||busy} onClick={()=>{if(!allowCoordinateReplacement('Replace the unapplied manual coordinates with a map pin?'))return;setPicking(true);setToolsOpen(false)}}>Choose map pin</button></div>
    {candidate&&<div className="panel locator-selection"><strong>Selected: {candidate.address}</strong><p>{candidate.latitude.toFixed(6)}, {candidate.longitude.toFixed(6)} · {candidate.source==='gnaf-address'?'National G-NAF address point':candidate.source==='vicmap-address'?'Historical address point':'Manual locator'}</p>{candidate.source==='gnaf-address'&&candidate.qualityCode==='review'&&<p role="alert">This is an approximate search match. Verify the selected address and map pin before confirming.</p>}<p>Locator only · not roof geometry.</p></div>}
    {latest&&latest.jobAddress===job.property.address&&<p>Confirmed location revision {latest.revision} · saved locally</p>}
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    <div className="actions"><button disabled={busy} onClick={()=>onOpenJob(job)}>Open job measurements</button><button className="primary" disabled={!candidateChanged||coordinatesEdited||busy||history===null} onClick={()=>void confirm()}>Confirm property location</button></div>
   </>}
  </>}
  <p className="muted">Live aerial imagery is not configured. Work from a permitted local image or trace manually. The street map is for location only.</p>
  </section>
  {capture&&job&&<section ref={roofSheet} className="map-roof-workspace panel" aria-label="Roof capture on Maps">
   <div className="map-roof-header"><h2 tabIndex={-1}>{job.property.address}</h2><button type="button" onClick={closeCapture}>Back to map</button></div>
   <RoofMeasurement key={job.job.id+':'+capture.mode+':'+(capture.sample??'')} jobId={job.job.id}
    onDirty={setRoofDirty} capture={capture.mode} sampleLocationId={capture.sample} online={online}
    runRoofAi={runRoofAi} mapCapture mapPoint={confirmedPoint} onMapImage={setMapImage}/>
   <button type="button" onClick={()=>onOpenJob(job)}>Open full job</button>
  </section>}
 </div>
}
