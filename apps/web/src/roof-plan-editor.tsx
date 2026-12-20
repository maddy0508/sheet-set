import {useEffect,useRef,useState} from 'react'
import type {PointerEvent} from 'react'
import {annotationMarksForRoof} from '../../../packages/jobs/roof-annotation-render.ts'
import type {RoofAnnotationView} from '../../../packages/jobs/roof-annotation-render.ts'
import {RoofAnnotationOverlay,RoofAnnotationLegend} from './roof-annotation-overlay'
import type {PointMm,RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import type {RoofTotals} from '../../../packages/jobs/roof-model.ts'

type Frame={cx:number;cy:number;scale:number}
const width=320,height=240
const fit=(rows:PointMm[][]):Frame=>{
 const points=rows.flat()
 if(!points.length)return {cx:5000,cy:5000,scale:0.018}
 const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x))
 const minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y))
 return {cx:(minX+maxX)/2,cy:(minY+maxY)/2,scale:Math.min(250/Math.max(5000,maxX-minX),170/Math.max(5000,maxY-minY))}
}
const screen=(point:PointMm,frame:Frame)=>({x:width/2+(point.x-frame.cx)*frame.scale,y:height/2-(point.y-frame.cy)*frame.scale})
type Gesture={pointer:number;index:number;frame:Frame;start:PointMm;pointerStart:PointMm;point:PointMm;moved:boolean}
export function RoofPlanEditor({rows,selected,onSelect,onChange,totals,invalid,disabled,original,pitch,onGesture,annotations}:{
 rows:(PointMm[]|null)[];selected:number;onSelect:(index:number)=>void;onChange:(vertices:PointMm[])=>void
 totals:RoofTotals|null;invalid:boolean;disabled:boolean;original?:PointMm[][];pitch:string;onGesture:(active:boolean)=>void;annotations?:{roof:RoofMeasurementRevision;view:RoofAnnotationView;historical?:boolean}
}){
 const svg=useRef<SVGSVGElement>(null)
 const gesture=useRef<Gesture|null>(null)
 const [preview,setPreview]=useState<Gesture|null>(null)
 useEffect(()=>()=>{onGesture(false)},[onGesture])
 const [active,setActive]=useState(-1),[add,setAdd]=useState(false),[zoom,setZoom]=useState(1)
 const [placementFrame,setPlacementFrame]=useState<Frame|null>(null)
 const points=rows[selected]??[]
 const index=active>=0&&active<points.length?active:-1
 const base=fit([...rows.filter((r):r is PointMm[]=>r!==null),...(original??[])])
 const frame=preview?.frame??placementFrame??{...base,scale:base.scale*zoom}
 // Touch placement is intentionally coarse; the exact mm entry remains authoritative.
 function point(e:PointerEvent,transform:Frame):PointMm|null{
  const matrix=svg.current?.getScreenCTM()
  if(!matrix)return null
  const local=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  const snap=(n:number)=>Math.round(n/100)*100
  return {x:snap(transform.cx+(local.x-width/2)/transform.scale),y:snap(transform.cy-(local.y-height/2)/transform.scale)}
 }
 function start(e:PointerEvent,index:number){
  if(disabled||add||gesture.current||e.button!==0)return
  e.stopPropagation();e.preventDefault()
  const origin=points[index]!
  setActive(index)
  const pointerStart=point(e,frame)
  if(!pointerStart)return
  const g={pointer:e.pointerId,index,frame,start:origin,pointerStart,point:origin,moved:false}
  gesture.current=g;setPreview(g);onGesture(true);svg.current?.setPointerCapture(e.pointerId)
 }
 function move(e:PointerEvent){
  const g=gesture.current
  if(!g||g.pointer!==e.pointerId)return
  const next=point(e,g.frame)
  if(!next)return
  const target={x:g.start.x+next.x-g.pointerStart.x,y:g.start.y+next.y-g.pointerStart.y}
  const moved=g.moved||target.x!==g.start.x||target.y!==g.start.y
  gesture.current={...g,point:target,moved};setPreview(gesture.current)
 }
 function finish(e:PointerEvent,commit:boolean){
  const g=gesture.current
  if(!g||g.pointer!==e.pointerId)return
  gesture.current=null;setPreview(null);onGesture(false)
  if(svg.current?.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId)
  if(commit&&g.moved&&!disabled)onChange(points.map((p,i)=>i===g.index?g.point:p))
 }
 function place(e:PointerEvent){
  if(!add||disabled||rows[selected]===null||points.length>=100||e.button!==0)return
  const next=point(e,frame)
  if(!next)return
  const insertion=index<0?points.length:index+1
  onChange([...points.slice(0,insertion),next,...points.slice(insertion)])
  setActive(insertion)
  if(points.length>=2){setAdd(false);setPlacementFrame(null)}
 }
 let marks:ReturnType<typeof annotationMarksForRoof>|undefined
 let annotationError=false
 if(annotations){
  const saved=(annotations.roof.planes??[{vertices:annotations.roof.vertices}]).map(p=>p.vertices)
  const changed=rows.length!==saved.length||saved.some((plane,i)=>plane.length!==rows[i]?.length||plane.some((p,j)=>p.x!==rows[i]?.[j]?.x||p.y!==rows[i]?.[j]?.y))
  try{marks=annotationMarksForRoof(annotations.roof,annotations.view,{geometryChanged:!!preview||invalid||changed,historicalRoof:annotations.historical})}
  catch{annotationError=true}
 }
 const shown=(i:number)=>i===selected&&preview?points.map((p,j)=>j===preview.index?preview.point:p):rows[i]??[]
 return <section className="roof-editor" aria-label="Roof plan editing controls">
  <p className="storage-status">Plane {selected+1} · local XY (mm) · Pitch {pitch.trim()?pitch+'°':'unknown'} · {invalid?'Check geometry':'Editable overlay'}</p>
  <p className="muted">Drag a selected plane’s vertex, or choose a vertex and add after it. Touch placement and movement increments are 100 mm. Use Fit plan to reset zoom. For exact coordinates, use the text entry below. Imagery is separate and unchanged.</p>
  <div className="actions roof-editor-actions">
   <button type="button" aria-pressed={add} disabled={disabled||rows[selected]===null||points.length>=100} onClick={()=>{setPlacementFrame(add?null:frame);setAdd(!add)}}>Add vertex by tapping</button>
   <button type="button" disabled={disabled||index<0||points.length===0} onClick={()=>{onChange(points.filter((_,i)=>i!==index));setActive(Math.min(index,points.length-2));setAdd(false);setPlacementFrame(null)}}>Remove selected vertex</button>
   <button type="button" aria-label="Zoom in roof plan" disabled={zoom>=4||!!preview||add} onClick={()=>setZoom(z=>Math.min(4,z*1.5))}>Zoom +</button>
   <button type="button" aria-label="Zoom out roof plan" disabled={zoom<=0.5||!!preview||add} onClick={()=>setZoom(z=>Math.max(.5,z/1.5))}>Zoom −</button>
   <button type="button" disabled={zoom===1||!!preview||add} onClick={()=>setZoom(1)}>Fit plan</button>
  </div>
  <label htmlFor="roof-selected-vertex">Selected vertex</label><select id="roof-selected-vertex" value={index} onChange={e=>setActive(Number(e.target.value))}>
   <option value={-1}>None (append vertex)</option>
   {points.map((p,i)=><option key={i} value={i}>{i+1}: {p.x}, {p.y} mm</option>)}
  </select>
  <svg ref={svg} className="roof-drawing roof-editor-canvas" viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Editable roof plan" onPointerDown={place} onPointerMove={move} onPointerUp={e=>finish(e,true)} onPointerCancel={e=>finish(e,false)} onLostPointerCapture={e=>finish(e,false)}>
   <title>Editable plan in local millimetres. Select a plane or vertex using the controls above.</title>
   {rows.map((_,i)=><polygon key={i} points={shown(i).map(p=>{const q=screen(p,frame);return q.x+','+q.y}).join(' ')} fill={i===selected?(invalid?'#75434a':'#3c7989'):'#28515b'} stroke={i===selected&&invalid?'#ffb0a8':'#1fb6c9'} strokeWidth="1.5" onPointerDown={e=>{if(!add&&!disabled&&i!==selected){e.stopPropagation();onSelect(i);setActive(-1)}}}/>)}
   {original?.map((vertices,i)=><polygon key={'source-'+i} points={vertices.map(p=>{const q=screen(p,frame);return q.x+','+q.y}).join(' ')} fill="none" stroke="#f1cc83" strokeDasharray="6 4" strokeWidth="1.7" pointerEvents="none"/>)}
   {!preview&&totals?.edges.filter(e=>e.planes.length===2).map((e,i)=>{const a=screen(e.a,frame),b=screen(e.b,frame);return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeDasharray="4 3" strokeWidth="1.5" pointerEvents="none"/>})}
   {marks&&<RoofAnnotationOverlay marks={marks} screen={p=>screen(p,frame)}/>}
   {shown(selected).map((p,i)=>{const q=screen(p,frame);return <g key={i} transform={`translate(${q.x} ${q.y})`}>
    <circle data-vertex={i+1} cx="0" cy="0" r="20" fill="transparent" onPointerDown={e=>start(e,i)}><title>{'Vertex '+(i+1)+': '+p.x+', '+p.y+' mm'}</title></circle>
    <circle r="7" fill={i===index?'#fff':'#1fb6c9'} stroke="#101820" strokeWidth="2" pointerEvents="none"/>
    <text x="10" y="-10" fill="#fff" fontSize="11" pointerEvents="none">{i+1}</text>
   </g>})}
   {!rows.some(r=>r?.length)&&<text x="160" y="120" fill="#fff" fontSize="13" textAnchor="middle" pointerEvents="none">Add vertices or enter coordinates below</text>}
  </svg>
  {marks&&marks.length>0&&<RoofAnnotationLegend marks={marks}/>}
  {annotationError&&<p role="status">Annotations unavailable for this saved roof revision.</p>}
  {original&&<p className="muted">Gold dashed outline: original source (read-only). Solid coloured outline: editable draft.</p>}
  {rows[selected]===null&&<p role="status">Correct the coordinate text to enable touch editing.</p>}
  {add&&<p role="status">Tap a location to {index<0?'append a vertex':'insert after vertex '+(index+1)}.</p>}
 </section>
}
