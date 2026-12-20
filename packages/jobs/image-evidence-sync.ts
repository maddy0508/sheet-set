import {validateImageCalibration,parseImageCaptureMetadata} from './image-trace.ts'
import type {ImageEvidence} from './image-trace.ts'
export type EvidenceManifest=Omit<ImageEvidence,'blob'>&{sizeBytes:number;mimeType:string}
export const chunkSize=1000000
export const maxEvidenceSize=10000000
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const keys=['id','jobId','createdAt','filename','widthPx','heightPx','micrometresPerPixel','sourceName','licence','displayAndMeasureAllowed','aiAllowed','sha256','sizeBytes','mimeType'] as const
export function chunkCount(size:number):number{
 if(!Number.isSafeInteger(size)||size<1||size>maxEvidenceSize)throw Error('Invalid image size.')
 return Math.ceil(size/chunkSize)
}
export function parseEvidenceMetadata(raw:unknown):EvidenceManifest{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid image metadata.')
 const r=raw as EvidenceManifest
 if(Object.keys(r).length!==keys.length+Number(Object.hasOwn(r,'capture'))||keys.some(k=>!Object.hasOwn(r,k))||!uuid(r.id)||!uuid(r.jobId)||typeof r.createdAt!=='string'||!Number.isFinite(Date.parse(r.createdAt))||typeof r.filename!=='string'||!r.filename.trim()||r.filename.length>255||typeof r.sourceName!=='string'||r.sourceName.length>240||typeof r.licence!=='string'||r.licence.length>1000||typeof r.sha256!=='string'||!/^[0-9a-f]{64}$/.test(r.sha256)||!['image/png','image/jpeg','image/webp'].includes(r.mimeType))throw Error('Invalid image metadata.')
 chunkCount(r.sizeBytes)
 validateImageCalibration(r)
 const {id,jobId,createdAt,filename,widthPx,heightPx,micrometresPerPixel,sourceName,licence,displayAndMeasureAllowed,aiAllowed,sha256,sizeBytes,mimeType}=r
 const parsed:EvidenceManifest={id,jobId,createdAt,filename,widthPx,heightPx,micrometresPerPixel,sourceName,licence,displayAndMeasureAllowed,aiAllowed,sha256,sizeBytes,mimeType}
 if(Object.hasOwn(r,'capture'))parsed.capture=parseImageCaptureMetadata(r.capture)
 return parsed
}
export function parseEvidenceManifest(raw:unknown):EvidenceManifest[]{
 if(!Array.isArray(raw)||raw.length>1000)throw Error('Image manifest limit.')
 const rows=raw.map(parseEvidenceMetadata)
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate image evidence ID.')
 return rows
}
export function evidenceEqual(a:EvidenceManifest,b:EvidenceManifest):boolean{return keys.every(k=>a[k]===b[k])&&!!a.capture===!!b.capture&&(['providerImageId','capturedOn','horizontalAccuracyMm','limitations','externalAiUntil','localUseUntil'] as const).every(k=>a.capture?.[k]===b.capture?.[k])}
async function validateBlob(blob:Blob,m:EvidenceManifest){
 if(blob.size!==m.sizeBytes||blob.type!==m.mimeType)throw Error('Image byte count or MIME type mismatch.')
 const bytes=await blob.arrayBuffer(),prefix=new Uint8Array(bytes,0,Math.min(bytes.byteLength,12))
 const signature=m.mimeType==='image/png'?prefix.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>prefix[i]===n):m.mimeType==='image/jpeg'?prefix[0]===255&&prefix[1]===216&&prefix[2]===255:prefix.length>=12&&String.fromCharCode(...prefix.slice(0,4))==='RIFF'&&String.fromCharCode(...prefix.slice(8,12))==='WEBP'
 if(!signature)throw Error('Image format mismatch.')
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 if(digest!==m.sha256)throw Error('Image evidence fingerprint mismatch.')
 // Browser decode checks actual dimensions; Node test/runtime verifies signatures and bytes.
 if(typeof createImageBitmap==='function'){
  const bitmap=await createImageBitmap(blob)
  try{if(bitmap.width!==m.widthPx||bitmap.height!==m.heightPx)throw Error('Image dimensions mismatch.')}finally{bitmap.close()}
 }
}
export async function describeEvidence(e:ImageEvidence):Promise<EvidenceManifest>{
 const {blob,...meta}=e,m=parseEvidenceMetadata({...meta,sizeBytes:blob.size,mimeType:blob.type})
 await validateBlob(blob,m)
 return m
}
export async function encodeEvidenceChunk(blob:Blob,index:number):Promise<string>{
 const count=chunkCount(blob.size)
 if(!Number.isInteger(index)||index<0||index>=count)throw Error('Invalid image chunk index.')
 const bytes=new Uint8Array(await blob.slice(index*chunkSize,(index+1)*chunkSize).arrayBuffer())
 let binary=''
 for(const b of bytes)binary+=String.fromCharCode(b)
 return btoa(binary)
}
export async function assembleEvidence(raw:EvidenceManifest,chunks:string[]):Promise<ImageEvidence>{
 const m=parseEvidenceMetadata(raw)
 if(chunks.length!==chunkCount(m.sizeBytes))throw Error('Incomplete image transfer.')
 const parts=chunks.map((s,i)=>{
  const length=Math.min(chunkSize,m.sizeBytes-i*chunkSize)
  if(typeof s!=='string'||s.length!==Math.ceil(length/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('Invalid image chunk encoding.')
  const data=atob(s)
  if(data.length!==length)throw Error('Invalid image chunk length.')
  const bytes=new Uint8Array(length);for(let j=0;j<length;j++)bytes[j]=data.charCodeAt(j)
  return bytes.buffer
 })
 const {sizeBytes,mimeType,...meta}=m
 const blob=new Blob(parts,{type:mimeType})
 await validateBlob(blob,m)
 return {...meta,blob}
}
