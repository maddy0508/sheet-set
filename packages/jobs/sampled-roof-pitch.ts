import {measurePlane,type PointMm} from './roof-geometry.ts'
import {sameOutline} from './ai-pitch-suggestion.ts'

// A local, provisional fit of prepared roof-only samples, not a LAS/DSM reader.
// The checks reject inadequate input; they do not prove survey or model accuracy.
export function fitSampledRoofPitch(json:string,jobId:string,planeNumber:number,outline:readonly PointMm[],image?:{sha256:string;micrometresPerPixel:number}){
 const d=JSON.parse(json)
 measurePlane(outline,null)
 if(!d||d.schemaVersion!==1||d.kind!=='roof-surface-samples'||d.jobId!==jobId||
    d.planeNumber!==planeNumber||d.frame!=='local-mm'||d.surface!=='roof'||
    d.commercialMeasurementAllowed!==true||JSON.stringify(d.units)!=='["mm","mm","mm"]')
  throw Error('Roof samples need matching job, plane, local millimetres and documented measurement rights.')
 if(d.cropSha256!==undefined||d.surfaceSha256!==undefined||image){
  if(!image||d.cropSha256!==image.sha256||d.cropMicrometresPerPixel!==image.micrometresPerPixel||
     typeof d.surfaceSha256!=='string'||!/^([a-f0-9]{64})$/.test(d.surfaceSha256))
   throw Error('Roof samples do not match the current calibrated image and scale.')
  if(typeof d.verticalDatum!=='string'||!d.verticalDatum.trim()||d.verticalDatum.length>200||
     typeof d.permissionValidUntil!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.permissionValidUntil)||
     !Number.isFinite(Date.parse(d.permissionValidUntil))||
     new Date(d.permissionValidUntil).toISOString().slice(0,10)!==d.permissionValidUntil||
     Date.now()>=Date.parse(d.permissionValidUntil))
   throw Error('The DSM needs a declared vertical datum and current measurement permission.')
 }
 if(![d.sourceName,d.sourceId,d.modelVersion,d.capturedAt].every(v=>typeof v==='string'&&v.trim()&&v.length<=200)||
    !/^\d{4}-\d{2}-\d{2}T/.test(d.capturedAt)||!Number.isFinite(Date.parse(d.capturedAt))||
    !Number.isFinite(d.verticalUncertaintyMm)||d.verticalUncertaintyMm<=0||d.verticalUncertaintyMm>100000)
  throw Error('Enter the capture date, source, model version and stated vertical uncertainty.')
 if(!Array.isArray(d.planeVertices)||d.planeVertices.length!==outline.length||
    !d.planeVertices.every((p:PointMm)=>p&&Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.y))||
    !sameOutline(outline,d.planeVertices))throw Error('Sample outline does not match this plane.')
 const rows:unknown[]=d.samples
 if(!Array.isArray(rows)||rows.length<6||rows.length>5000)throw Error('Provide 6 to 5,000 roof samples.')
 const minX=Math.min(...outline.map(p=>p.x)),maxX=Math.max(...outline.map(p=>p.x))
 const minY=Math.min(...outline.map(p=>p.y)),maxY=Math.max(...outline.map(p=>p.y))
 const dx=maxX-minX,dy=maxY-minY
 const seen=new Set<string>()
 const points=rows.map(row=>{
  if(!Array.isArray(row)||row.length!==3||!row.every(x=>Number.isSafeInteger(x)&&Math.abs(x)<=1000000))
   throw Error('Each sample must be bounded whole-millimetre XYZ coordinates.')
  const [x,y,z]=row as [number,number,number]
  let inside=false
  for(let i=0;i<outline.length;i++){
   const a=outline[i]!,b=outline[(i+1)%outline.length]!
   if((b.x-a.x)*(y-a.y)===(b.y-a.y)*(x-a.x)&&x>=Math.min(a.x,b.x)&&x<=Math.max(a.x,b.x)&&y>=Math.min(a.y,b.y)&&y<=Math.max(a.y,b.y))
    throw Error('Use interior roof samples, not edge samples.')
   if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside
  }
  const key=x+','+y
  if(!inside||seen.has(key))throw Error('Samples must be distinct and inside the selected roof plane.')
  seen.add(key)
  return [(x-minX)/dx,(y-minY)/dy,z] as const
 })
 const n=points.length
 const mean=(i:0|1|2)=>points.reduce((s,p)=>s+p[i],0)/n
 const mx=mean(0),my=mean(1),mz=mean(2)
 let xx=0,xy=0,yy=0,xz=0,yz=0
 let lowX=1,highX=0,lowY=1,highY=0
 for(const [x,y,z] of points){
  const a=x-mx,b=y-my,c=z-mz
  xx+=a*a;xy+=a*b;yy+=b*b;xz+=a*c;yz+=b*c
  lowX=Math.min(lowX,x);highX=Math.max(highX,x);lowY=Math.min(lowY,y);highY=Math.max(highY,y)
 }
 const det=xx*yy-xy*xy
 if(highX-lowX<0.5||highY-lowY<0.5||det<=0.05*xx*yy)
  throw Error('Roof samples are too clustered or nearly in a line.')
 const ax=(xz*yy-yz*xy)/det,ay=(yz*xx-xz*xy)/det
 const residuals=points.map(([x,y,z])=>z-mz-ax*(x-mx)-ay*(y-my))
 const rms=Math.sqrt(residuals.reduce((s,r)=>s+r*r,0)/n)
 if(residuals.some(r=>Math.abs(r)>d.verticalUncertaintyMm))
  throw Error('Samples do not fit one roof surface within the stated vertical uncertainty.')
 const pitchCentidegrees=Math.round(Math.atan(Math.hypot(ax/dx,ay/dy))*18000/Math.PI)
 if(!Number.isFinite(rms)||pitchCentidegrees>=9000)throw Error('The fitted slope is out of range.')
 return {pitchCentidegrees,residualMm:Math.round(rms*10)/10,sampleCount:n,verticalUncertaintyMm:Number(d.verticalUncertaintyMm),
  source:String(d.sourceName)+' · '+String(d.sourceId),version:String(d.modelVersion),capturedAt:String(d.capturedAt),
  verticalDatum:image?String(d.verticalDatum):undefined}
}
