export type PointMm = {x:number;y:number}
export type PlaneMeasurement = {planAreaMm2:number;surfaceAreaMm2:number|null;perimeterMm:number;edgeLengthsMm:number[]}
import type {AiOutlineReference} from './ai-outline.ts'
import type {TopologyEdit} from './roof-topology.ts'
import type {RoofPlane,RoofTotals} from './roof-model.ts'
export type RoofMeasurementRevision = {id:string;jobId:string;revision:number;createdAt:string;source:'manual-field'|'calibrated-image'|'imported-model';imageEvidenceId?:string;aiOutline?:AiOutlineReference;proposalJson?:string;proposalSource?:string;frame:'local-mm';status:'draft';vertices:PointMm[];pitchCentidegrees:number|null;measurement:PlaneMeasurement;planes?:RoofPlane[];roofTotals?:RoofTotals;topologyEdit?:TopologyEdit}
const MAX_COORD=1000000
const MAX_VERTICES=100

export function parseVertices(text:string):PointMm[]{
  const lines=text.trim().split(/\r?\n/)
  if(lines.length>MAX_VERTICES)throw Error('Use at most 100 vertices.')
  return lines.map((line,index)=>{
    const match=/^\s*(-?\d+)\s*,\s*(-?\d+)\s*$/.exec(line)
    if(!match)throw Error('Vertex '+(index+1)+': enter X, Y as whole millimetres.')
    return {x:Number(match[1]),y:Number(match[2])}
  })
}
export function rectangleVertices(widthText:string,horizontalRunText:string):PointMm[]{
  function dimension(text:string,label:string){
    const value=text.trim(),mm=Number(value)
    if(!/^\d+$/.test(value)||!Number.isSafeInteger(mm)||mm<1||mm>MAX_COORD)
      throw Error(label+' must be positive whole millimetres (1 to 1,000,000).')
    return mm
  }
  const width=dimension(widthText,'Eave width'),run=dimension(horizontalRunText,'Horizontal run')
  return [{x:0,y:0},{x:width,y:0},{x:width,y:run},{x:0,y:run}]
}
export function parsePitch(text:string):number|null{
  const value=text.trim()
  if(!value)return null
  if(!/^\d{1,2}(?:\.\d{1,2})?$/.test(value))throw Error('Enter pitch in degrees, with at most two decimal places.')
  const [whole,part='']=value.split('.')
  const result=Number(whole)*100+Number(part.padEnd(2,'0'))
  if(result>=9000)throw Error('Pitch must be below 90 degrees.')
  return result
}
function cross(a:PointMm,b:PointMm,c:PointMm):number{
  return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
}
function onSegment(a:PointMm,b:PointMm,c:PointMm):boolean{
  return cross(a,b,c)===0&&c.x>=Math.min(a.x,b.x)&&c.x<=Math.max(a.x,b.x)&&c.y>=Math.min(a.y,b.y)&&c.y<=Math.max(a.y,b.y)
}
function intersects(a:PointMm,b:PointMm,c:PointMm,d:PointMm):boolean{
  const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b)
  return (x!==0&&y!==0&&z!==0&&w!==0&&Math.sign(x)!==Math.sign(y)&&Math.sign(z)!==Math.sign(w))||onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b)
}
// Coordinates bounded to +/- 1 km; all intermediate integer products and
// sums below 2^53. Geometry is local metric, never Web Mercator.
export function measurePlane(vertices:readonly PointMm[],pitchCentidegrees:number|null):PlaneMeasurement{
  const n=vertices.length
  if(n<3||n>MAX_VERTICES)throw Error('Enter 3 to 100 vertices, without repeating the first vertex.')
  if(pitchCentidegrees!==null&&(!Number.isInteger(pitchCentidegrees)||pitchCentidegrees<0||pitchCentidegrees>=9000))throw Error('Pitch must be between 0 and 89.99 degrees.')
  const seen=new Set<string>()
  for(const p of vertices){
    if(!Number.isSafeInteger(p.x)||!Number.isSafeInteger(p.y)||Math.abs(p.x)>MAX_COORD||Math.abs(p.y)>MAX_COORD)throw Error('Coordinates must be whole millimetres within +/- 1,000,000.')
    const key=p.x+','+p.y
    if(seen.has(key))throw Error('Vertices cannot repeat.')
    seen.add(key)
  }
  for(let i=0;i<n;i++){
    const a=vertices[(i+n-1)%n]!,b=vertices[i]!,c=vertices[(i+1)%n]!
    if(cross(a,b,c)===0&&(a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y)>0)throw Error('Outline doubles back on itself.')
    for(let j=i+1;j<n;j++){
      if(j===i+1||(i===0&&j===n-1))continue
      if(intersects(b,c,vertices[j]!,vertices[(j+1)%n]!))throw Error('Outline edges intersect or touch.')
    }
  }
  let twiceArea=0
  const edgeLengthsMm:number[]=[]
  for(let i=0;i<n;i++){
    const a=vertices[i]!,b=vertices[(i+1)%n]!
    twiceArea+=a.x*b.y-b.x*a.y
    edgeLengthsMm.push(Math.round(Math.hypot(b.x-a.x,b.y-a.y)))
  }
  const area=Math.abs(twiceArea)/2
  if(area===0)throw Error('Outline must enclose an area.')
  const planAreaMm2=Math.round(area)
  const surfaceAreaMm2=pitchCentidegrees===null?null:Math.round(area/Math.cos(pitchCentidegrees*Math.PI/18000))
  if(surfaceAreaMm2!==null&&!Number.isSafeInteger(surfaceAreaMm2))throw Error('Surface area exceeds safe calculation range.')
  return {planAreaMm2,surfaceAreaMm2,edgeLengthsMm,perimeterMm:edgeLengthsMm.reduce((sum,edge)=>sum+edge,0)}
}
