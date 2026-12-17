import {measurePlane} from './roof-geometry.ts'
import type {PointMm,PlaneMeasurement} from './roof-geometry.ts'
export type RoofPlane={vertices:PointMm[];pitchCentidegrees:number|null;fallAzimuthCentidegrees?:number;anchorHeightMm?:number}
export type RoofEdge={a:PointMm;b:PointMm;lengthMm:number;planes:number[]}
export type RoofTotals={planAreaMm2:number;surfaceAreaMm2:number|null;exteriorPerimeterMm:number;sharedEdgeLengthMm:number;edges:RoofEdge[];measurements:PlaneMeasurement[]}
const key=(p:PointMm)=>p.x+','+p.y
const same=(a:PointMm,b:PointMm)=>a.x===b.x&&a.y===b.y
const cross=(a:PointMm,b:PointMm,c:PointMm)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
const on=(a:PointMm,b:PointMm,c:PointMm)=>cross(a,b,c)===0&&c.x>=Math.min(a.x,b.x)&&c.x<=Math.max(a.x,b.x)&&c.y>=Math.min(a.y,b.y)&&c.y<=Math.max(a.y,b.y)
const interior=(p:PointMm,a:PointMm,b:PointMm)=>on(a,b,p)&&!same(p,a)&&!same(p,b)
function inside(p:PointMm,polygon:PointMm[]):boolean{
 let result=false
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i]!,b=polygon[(i+1)%polygon.length]!
  if(on(a,b,p))return false
  if((a.y>p.y)!==(b.y>p.y)){
   const c=cross(a,b,p)
   if((b.y>a.y&&c>0)||(b.y<a.y&&c<0))result=!result
  }
 }
 return result
}
function counterclockwise(points:PointMm[]):PointMm[]{
 const signed=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length]!;return sum+p.x*q.y-q.x*p.y},0)
 return signed>0?points:[...points].reverse()
}
export function measureRoof(planes:readonly RoofPlane[]):RoofTotals{
 if(planes.length<1||planes.length>20)throw Error('Use 1 to 20 roof planes.')
 const measurements=planes.map(p=>measurePlane(p.vertices,p.pitchCentidegrees))
 const polygons=planes.map(p=>counterclockwise(p.vertices))
 const edges=new Map<string,RoofEdge>()
 for(let i=0;i<polygons.length;i++){
  const p=polygons[i]!
  for(let j=0;j<i;j++){
   const q=polygons[j]!
   for(let u=0;u<p.length;u++){
    const a=p[u]!,b=p[(u+1)%p.length]!
    for(let v=0;v<q.length;v++){
     const c=q[v]!,d=q[(v+1)%q.length]!
     const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b)
     if(x*y<0&&z*w<0)throw Error('Roof planes overlap or cross.')
     if(same(a,c)&&same(b,d))throw Error('Roof planes overlap on the same side of a shared edge.')
     if(interior(a,c,d)||interior(b,c,d)||interior(c,a,b)||interior(d,a,b))throw Error('Shared boundaries must use matching vertices; split the longer edge first.')
    }
   }
   const midpointInside=(a:PointMm[],b:PointMm[])=>a.some((v,k)=>{const w=a[(k+1)%a.length]!;return inside({x:(v.x+w.x)/2,y:(v.y+w.y)/2},b)})
   if(p.some(v=>inside(v,q))||q.some(v=>inside(v,p))||midpointInside(p,q)||midpointInside(q,p))throw Error('Roof planes overlap.')
  }
  for(let u=0;u<p.length;u++){
   const a=p[u]!,b=p[(u+1)%p.length]!
   const id=[key(a),key(b)].sort().join('|'),previous=edges.get(id)
   if(previous){if(previous.planes.length>=2)throw Error('More than two planes share an edge.');previous.planes.push(i)}
   else edges.set(id,{a,b,lengthMm:Math.round(Math.hypot(b.x-a.x,b.y-a.y)),planes:[i]})
  }
 }
 const all=[...edges.values()]
 const planAreaMm2=measurements.reduce((s,m)=>s+m.planAreaMm2,0)
 const surfaceAreaMm2=measurements.some(m=>m.surfaceAreaMm2===null)?null:measurements.reduce((s,m)=>s+m.surfaceAreaMm2!,0)
 if(!Number.isSafeInteger(planAreaMm2)||(surfaceAreaMm2!==null&&!Number.isSafeInteger(surfaceAreaMm2)))throw Error('Roof area exceeds safe calculation range.')
 return {planAreaMm2,surfaceAreaMm2,exteriorPerimeterMm:all.filter(e=>e.planes.length===1).reduce((s,e)=>s+e.lengthMm,0),sharedEdgeLengthMm:all.filter(e=>e.planes.length===2).reduce((s,e)=>s+e.lengthMm,0),edges:all,measurements}
}
