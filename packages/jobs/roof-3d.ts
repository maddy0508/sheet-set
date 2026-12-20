import {measureRoof} from './roof-model.ts'
import type {RoofPlane,RoofTotals} from './roof-model.ts'
import type {PointMm} from './roof-geometry.ts'
export type Point3Mm=PointMm&{z:number}
export type Roof3d={planes:Point3Mm[][];edges:{a:Point3Mm;b:Point3Mm;planes:number[];lengthMm:number}[]}
const key=(p:PointMm)=>p.x+','+p.y
export type RoofInput='pitch'|'fall'|'anchor'
export function missingRoofInputs(planes:readonly RoofPlane[]){
 return planes.flatMap((p,plane)=>{
  const missing:RoofInput[]=[]
  if(p.pitchCentidegrees===null)missing.push('pitch')
  if(p.fallAzimuthCentidegrees===undefined)missing.push('fall')
  if(p.anchorHeightMm===undefined)missing.push('anchor')
  return missing.length?[{plane,missing}]:[]
 })
}
export function buildRoof3d(planes:readonly RoofPlane[],totals:RoofTotals=measureRoof(planes)):Roof3d|null{
 for(const p of planes){
  if(p.fallAzimuthCentidegrees!==undefined&&(!Number.isInteger(p.fallAzimuthCentidegrees)||p.fallAzimuthCentidegrees<0||p.fallAzimuthCentidegrees>=36000))throw Error('Fall direction must be 0 to 359.99 degrees.')
  if(p.anchorHeightMm!==undefined&&(!Number.isSafeInteger(p.anchorHeightMm)||Math.abs(p.anchorHeightMm)>1000000))throw Error('Anchor elevation must be whole mm within +/- 1,000,000.')
 }
 if(missingRoofInputs(planes).length)return null
 const vertices=new Map<string,Point3Mm>()
 const surfaces=planes.map(p=>{
  const theta=p.fallAzimuthCentidegrees!*Math.PI/18000
  const slope=Math.tan(p.pitchCentidegrees!*Math.PI/18000),anchor=p.vertices[0]!
  return p.vertices.map(v=>{
   const z=Math.round(p.anchorHeightMm!-((v.x-anchor.x)*Math.sin(theta)+(v.y-anchor.y)*Math.cos(theta))*slope)||0
   if(!Number.isSafeInteger(z)||Math.abs(z)>1000000)throw Error('Derived elevation outside supported range.')
   const previous=vertices.get(key(v))
   if(previous){if(Math.abs(z-previous.z)>1)throw Error('Shared vertex elevations disagree; check fall directions and anchor heights.');return previous}
   const point={...v,z};vertices.set(key(v),point);return point
  })
 })
 const edges=totals.edges.map(e=>{
  const a=vertices.get(key(e.a))!,b=vertices.get(key(e.b))!
  return {a,b,planes:e.planes,lengthMm:Math.round(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z))}
 })
 return {planes:surfaces,edges}
}
export function parseFall(text:string):number|undefined{
 const value=text.trim()
 if(!value)return undefined
 if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(value))throw Error('Enter fall direction in degrees, up to two decimal places.')
 const [whole,part='']=value.split('.')
 const result=Number(whole)*100+Number(part.padEnd(2,'0'))
 if(result>=36000)throw Error('Fall direction must be below 360 degrees.')
 return result
}
export function parseAnchor(text:string):number|undefined{
 const value=text.trim()
 if(!value)return undefined
 if(!/^-?\d+$/.test(value))throw Error('Anchor elevation must be whole millimetres.')
 const result=Number(value)
 if(!Number.isSafeInteger(result)||Math.abs(result)>1000000)throw Error('Anchor elevation outside supported range.')
 return result
}
