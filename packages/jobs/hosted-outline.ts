import {validateBackendConfig} from './supabase-transport.ts'
import type {BackendConfig} from './supabase-transport.ts'
import {imageUseStatus} from './image-trace.ts'
import type {ImageEvidence} from './image-trace.ts'
import {parseRoofOutlineRun} from './ai-outline.ts'
export type HostedOutline=(evidence:ImageEvidence,consent:boolean)=>Promise<string>
export async function requestHostedOutline(config:BackendConfig,accessToken:string,evidence:ImageEvidence,consent:boolean,request:typeof fetch=fetch):Promise<string>{
 const url=validateBackendConfig(config)
 if(!accessToken||!consent||!evidence.aiAllowed||!evidence.displayAndMeasureAllowed)throw Error('Verified operator and explicit AI upload permission required.')
 if(!imageUseStatus(evidence).externalAi)throw Error('Declared permission for external AI processing or local image use has expired.')
 if(evidence.blob.type!=='image/png'||evidence.blob.size<1||evidence.blob.size>4000000)throw Error('Hosted trial requires original calibrated PNG under 4 MB.')
 const bytes=new Uint8Array(await evidence.blob.arrayBuffer())
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 if(hash!==evidence.sha256)throw Error('Image evidence changed.')
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
 if(!imageUseStatus(evidence).externalAi)throw Error('Declared permission expired before the request was sent.')
 const response=await request(url.origin+'/functions/v1/roof-outline',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({imageBase64:btoa(binary),imageSha256:hash,widthPx:evidence.widthPx,heightPx:evidence.heightPx,commercialAiAllowed:true,cloudUploadAllowed:true}),redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(90000)})
 if(!response.ok)throw Error(response.status===429?'Pilot limit reached (3 per 24h, 10 per 30 days).':'Roof AI unavailable (HTTP '+response.status+'). No automatic retry.')
 const raw=await response.text()
 parseRoofOutlineRun(raw,evidence)
 return raw
}
