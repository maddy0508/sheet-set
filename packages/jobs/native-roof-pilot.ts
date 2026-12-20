import {parseImageCaptureMetadata,validateImageCalibration,traceToLocalPlane} from './image-trace.ts'
import type {ImageEvidence} from './image-trace.ts'
import {measurePlane} from './roof-geometry.ts'
import type {PointMm} from './roof-geometry.ts'
import {parseRoofOutlineRun} from './ai-outline.ts'

const obj=(v:unknown):Record<string,unknown>=>{
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Expected a pilot record object.')
 return v as Record<string,unknown>
}
const text=(v:unknown,max=500):string=>{
 if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw Error('Missing pilot record text.')
 return v.trim()
}
const integer=(v:unknown,min:number,max:number):number=>{
 if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw Error('Invalid pilot record measurement or coordinate.')
 return v
}
const date=(v:unknown):string=>parseImageCaptureMetadata({capturedOn:v}).capturedOn!

// Same native crop checks in the CLI and editor. Source digest and rights are
// declarations; the original GeoTIFF must already have passed the GDAL intake.
export async function verifyNativeRoofCapture(bytes:ArrayBuffer,manifest:unknown,today=new Date().toISOString().slice(0,10)){
 const m=obj(manifest),data=new Uint8Array(bytes),view=new DataView(bytes)
 if(data.length<24||data.length>10000000||data.slice(0,8).join(',')!=='137,80,78,71,13,10,26,10'||
    data.slice(12,16).join(',')!=='73,72,68,82')throw Error('Use the native calibrated PNG for this pilot.')
 const widthPx=view.getUint32(16),heightPx=view.getUint32(20)
 const imageSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 if(m.imageSha256!==imageSha256||m.widthPx!==widthPx||m.heightPx!==heightPx||
    m.commercialAiAllowed!==true||m.cloudUploadAllowed!==true||m.displayAndMeasureAllowed!==true)
  throw Error('Image identity, dimensions or permissions invalid.')
 const calibration={sha256:imageSha256,widthPx,heightPx,micrometresPerPixel:integer(m.micrometresPerPixel,1,1000000),
  sourceName:text(m.sourceName),licence:text(m.licence),displayAndMeasureAllowed:true,aiAllowed:true}
 validateImageCalibration(calibration)
 const sourceSha256=text(m.sourceSha256,64)
 const permissionReference=text(m.permissionReference)
 const permissionValidUntil=date(m.permissionValidUntil)
 const capture={providerImageId:text(m.providerImageId,120),capturedOn:date(m.capturedOn),
  horizontalAccuracyMm:integer(m.horizontalAccuracyMm,1,1000000)}
 if(!/^[a-f0-9]{64}$/.test(sourceSha256)||capture.capturedOn>today||permissionValidUntil<today)
  throw Error('Missing or expired crop provenance or permission.')
 const c=obj(m.nativeCrop),epsg=integer(c.epsg,1,99999),x=integer(c.x,0,Number.MAX_SAFE_INTEGER),y=integer(c.y,0,Number.MAX_SAFE_INTEGER)
 const sourceWidthPx=integer(c.sourceWidthPx,1,Number.MAX_SAFE_INTEGER),sourceHeightPx=integer(c.sourceHeightPx,1,Number.MAX_SAFE_INTEGER)
 const metres=calibration.micrometresPerPixel/1000000
 function transform(v:unknown):number[]{
  if(!Array.isArray(v)||v.length!==6||!v.every(n=>typeof n==='number'&&Number.isFinite(n))||
    Math.abs(v[1]-metres)>1e-12||v[2]!==0||v[4]!==0||Math.abs(v[5]+metres)>1e-12)
   throw Error('Crop native scale or affine is invalid.')
  return v
 }
 const s=transform(c.sourceTransform),t=transform(c.cropTransform)
 if(![7854,7855,28354,28355].includes(epsg)||x>sourceWidthPx-widthPx||y>sourceHeightPx-heightPx||
    Math.abs(t[0]!-(s[0]!+x*s[1]!))>1e-8||Math.abs(t[3]!-(s[3]!+y*s[5]!))>1e-8)
  throw Error('Crop dimensions, native scale or offset do not match.')
 return {schemaVersion:1,status:'checked-local-package-only',imageSha256,sourceSha256,widthPx,heightPx,
  micrometresPerPixel:calibration.micrometresPerPixel,nativeCrop:{epsg,x,y,sourceWidthPx,sourceHeightPx,sourceTransform:s,cropTransform:t},
  capture,permissionReference,permissionValidUntil,calibration} as const
}
type Capture=Awaited<ReturnType<typeof verifyNativeRoofCapture>>
export async function matchNativeRoofEvidence(evidence:ImageEvidence,manifest:unknown,today?:string){
 const verified=await verifyNativeRoofCapture(await evidence.blob.arrayBuffer(),manifest,today)
 const c=verified.calibration
 if(evidence.blob.type!=='image/png'||evidence.sha256!==c.sha256||evidence.widthPx!==c.widthPx||evidence.heightPx!==c.heightPx||
    evidence.micrometresPerPixel!==c.micrometresPerPixel||evidence.sourceName!==c.sourceName||evidence.licence!==c.licence||
    evidence.aiAllowed!==true||evidence.displayAndMeasureAllowed!==true||
    evidence.capture?.providerImageId!==verified.capture.providerImageId||evidence.capture?.capturedOn!==verified.capture.capturedOn||
    evidence.capture?.horizontalAccuracyMm!==verified.capture.horizontalAccuracyMm)
  throw Error('Saved image evidence does not match native capture record.')
 return verified
}
export function parsePilotFieldReference(raw:unknown,capture:Capture,today=new Date().toISOString().slice(0,10)){
 const r=obj(raw)
 if(r.schemaVersion!==1||r.imageSha256!==capture.imageSha256||r.providerImageId!==capture.capture.providerImageId||
    r.independent!==true||!['field','survey'].includes(String(r.method)))
  throw Error('Independent field/survey reference must match this exact capture.')
 const measuredOn=date(r.measuredOn)
 if(measuredOn>today)throw Error('Reference measurement date is in the future.')
 const p=obj(r.targetPixel)
 const targetPixel={x:integer(p.x,0,capture.widthPx-1),y:integer(p.y,0,capture.heightPx-1)}
 if(!Array.isArray(r.checks)||r.checks.length<2||r.checks.length>100)throw Error('At least two independent check lengths are required.')
 const checks=r.checks.map(v=>{
  const a=obj(v),fromVertex=integer(a.fromVertex,1,100),toVertex=integer(a.toVertex,1,100)
  if(fromVertex===toVertex)throw Error('Each check must refer to distinct corners.')
  return {label:text(a.label,120),fromVertex,toVertex,lengthMm:integer(a.lengthMm,1,3000000),
   uncertaintyMm:integer(a.uncertaintyMm,1,1000000)}
 })
 if(new Set(checks.map(v=>[v.fromVertex,v.toVertex].sort((a,b)=>a-b).join(','))).size!==checks.length)
  throw Error('Reference check pairs must be distinct.')
 return {schemaVersion:1,imageSha256:capture.imageSha256,providerImageId:capture.capture.providerImageId,
  independent:true,method:String(r.method),measuredOn,referenceId:text(r.referenceId),buildingReference:text(r.buildingReference),
  targetPixel,checks,planAreaMm2:integer(r.planAreaMm2,1,1000000000000),areaUncertaintyMm2:integer(r.areaUncertaintyMm2,1,1000000000000)} as const
}
type Reference=ReturnType<typeof parsePilotFieldReference>
function pointLocation(point:PointMm,ring:readonly PointMm[]):'inside'|'outside'|'boundary'{
 let inside=false
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[j]!,b=ring[i]!
  const cross=(b.x-a.x)*(point.y-a.y)-(b.y-a.y)*(point.x-a.x)
  if(cross===0&&point.x>=Math.min(a.x,b.x)&&point.x<=Math.max(a.x,b.x)&&point.y>=Math.min(a.y,b.y)&&point.y<=Math.max(a.y,b.y))return 'boundary'
  if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)inside=!inside
 }
 return inside?'inside':'outside'
}
export function compareNativeRoofPilot(capture:Capture,reference:Reference,rawRun:string,candidateIndex:number,reviewedPixels:readonly PointMm[]){
 if(reference.imageSha256!==capture.imageSha256||reference.providerImageId!==capture.capture.providerImageId)throw Error('Field reference does not match this capture.')
 const parsed=parseRoofOutlineRun(rawRun,capture.calibration)
 const candidate=parsed.candidates[candidateIndex]
 if(!candidate||parsed.rejected>0)throw Error('Pilot requires an intact candidate set; reject or resolve invalid masks.')
 const locations=parsed.candidates.map(c=>pointLocation(reference.targetPixel,c.pixels))
 if(locations.includes('boundary')||locations.filter(l=>l==='inside').length!==1||locations[candidateIndex]!=='inside'||pointLocation(reference.targetPixel,reviewedPixels)!=='inside')
  throw Error('Wrong or ambiguous building: selected outline must uniquely contain the independently identified target.')
 const touchesCrop=(r:readonly PointMm[])=>r.some(p=>p.x===0||p.y===0||p.x===capture.widthPx||p.y===capture.heightPx)
 if(touchesCrop(candidate.pixels)||touchesCrop(reviewedPixels))throw Error('Pilot outline touches the crop edge; obtain a complete roof crop.')
 if(candidate.pixels.length!==reviewedPixels.length)throw Error('Corner count changed; remap independent checks before using this pilot outline.')
 const reviewed=traceToLocalPlane(capture.calibration,reviewedPixels)
 function measure(vertices:readonly PointMm[]){
  const m=measurePlane(vertices,null)
  const checks=reference.checks.map(c=>{
   const a=vertices[c.fromVertex-1],b=vertices[c.toVertex-1]
   if(!a||!b)throw Error('Map the field check to existing outline corners (one-based).')
   const proposedMm=Math.round(Math.hypot(a.x-b.x,a.y-b.y))
   return {...c,proposedMm,deltaMm:proposedMm-c.lengthMm}
  })
  return {checks,planAreaMm2:m.planAreaMm2,referenceAreaMm2:reference.planAreaMm2,
   areaDeltaMm2:m.planAreaMm2-reference.planAreaMm2,areaErrorPercent:100*(m.planAreaMm2-reference.planAreaMm2)/reference.planAreaMm2,
   pitchCentidegrees:null,surfaceAreaMm2:null}
 }
 return {schemaVersion:1,status:'comparison-only-not-release',capture,reference,candidateIndex,rawRun,
  originalPixels:candidate.pixels,reviewedPixels,proposed:measure(candidate.vertices),reviewed:measure(reviewed)} as const
}
