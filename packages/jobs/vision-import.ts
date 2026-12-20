import {MAX_EVALUATED_PIXELS} from './vision-physical.ts'

type VerifiedCrop = {imageSha256:string;cropSha256:string;width:number;height:number}
const identity=[1,0,0,0,1,0]
const digest=/^[a-f0-9]{64}$/
const isObject=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)

// Normalized offline benchmark envelope only. The caller supplies independently
// verified capture digests and dimensions; a matching string does not prove
// asset rights or model provenance. No native vendor decoding or transport.
export function importOfflineMask(id:string,crop:VerifiedCrop,raw:unknown){
 if(!id.trim()||!isObject(raw))throw Error('Invalid benchmark result.')
 if(raw.model!=='SAM 3'&&raw.model!=='RF-DETR'||typeof raw.version!=='string'||!raw.version.trim()||raw.version.length>120)
  throw Error('Missing model identity.')
 for(const key of ['imageSha256','cropSha256'] as const)
  if(!digest.test(crop[key])||crop[key]!==raw[key])throw Error('Capture digest mismatch.')
 const {width,height}=crop,area=width*height
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||
    !Number.isSafeInteger(area)||area>MAX_EVALUATED_PIXELS||raw.width!==width||raw.height!==height)
  throw Error('Crop dimensions mismatch or exceed the offline evaluation limit.')
 const transform=raw.transform
 if(!Array.isArray(transform)||transform.length!==6||identity.some((value,i)=>transform[i]!==value))
  throw Error('Unverified pixel transform.')
 if(typeof raw.building!=='string'||!raw.building.trim()||raw.building.length>120||
    !Array.isArray(raw.pixels)||!raw.pixels.length||raw.pixels.length>area||
    raw.pixels.some(p=>!Number.isSafeInteger(p)||p<0||p>=area)||new Set(raw.pixels).size!==raw.pixels.length)
  throw Error('Invalid segmentation mask.')
 return {prediction:{id,building:raw.building,pixels:[...raw.pixels] as number[]},
  provenance:{...crop,model:raw.model,version:raw.version,transform:[...identity]},reviewRequired:true as const}
}
