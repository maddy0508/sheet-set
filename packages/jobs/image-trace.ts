import {measurePlane} from './roof-geometry.ts'
import type {PointMm} from './roof-geometry.ts'
export type ImageCalibration={widthPx:number;heightPx:number;micrometresPerPixel:number;sourceName:string;licence:string;displayAndMeasureAllowed:boolean;aiAllowed:boolean}
export type ImageCaptureMetadata={
 providerImageId?:string
 capturedOn?:string
 horizontalAccuracyMm?:number
 limitations?:string
 externalAiUntil?:string
 localUseUntil?:string
}
export function parseImageCaptureMetadata(raw:unknown):ImageCaptureMetadata{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid image capture metadata.')
 const r=raw as Record<string,unknown>,out:ImageCaptureMetadata={}
 for(const [key,value] of Object.entries(r)){
  if(key==='horizontalAccuracyMm'){
   if(typeof value!=='number'||!Number.isSafeInteger(value)||value<1||value>1000000)throw Error('Reported horizontal accuracy must be 1–1,000,000 mm.')
   out.horizontalAccuracyMm=value
  }else if(key==='capturedOn'||key==='externalAiUntil'||key==='localUseUntil'){
   if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000')||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw Error('Enter a valid imagery capture or permission date.')
   out[key]=value
  }else if(key==='providerImageId'||key==='limitations'){
   if(typeof value!=='string'||!value.trim()||value.length>(key==='providerImageId'?120:500))throw Error('Invalid imagery '+key+'.')
   out[key]=value.trim()
  }else throw Error('Unknown image capture metadata field.')
 }
 if(!Object.keys(out).length)throw Error('Empty image capture metadata.')
 return out
}
export const isFictionalMapSample=(capture:ImageCaptureMetadata|undefined)=>capture?.providerImageId?.startsWith('fictional-map-roof-')===true
export type ImageEvidence=ImageCalibration&{capture?:ImageCaptureMetadata;id:string;jobId:string;createdAt:string;filename:string;sha256:string;blob:Blob}
// Permission dates are exclusive UTC dates, based on the operator's declared terms.
export function imageUseStatus(evidence:{capture?:ImageCaptureMetadata;aiAllowed?:boolean},now=Date.now()){
 const localUntil=evidence.capture?.localUseUntil
 const externalUntil=evidence.capture?.externalAiUntil
 const valid=(until:string|undefined)=>!until||now<Date.parse(until+'T00:00:00Z')
 const local=valid(localUntil)
 return {local,externalAi:local&&evidence.aiAllowed===true&&valid(externalUntil)}
}
export const hasImagePermissionDeadline=(capture:ImageCaptureMetadata|undefined)=>!!(capture?.localUseUntil||capture?.externalAiUntil)
export function imageTraceFrame(evidence:Pick<ImageEvidence,'id'|'sha256'|'widthPx'|'heightPx'|'micrometresPerPixel'>){
 return JSON.stringify([evidence.id,evidence.sha256,evidence.widthPx,evidence.heightPx,evidence.micrometresPerPixel])
}
export function validateImageCalibration(c:ImageCalibration):void{
 if(c.displayAndMeasureAllowed!==true||!c.sourceName.trim()||!c.licence.trim())throw Error('Confirm source, licence and permission for commercial display, storage and manual measurement.')
 if(typeof c.aiAllowed!=='boolean')throw Error('AI permission must be explicit.')
 if(!Number.isSafeInteger(c.widthPx)||!Number.isSafeInteger(c.heightPx)||c.widthPx<1||c.heightPx<1||c.widthPx>4096||c.heightPx>4096||c.widthPx*c.heightPx>16000000)throw Error('Image must be at most 4096 pixels per dimension and 16 megapixels.')
 if(!Number.isSafeInteger(c.micrometresPerPixel)||c.micrometresPerPixel<1||c.micrometresPerPixel>1000000)throw Error('Ground scale must be positive and no greater than 1000 mm/pixel, with up to three decimals.')
 if(Math.max(c.widthPx,c.heightPx)*c.micrometresPerPixel>1000000000)throw Error('Image extent exceeds local geometry range.')
}
export function traceToLocalPlane(c:ImageCalibration,pixels:readonly PointMm[]):PointMm[]{
 validateImageCalibration(c)
 const points=pixels.map(p=>{
  if(!Number.isSafeInteger(p.x)||!Number.isSafeInteger(p.y)||p.x<0||p.y<0||p.x>c.widthPx||p.y>c.heightPx)throw Error('Trace pixels must be whole numbers inside the image bounds.')
  return {x:Math.round(p.x*c.micrometresPerPixel/1000),y:Math.round(-p.y*c.micrometresPerPixel/1000)||0}
 })
 measurePlane(points,null)
 return points
}
export function parseGroundScale(text:string):number{
 const value=text.trim()
 if(!/^\d+(?:\.\d{1,3})?$/.test(value))throw Error('Enter ground scale in mm/pixel, up to three decimals.')
 const [whole,part='']=value.split('.')
 return Number(whole)*1000+Number(part.padEnd(3,'0'))
}
