import {traceToLocalPlane,validateImageCalibration} from './image-trace.ts'
import type {ImageCalibration} from './image-trace.ts'
import type {PointMm} from './roof-geometry.ts'
export type OutlineEvidence=ImageCalibration&{sha256:string}
export type AiOutlineReference={runJson:string;candidateIndex:number}
type Candidate={confidence:number;pixels:PointMm[];vertices:PointMm[]}
function obj(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid outline response.');return value as Record<string,unknown>}
function eq(a:PointMm,b:PointMm){return a.x===b.x&&a.y===b.y}
export function parseRoofOutlineRun(raw:string,evidence:OutlineEvidence):{candidates:Candidate[];rejected:number}{
 validateImageCalibration(evidence)
 if(!evidence.aiAllowed)throw Error('Commercial AI analysis permission is required for this image.')
 if(raw.length>2000000)throw Error('Outline response is too large.')
 const run=obj(JSON.parse(raw))
 if(run.schemaVersion!==1||run.provider!=='roboflow'||run.model!=='sam3/sam3_final'||! /^[0-9a-f]{64}$/.test(evidence.sha256)||run.imageSha256!==evidence.sha256||run.widthPx!==evidence.widthPx||run.heightPx!==evidence.heightPx)throw Error('Outline run does not match the selected image or supported model.')
 const response=obj(run.response)
 if(!Array.isArray(response.prompt_results)||response.prompt_results.length!==1)throw Error('Expected one roof concept prompt result.')
 const prompt=obj(response.prompt_results[0])
 if(prompt.prompt_index!==0||!Array.isArray(prompt.predictions)||prompt.predictions.length>100)throw Error('Unexpected roof prediction response.')
 const candidates:Candidate[]=[]
 let rejected=0
 for(const prediction of prompt.predictions){
  try{
   const p=obj(prediction)
   if(p.format!=='polygon'||typeof p.confidence!=='number'||!Number.isFinite(p.confidence)||p.confidence<0||p.confidence>1||!Array.isArray(p.masks)||p.masks.length!==1)throw Error('Unsupported mask.')
   const ring=p.masks[0]
   if(!Array.isArray(ring)||ring.length<3||ring.length>10000)throw Error('Unsupported ring.')
   let pixels:PointMm[]=[]
   for(const pair of ring){
    if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='number'||typeof pair[1]!=='number'||!Number.isSafeInteger(pair[0])||!Number.isSafeInteger(pair[1])||pair[0]<0||pair[1]<0||pair[0]>evidence.widthPx||pair[1]>evidence.heightPx)throw Error('Invalid pixel coordinates.')
    const point={x:pair[0],y:pair[1]}
    if(!pixels.length||!eq(pixels[pixels.length-1]!,point))pixels.push(point)
   }
   if(pixels.length>1&&eq(pixels[0]!,pixels[pixels.length-1]!))pixels.pop()
   // Remove only exactly collinear intermediate points, never approximate an outline.
   let changed=true
   while(changed&&pixels.length>3){
    changed=false
    const next=pixels.filter((b,i)=>{const a=pixels[(i+pixels.length-1)%pixels.length]!,c=pixels[(i+1)%pixels.length]!;const remove=(b.x-a.x)*(c.y-b.y)===(b.y-a.y)*(c.x-b.x)&&(b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)>0;if(remove)changed=true;return !remove})
    pixels=next
   }
   const vertices=traceToLocalPlane(evidence,pixels)
   candidates.push({confidence:p.confidence,pixels,vertices})
  }catch{rejected++}
 }
 return {candidates,rejected}
}
export type PilotInput={imageBase64:string;apiKey:string;commercialAiAllowed:boolean;cloudUploadAllowed:boolean}
export async function runSam3Pilot(input:PilotInput,request:typeof fetch=fetch):Promise<unknown>{
 if(input.commercialAiAllowed!==true||input.cloudUploadAllowed!==true)throw Error('Explicit commercial AI and cloud upload permissions are required.')
 if(!input.apiKey.trim()||!input.imageBase64||input.imageBase64.length>14000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(input.imageBase64))throw Error('A valid image and server-side API key are required.')
 const response=await request('https://serverless.roboflow.com/sam3/concept_segment',{method:'POST',headers:{Authorization:'Bearer '+input.apiKey,'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),model_id:'sam3/sam3_final',image:{type:'base64',value:input.imageBase64},prompts:[{type:'text',text:'building roof'}],format:'polygon',output_prob_thresh:0.5}),redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(60000)})
 if(!response.ok)throw Error('Roboflow pilot returned HTTP '+response.status+'. No automatic retry.')
 if(!response.body)throw Error('Missing inference response.')
 const reader=response.body.getReader(),decoder=new TextDecoder()
 let size=0,raw=''
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>1900000){await reader.cancel();throw Error('Inference response exceeds limit.')}raw+=decoder.decode(part.value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
 return JSON.parse(raw)
}
