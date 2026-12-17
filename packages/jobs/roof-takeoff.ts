import {measureRoof} from './roof-model.ts'
import type {RoofPlane} from './roof-model.ts'
import {buildRoof3d} from './roof-3d.ts'
import type {PointMm} from './roof-geometry.ts'
import {slopeFactor} from './roof-rules.ts'
export type TakeoffSettings={coverWidthMm:number;blankAllowanceMm:number;cappingAllowanceBasisPoints:number}
export type EdgeKind='ridge'|'hip'|'valley'|'eave'|'rake'|'transition'|'unknown'
export type ClassifiedEdge={a:PointMm;b:PointMm;planes:number[];kind:EdgeKind;lengthMm:number}
export type SheetBlank={number:number;lengthMm:number;polygon:PointMm[]}
export type RoofTakeoff={sheetCount:number;totalSheetLengthMm:number;cappingEstimateMm:number;edges:ClassifiedEdge[];edgeTotalsMm:Record<EdgeKind,number>;planes:{planeIndex:number;sheets:SheetBlank[]}[]}
export type TakeoffRevision={id:string;jobId:string;measurementId:string;measurementRevision:number;revision:number;createdAt:string;settings:TakeoffSettings;result:RoofTakeoff;status:'draft';algorithm:'convex-strip-v1'}
const EPS=1e-7
const clean=(n:number)=>Math.abs(n)<1e-12?0:n
const same=(a:PointMm,b:PointMm)=>a.x===b.x&&a.y===b.y
const signed=(p:PointMm[])=>p.reduce((s,v,i)=>{const w=p[(i+1)%p.length]!;return s+v.x*w.y-w.x*v.y},0)
function ccw(p:PointMm[]){return signed(p)>0?p:[...p].reverse()}
function convex(p:PointMm[]){
 const v=ccw(p)
 return v.every((a,i)=>{const b=v[(i+1)%v.length]!,c=v[(i+2)%v.length]!;return (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)>=0})
}
function basis(plane:RoofPlane){
 const a=plane.fallAzimuthCentidegrees!*Math.PI/18000
 const dx=clean(Math.sin(a)),dy=clean(Math.cos(a))
 return {dx,dy,ux:dy,uy:-dx}
}
function inwardGradient(plane:RoofPlane,a:PointMm,b:PointMm){
 const v=ccw(plane.vertices)
 const forward=v.some((p,i)=>same(p,a)&&same(v[(i+1)%v.length]!,b))
 const reverse=v.some((p,i)=>same(p,b)&&same(v[(i+1)%v.length]!,a))
 if(!forward&&!reverse)throw Error('Edge is not part of the declared plane.')
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),direction=forward?1:-1
 const nX=-dy/len*direction,nY=dx/len*direction
 const fall=basis(plane)
 const slope=Math.tan(plane.pitchCentidegrees!*Math.PI/18000)
 return -(fall.dx*nX+fall.dy*nY)*slope
}
function classify(planes:readonly RoofPlane[],edge:{a:PointMm&{z:number};b:PointMm&{z:number};planes:number[]}):EdgeKind{
 const gradients=edge.planes.map(i=>inwardGradient(planes[i]!,edge.a,edge.b))
 const level=Math.abs(edge.a.z-edge.b.z)<=1
 // 1 mm/m is a draft near-flat gradient threshold, not a compliance tolerance.
 const signs=gradients.map(g=>g>0.001?1:g< -0.001?-1:0)
 if(signs.length===1){
  if(signs[0]===1&&level)return 'eave'
  if(signs[0]===0&&!level)return 'rake'
  return 'unknown'
 }
 if(signs.every(s=>s===-1))return level?'ridge':'hip'
 if(signs.every(s=>s===1))return 'valley'
 return 'transition'
}
type UV={u:number;v:number}
function clip(p:UV[],bound:number,lower:boolean):UV[]{
 const out:UV[]=[]
 const inside=(q:UV)=>lower?q.u>=bound-EPS:q.u<=bound+EPS
 for(let i=0;i<p.length;i++){
  const a=p[i]!,b=p[(i+1)%p.length]!,aIn=inside(a),bIn=inside(b)
  if(aIn)out.push(a)
  if(aIn!==bIn&&Math.abs(b.u-a.u)>EPS){const t=(bound-a.u)/(b.u-a.u);out.push({u:bound,v:a.v+t*(b.v-a.v)})}
 }
 return out
}
function layout(plane:RoofPlane,settings:TakeoffSettings):SheetBlank[]{
 if(!convex(plane.vertices))throw Error('Automatic layout currently requires convex roof planes; split concave planes into conforming convex polygons.')
 if(plane.pitchCentidegrees===0)throw Error('Flat-plane sheet direction requires a separate explicit layout convention.')
 const {dx,dy,ux,uy}=basis(plane),origin=plane.vertices[0]!
 const uv=plane.vertices.map(p=>({u:(p.x-origin.x)*ux+(p.y-origin.y)*uy,v:(p.x-origin.x)*dx+(p.y-origin.y)*dy}))
 const min=Math.min(...uv.map(p=>p.u)),max=Math.max(...uv.map(p=>p.u))
 const count=Math.ceil((max-min-EPS)/settings.coverWidthMm)
 if(count<1||count>2000)throw Error('Sheet count outside supported draft range.')
 const result:SheetBlank[]=[]
 for(let i=0;i<count;i++){
  const poly=clip(clip(uv,min+i*settings.coverWidthMm,true),Math.min(max,min+(i+1)*settings.coverWidthMm),false)
  if(poly.length<3)throw Error('Empty sheet strip; inspect geometry.')
  const span=Math.max(...poly.map(p=>p.v))-Math.min(...poly.map(p=>p.v))
  if(span<=EPS)throw Error('Zero-length sheet strip.')
  // A stock blank envelopes the complete strip, not merely its centreline.
  const lengthMm=Math.ceil(span*slopeFactor(plane.pitchCentidegrees!)+settings.blankAllowanceMm-EPS)
  if(!Number.isSafeInteger(lengthMm)||lengthMm<1||lengthMm>1000000)throw Error('Sheet blank outside supported draft range.')
  result.push({number:i+1,lengthMm,polygon:poly.map(p=>({x:Math.round(origin.x+p.u*ux+p.v*dx)||0,y:Math.round(origin.y+p.u*uy+p.v*dy)||0}))})
 }
 return result
}
export function deriveRoofTakeoff(planes:readonly RoofPlane[],settings:TakeoffSettings):RoofTakeoff|null{
 if(!Number.isSafeInteger(settings.coverWidthMm)||settings.coverWidthMm<1||settings.coverWidthMm>10000)throw Error('Enter an effective profile cover width from 1 to 10,000 mm.')
 if(!Number.isSafeInteger(settings.blankAllowanceMm)||settings.blankAllowanceMm<0||settings.blankAllowanceMm>10000)throw Error('Enter a stock blank allowance from 0 to 10,000 mm.')
 if(!Number.isInteger(settings.cappingAllowanceBasisPoints)||settings.cappingAllowanceBasisPoints<0||settings.cappingAllowanceBasisPoints>10000)throw Error('Enter a capping allowance from 0 to 100 percent.')
 const totals=measureRoof(planes),model=buildRoof3d(planes,totals)
 if(!model)return null
 const edges=model.edges.map(e=>({a:{x:e.a.x,y:e.a.y},b:{x:e.b.x,y:e.b.y},planes:e.planes,kind:classify(planes,e),lengthMm:e.lengthMm}))
 const edgeTotalsMm:Record<EdgeKind,number>={ridge:0,hip:0,valley:0,eave:0,rake:0,transition:0,unknown:0}
 for(const e of edges)edgeTotalsMm[e.kind]+=e.lengthMm
 const layouts=planes.map((plane,planeIndex)=>({planeIndex,sheets:layout(plane,settings)}))
 const sheets=layouts.flatMap(p=>p.sheets)
 if(sheets.length>10000)throw Error('Roof exceeds supported draft sheet count.')
 const totalSheetLengthMm=sheets.reduce((n,s)=>n+s.lengthMm,0)
 const cappingEstimateMm=Math.ceil((edgeTotalsMm.ridge+edgeTotalsMm.hip)*(10000+settings.cappingAllowanceBasisPoints)/10000)
 return {sheetCount:sheets.length,totalSheetLengthMm,cappingEstimateMm,edges,edgeTotalsMm,planes:layouts}
}
