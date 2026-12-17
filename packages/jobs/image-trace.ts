import {measurePlane} from './roof-geometry.ts'
import type {PointMm} from './roof-geometry.ts'
export type ImageCalibration={widthPx:number;heightPx:number;micrometresPerPixel:number;sourceName:string;licence:string;displayAndMeasureAllowed:boolean;aiAllowed:boolean}
export type ImageEvidence=ImageCalibration&{id:string;jobId:string;createdAt:string;filename:string;sha256:string;blob:Blob}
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
