import {measureRoof} from './roof-model.ts'
import type {RoofPlane} from './roof-model.ts'
import type {PointMm,RoofMeasurementRevision} from './roof-geometry.ts'
import {buildRoof3d} from './roof-3d.ts'

export type TopologyOperation={kind:'split';plane:number;vertices:[number,number]}|{kind:'merge';planes:[number,number]}
export type TopologyEdit={sourceRevisionId:string;sourceRevision:number;operations:TopologyOperation[]}
const same=(a:PointMm,b:PointMm)=>a.x===b.x&&a.y===b.y
const cross=(a:PointMm,b:PointMm,c:PointMm)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
const signed=(v:PointMm[])=>v.reduce((n,p,i)=>{const q=v[(i+1)%v.length]!;return n+p.x*q.y-q.x*p.y},0)
const ccw=(v:PointMm[])=>signed(v)>0?v:[v[0]!,...v.slice(1).reverse()]
const convex=(v:PointMm[])=>ccw(v).every((p,i,points)=>cross(p,points[(i+1)%points.length]!,points[(i+2)%points.length]!)>=0)
const path=(v:PointMm[],from:number,to:number)=>Array.from({length:(to-from+v.length)%v.length+1},(_,i)=>v[(from+i)%v.length]!)
const validIndex=(i:number,length:number)=>Number.isInteger(i)&&i>=0&&i<length
function elevation(p:RoofPlane,v:PointMm){
 const theta=p.fallAzimuthCentidegrees!*Math.PI/18000,origin=p.vertices[0]!
 return p.anchorHeightMm!-((v.x-origin.x)*Math.sin(theta)+(v.y-origin.y)*Math.cos(theta))*Math.tan(p.pitchCentidegrees!*Math.PI/18000)
}
function complete(p:RoofPlane){
 return p.pitchCentidegrees!==null&&p.fallAzimuthCentidegrees!==undefined&&p.anchorHeightMm!==undefined
}
function reanchor(source:RoofPlane,vertices:PointMm[]):RoofPlane{
 // An unchanged first vertex preserves its exact measured anchor. New anchor is the
 // same plane evaluated at the new first vertex, rounded to the canonical whole mm.
 return {...source,vertices,anchorHeightMm:Math.round(elevation(source,vertices[0]!))||0}
}
function checked(old:readonly RoofPlane[],next:RoofPlane[]){
 const before=old.reduce((sum,p)=>sum+Math.abs(signed(p.vertices)),0)
 const after=next.reduce((sum,p)=>sum+Math.abs(signed(p.vertices)),0)
 if(before!==after)throw Error('Topology operation would change the roof plan area.')
 const total=measureRoof(next);buildRoof3d(next,total)
 return next
}
export function splitPlane(planes:readonly RoofPlane[],index:number,a:number,b:number):RoofPlane[]{
 measureRoof(planes);buildRoof3d(planes)
 if(!validIndex(index,planes.length)||planes.length>=20)throw Error('Select a plane; at most 20 roof planes are supported.')
 const plane=planes[index]!,v=plane.vertices,n=v.length
 if(!complete(plane))throw Error('Split requires known pitch, fall direction and anchor elevation.')
 if(!convex(v))throw Error('Split currently requires a convex plane.')
 if(!validIndex(a,n)||!validIndex(b,n)||a===b||Math.abs(a-b)===1||Math.abs(a-b)===n-1)throw Error('Choose two different, non-adjacent boundary vertices.')
 // Anchor both children at the same shared vertex to avoid independent rounding drift.
 const left=path(v,a,b),right=[v[a]!,...path(v,b,a).slice(0,-1)]
 const next=[...planes.slice(0,index),reanchor(plane,left),reanchor(plane,right),...planes.slice(index+1)]
 return checked(planes,next)
}
export function mergePlanes(planes:readonly RoofPlane[],first:number,second:number):RoofPlane[]{
 if(!validIndex(first,planes.length)||!validIndex(second,planes.length)||first===second)throw Error('Select two different roof planes.')
 measureRoof(planes)
 const a=planes[first]!,b=planes[second]!
 if(!complete(a)||!complete(b))throw Error('Merge requires known pitch, fall direction and anchor elevation on both planes.')
 if(a.pitchCentidegrees!==b.pitchCentidegrees||a.fallAzimuthCentidegrees!==b.fallAzimuthCentidegrees)throw Error('Merge requires matching pitch and fall direction.')
 const av=ccw(a.vertices),bv=ccw(b.vertices)
 const shared:[number,number][]=[]
 av.forEach((p,i)=>bv.forEach((q,j)=>{if(same(p,bv[(j+1)%bv.length]!)&&same(av[(i+1)%av.length]!,q))shared.push([i,j])}))
 if(shared.length!==1)throw Error('Merge requires exactly one complete, matching shared edge.')
 const [i,j]=shared[0]!
 // Equal gradients plus a shared point determine the same plane. Allow only the
 // half-mm rounding introduced when re-anchoring a split plane, not a 1 mm offset.
 if(Math.abs(elevation(a,av[i]!)-elevation(b,av[i]!))>0.5000001)throw Error('Merge requires the same elevation datum (within half-mm anchor rounding).')
 buildRoof3d(planes)
 const outer=[...path(av,(i+1)%av.length,i),...path(bv,(j+1)%bv.length,j).slice(1,-1)]
 if(!convex(outer))throw Error('Merge currently requires a convex combined outline.')
 const start=outer.findIndex(p=>same(p,a.vertices[0]!))
 const rotated=start<0?outer:[...outer.slice(start),...outer.slice(0,start)]
 const oriented=signed(a.vertices)>0?rotated:[rotated[0]!,...rotated.slice(1).reverse()]
 return checked(planes,planes.flatMap((p,k)=>k===first?[reanchor(a,oriented)]:k===second?[]:[p]))
}
export const revisionPlanes=(row:RoofMeasurementRevision):RoofPlane[]=>row.planes??[{vertices:row.vertices,pitchCentidegrees:row.pitchCentidegrees}]
const geometryKey=(planes:readonly RoofPlane[])=>JSON.stringify(planes.map(p=>[p.vertices.map(v=>[v.x,v.y]),p.pitchCentidegrees,p.fallAzimuthCentidegrees??null,p.anchorHeightMm??null]))
export const sameTopologyGeometry=(a:readonly RoofPlane[],b:readonly RoofPlane[])=>geometryKey(a)===geometryKey(b)
export function replayTopology(planes:RoofPlane[],operations:readonly TopologyOperation[]):RoofPlane[]{
 return operations.reduce((current,op)=>op.kind==='split'?splitPlane(current,op.plane-1,op.vertices[0]-1,op.vertices[1]-1):mergePlanes(current,op.planes[0]-1,op.planes[1]-1),planes)
}
export function validateTopologyEdit(input:unknown,prior:readonly RoofMeasurementRevision[],row:RoofMeasurementRevision):asserts input is TopologyEdit{
 const edit=input as TopologyEdit
 if(!edit||typeof edit!=='object'||Object.keys(edit).length!==3||typeof edit.sourceRevisionId!=='string'||!Number.isInteger(edit.sourceRevision)||edit.sourceRevision>=row.revision||!prior.some(r=>r.id===edit.sourceRevisionId&&r.revision===edit.sourceRevision))throw Error('Invalid topology source revision.')
 const pair=(v:unknown,max:number)=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=1&&n<=max)&&v[0]!==v[1]
 if(!Array.isArray(edit.operations)||edit.operations.length<1||edit.operations.length>50)throw Error('Invalid topology operation history.')
 for(const op of edit.operations){
  if(!op||typeof op!=='object'||!(op.kind==='split'&&Object.keys(op).length===3&&Number.isInteger(op.plane)&&op.plane>=1&&op.plane<=20&&pair(op.vertices,100)||op.kind==='merge'&&Object.keys(op).length===2&&pair(op.planes,20)))throw Error('Invalid topology operation.')
 }
 const source=prior.find(r=>r.id===edit.sourceRevisionId)!
 if(source.source!==row.source||source.imageEvidenceId!==row.imageEvidenceId||source.proposalJson!==row.proposalJson||source.aiOutline?.runJson!==row.aiOutline?.runJson||source.aiOutline?.candidateIndex!==row.aiOutline?.candidateIndex)throw Error('Topology operation must retain the saved source frame and original evidence.')
 const reproduced=replayTopology(revisionPlanes(source),edit.operations)
 if(!sameTopologyGeometry(reproduced,revisionPlanes(row)))throw Error('Topology operations do not reproduce the saved geometry.')
}
