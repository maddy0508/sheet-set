import {useState} from 'react'
import type {Roof3d,Point3Mm} from '../../../packages/jobs/roof-3d.ts'
export function Roof3dPreview({model}:{model:Roof3d}){
 const [angle,setAngle]=useState(35)
 const theta=angle*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta),tilt=Math.PI/5
 function project(p:Point3Mm){const x=p.x*c-p.y*s,d=p.x*s+p.y*c;return {x,y:d*Math.sin(tilt)-p.z*Math.cos(tilt),depth:d}}
 const pts=model.planes.flatMap(p=>p.map(project))
 const minX=Math.min(...pts.map(p=>p.x)),maxX=Math.max(...pts.map(p=>p.x)),minY=Math.min(...pts.map(p=>p.y)),maxY=Math.max(...pts.map(p=>p.y))
 const scale=Math.min(280/Math.max(1,maxX-minX),180/Math.max(1,maxY-minY))
 const pos=(p:Point3Mm)=>{const q=project(p);return [160+(q.x-(minX+maxX)/2)*scale,110+(q.y-(minY+maxY)/2)*scale] as const}
 const faces=model.planes.map((p,i)=>({p,i,depth:p.reduce((v,q)=>v+project(q).depth,0)/p.length})).sort((a,b)=>a.depth-b.depth)
 return <section><h3>3D roof preview</h3><p className="muted">Orthographic projection from entered elevations. Rotate the view; dimensions remain unchanged.</p>
 <svg className="roof-drawing" viewBox="0 0 320 220" role="img" aria-label="3D roof projection">
 {faces.map(face=><polygon key={face.i} points={face.p.map(p=>pos(p).join(',')).join(' ')} fill={['#28515b','#3c7989','#374a5e','#526f8d'][face.i%4]} stroke="#a0b8d0" strokeWidth="1.1"/>)}
 {model.edges.map((e,i)=>{const a=pos(e.a),b=pos(e.b);return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#1fb6c9" strokeOpacity=".75" strokeDasharray={e.planes.length===2?'4 2':undefined}/>})}
 </svg><label htmlFor="roof-view-angle">View rotation ({angle}°)</label><input id="roof-view-angle" type="range" min="0" max="359" value={angle} onChange={event=>setAngle(Number(event.target.value))}/>
 <details><summary>True 3D edge lengths</summary><ol>{model.edges.map((edge,i)=><li key={i}>{edge.lengthMm} mm · {edge.planes.length===2?'shared':'exterior'}</li>)}</ol></details>
 </section>
}
