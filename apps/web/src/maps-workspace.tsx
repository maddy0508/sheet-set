import {useEffect,useRef,useState} from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {manualLocator,searchVicmapWithRetry} from '../../../packages/jobs/vicmap.ts'
import type {AddressCandidate,Locator,PropertyLocationRevision} from '../../../packages/jobs/vicmap.ts'
import type {JobRecord} from '../../../packages/jobs/jobs'
import {listPropertyLocations,savePropertyLocation} from './job-store'

function MapViewport({online,location,picking,onPick}:{online:boolean;location:Locator|null;picking:boolean;onPick:(lng:number,lat:number)=>void}){
 const container=useRef<HTMLDivElement>(null)
 const map=useRef<maplibregl.Map|null>(null)
 const marker=useRef<maplibregl.Marker|null>(null)
 const mode=useRef(picking),callback=useRef(onPick)
 const [status,setStatus]=useState('Loading general map…')
 const [attempt,retry]=useState(0)
 useEffect(()=>{mode.current=picking;callback.current=onPick;if(map.current)map.current.getCanvas().style.cursor=picking?'crosshair':''},[picking,onPick])
 useEffect(()=>{
  if(!online||!container.current)return
  let instance:maplibregl.Map|undefined
  let active=true
  setStatus('Loading general map…')
  try{
   instance=new maplibregl.Map({container:container.current,style:'https://tiles.openfreemap.org/styles/liberty',center:[144.28,-36.76],zoom:8,maxZoom:20,attributionControl:{compact:true}})
   map.current=instance
   instance.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right')
   instance.on('load',()=>{if(active)setStatus('General map · not aerial imagery')})
   instance.on('error',()=>{if(active)setStatus('Map service unavailable or incomplete. Numeric locator remains available.')})
   instance.on('click',event=>{if(mode.current)callback.current(event.lngLat.lng,event.lngLat.lat)})
  }catch{setStatus('Map renderer unavailable. Numeric locator remains available.')}
  return()=>{active=false;marker.current?.remove();marker.current=null;instance?.remove();map.current=null}
 },[online,attempt])
 useEffect(()=>{
  const instance=map.current
  if(!instance)return
  marker.current?.remove();marker.current=null
  if(location){marker.current=new maplibregl.Marker({color:'#1fb6c9'}).setLngLat([location.longitude,location.latitude]).addTo(instance);instance.jumpTo({center:[location.longitude,location.latitude],zoom:17})}
 },[location,online,attempt])
 return <section className="panel map-viewport" aria-label="General map context">
   <div ref={container} className="map-canvas" hidden={!online}/>
   {!online&&<p className="empty">Offline — general map unavailable. Saved locations and manual entry remain available.</p>}
   {online&&<p className="storage-status" role="status">{status}</p>}
   <p className="caption">General map only. OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors. Not a measurement source.</p>
   {online&&status.includes('unavailable')&&<button onClick={()=>retry(n=>n+1)}>Retry map</button>}
 </section>
}
export function MapsWorkspace({rows,initialJobId,online,onDirty,onOpenJob,onNewJob}:{rows:JobRecord[];initialJobId:string|null;online:boolean;onDirty:(dirty:boolean)=>void;onOpenJob:(record:JobRecord)=>void;onNewJob:()=>void}){
 const [selected,setSelected]=useState(initialJobId??rows.find(r=>r.job.status!=='archived')?.job.id??'')
 const job=rows.find(r=>r.job.id===selected)
 const [candidate,setCandidate]=useState<Locator|null>(null)
 const [picking,setPicking]=useState(false)
 const [error,setError]=useState('')
 const [query,setQuery]=useState(job?.property.address??'')
 const [results,setResults]=useState<AddressCandidate[]|null>(null)
 const [truncated,setTruncated]=useState(false)
 const [history,setHistory]=useState<PropertyLocationRevision[]|null>(null)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const [lat,setLat]=useState(''),[lng,setLng]=useState('')
 const generation=useRef(0)
 const latest=history?.[0]
 useEffect(()=>{
  const gen=++generation.current
  setCandidate(null);setPicking(false);setError('');setMessage('');setResults(null);setTruncated(false);setBusy(false);setLat('');setLng('');setHistory(null);setQuery(job?.property.address??'')
  if(!job)return
  listPropertyLocations(job.job.id).then(saved=>{if(generation.current===gen){setHistory(saved);if(saved[0]?.jobAddress===job.property.address){setCandidate(saved[0]);setLat(String(saved[0].latitude));setLng(String(saved[0].longitude))}}},()=>{if(generation.current===gen)setError('Saved property location could not be loaded.')})
  return()=>{generation.current++}
 },[job?.job.id,job?.property.address])
 function choose(value:Locator){setCandidate(value);setLng(String(value.longitude));setLat(String(value.latitude));setError('');setMessage('');setPicking(false)}
 function pick(longitude:number,latitude:number){try{choose(manualLocator(job?.property.address??query,longitude,latitude))}catch(cause){setError(cause instanceof Error?cause.message:'Invalid location.')}}
 async function search(){
  if(!online||busy||!job)return
  if(changed&&!window.confirm('Discard unconfirmed property location and search again?'))return
  const gen=generation.current
  setBusy(true);setError('');setMessage('');setResults(null);setTruncated(false);setCandidate(null)
  try{const found=await searchVicmapWithRetry(query);if(generation.current===gen){setResults(found.candidates);setTruncated(found.truncated)}}catch(cause){if(generation.current===gen)setError(cause instanceof Error?cause.message:'Address search unavailable.')}finally{if(generation.current===gen)setBusy(false)}
 }
 async function confirm(){
  if(!job||!candidate||history===null||busy)return
  const gen=generation.current
  setBusy(true);setError('');setMessage('')
  try{const next=await savePropertyLocation(job.job.id,job.property.address,latest?.revision??0,candidate);if(generation.current===gen){setHistory([next,...history]);setCandidate(next);setMessage('Location revision '+next.revision+' saved on this device')}}catch(cause){if(generation.current===gen)setError(cause instanceof Error?cause.message:'Location could not be saved.')}finally{if(generation.current===gen)setBusy(false)}
 }
 const changed=!!candidate&&(!latest||latest.jobAddress!==job?.property.address||candidate.longitude!==latest.longitude||candidate.latitude!==latest.latitude||candidate.addressId!==latest.addressId||candidate.source!==latest.source||candidate.address!==latest.address)
 useEffect(()=>{onDirty(changed);return()=>onDirty(false)},[changed,onDirty])
 useEffect(()=>{if(!changed)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[changed])
 return <div className="maps-layout"><MapViewport online={online} location={candidate} picking={picking} onPick={pick}/>
  <section className="panel detail map-controls"><h2>Property locator</h2><p>Choose a job, search an address, and confirm the matching property point. Address coordinates do not identify the roof centroid or measure the roof.</p>
  {rows.length===0?<><p>No jobs available.</p><button className="primary" onClick={onNewJob}>Create job</button></>:<>
   <label htmlFor="map-job">Map job</label><select id="map-job" value={selected} disabled={busy} onChange={e=>{if(changed&&!window.confirm('Discard unconfirmed property location?'))return;setSelected(e.target.value)}}><option value="">Choose job</option>{rows.map(row=><option key={row.job.id} value={row.job.id}>{row.property.address} · {row.customer.name}</option>)}</select>
   {job&&<><p className="storage-status">Job address: {job.property.address}</p>
    {latest&&latest.jobAddress!==job.property.address&&<p role="alert">Job address changed. Confirm a new location before using it.</p>}
    <form onSubmit={event=>{event.preventDefault();void search()}}><label htmlFor="vicmap-search">Search property address</label><input id="vicmap-search" value={query} onChange={e=>{setQuery(e.target.value);setResults(null)}} disabled={busy}/><p className="caption">Search sends this address to Vicmap. No customer name is sent.</p><button type="submit" disabled={!online||busy}>Search Vicmap</button></form>
    {results!==null&&<section><h3>Address candidates</h3>{truncated&&<p>Results limited. Refine the address.</p>}{!results.length?<p>No matching address. Refine the search or enter coordinates manually.</p>:<ul className="job-list">{results.map((value,i)=><li key={value.addressId+':'+i}><button className="job-row" onClick={()=>choose(value)}>{value.address}</button></li>)}</ul>}</section>}
    <p className="caption">Address data: State of Victoria, Department of Transport and Planning, Vicmap Address · CC BY 4.0.</p>
    <h3>Manual locator</h3><div className="field"><label htmlFor="map-lng">Longitude</label><input id="map-lng" value={lng} inputMode="decimal" onChange={e=>setLng(e.target.value)}/></div><div className="field"><label htmlFor="map-lat">Latitude</label><input id="map-lat" value={lat} inputMode="decimal" onChange={e=>setLat(e.target.value)}/></div>
    <div className="actions"><button disabled={!lng.trim()||!lat.trim()||busy} onClick={()=>pick(Number(lng),Number(lat))}>Use manual coordinates</button><button disabled={!online||busy} onClick={()=>setPicking(v=>!v)}>{picking?'Cancel pin selection':'Choose map pin'}</button></div>
    {picking&&<p role="status">Select a point on the map. Nothing is saved yet.</p>}
    {candidate&&<div className="panel locator-selection"><strong>Selected: {candidate.address}</strong><p>{candidate.latitude.toFixed(6)}, {candidate.longitude.toFixed(6)} · {candidate.source==='vicmap-address'?'Vicmap address point':'Manual locator'}</p>{candidate.qualityCode&&<p>Source quality code: {candidate.qualityCode}</p>}<p>Locator only · not roof geometry.</p></div>}
    {latest&&latest.jobAddress===job.property.address&&<p>Confirmed location revision {latest.revision} · device only</p>}
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    <div className="actions"><button disabled={busy} onClick={()=>onOpenJob(job)}>Open job measurements</button><button className="primary" disabled={!changed||busy||history===null} onClick={()=>void confirm()}>Confirm property location</button></div>
   </>}
  </>}
  <p className="muted">Aerial imagery is not configured. Use job-linked manual measurements until an authorised imagery source is available.</p>
  </section></div>
}
