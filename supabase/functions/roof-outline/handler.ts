type Deps={projectUrl:string;anonKey:string;apiKey:string;request:typeof fetch;infer:(input:{imageBase64:string;apiKey:string;commercialAiAllowed:boolean;cloudUploadAllowed:boolean})=>Promise<unknown>}
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'}
const json=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{...cors,'Content-Type':'application/json'}})
async function limitedBody(req:Request):Promise<string>{
 if(!req.body)throw Error('Missing body')
 const reader=req.body.getReader(),decoder=new TextDecoder();let size=0,raw=''
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>5600000){await reader.cancel();throw Error('Request too large')}raw+=decoder.decode(part.value,{stream:true})}return raw+decoder.decode()}finally{reader.releaseLock()}
}
export async function handleRoofOutline(req:Request,deps:Deps):Promise<Response>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(req.method!=='POST')return json(405,{error:'POST required'})
 const auth=req.headers.get('Authorization')
 if(!auth||!/^Bearer [^\s]+$/.test(auth))return json(401,{error:'Operator session required'})
 if(!deps.apiKey||!deps.anonKey||!deps.projectUrl)return json(503,{error:'AI service not configured'})
 let data:Record<string,unknown>,image:string,hash:string,width:number,height:number
 try{
  const parsed=JSON.parse(await limitedBody(req))
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Invalid request')
  data=parsed
  if(data.commercialAiAllowed!==true||data.cloudUploadAllowed!==true||typeof data.imageBase64!=='string'||data.imageBase64.length>5333336||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.imageBase64)||typeof data.imageSha256!=='string'||!/^[a-f0-9]{64}$/.test(data.imageSha256))throw Error('Invalid image or permission')
  image=data.imageBase64
  const binary=atob(image),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0))
  if(bytes.length<24||bytes.length>4000000||[137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].some((v,i)=>bytes[i]!==v))throw Error('Expected original PNG')
  const header=new DataView(bytes.buffer);width=header.getUint32(16);height=header.getUint32(20)
  if(width!==data.widthPx||height!==data.heightPx||width<1||height<1||width>4096||height>4096||width*height>16000000)throw Error('Image dimensions invalid')
  hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(hash!==data.imageSha256)throw Error('Image fingerprint mismatch')
 }catch{return json(400,{error:'Invalid calibrated PNG, image identity or permissions'})}
 try{
  const quota=await deps.request(deps.projectUrl+'/rest/v1/rpc/reserve_roof_inference',{method:'POST',headers:{Authorization:auth,apikey:deps.anonKey,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(10000)})
  if(quota.status===401||quota.status===403)return json(quota.status,{error:'Operator access denied'})
  if(!quota.ok)return json(503,{error:'Inference quota unavailable'})
  if(await quota.json()!==true)return json(429,{error:'Pilot request limit reached'})
 }catch{return json(503,{error:'Operator verification unavailable'})}
 try{
  const response=await deps.infer({imageBase64:image,apiKey:deps.apiKey,commercialAiAllowed:true,cloudUploadAllowed:true})
  const envelope={schemaVersion:1,provider:'roboflow',model:'sam3/sam3_final',imageSha256:hash,widthPx:width,heightPx:height,createdAt:new Date().toISOString(),response}
  if(JSON.stringify(envelope).length>2000000)return json(502,{error:'Inference result exceeds supported size'})
  return json(200,envelope)
 }catch{return json(502,{error:'Roof inference failed; no automatic retry'})}
}
