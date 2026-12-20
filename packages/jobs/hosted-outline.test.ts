import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handleRoofOutline} from '../../supabase/functions/roof-outline/handler.ts'
import {requestHostedOutline} from './hosted-outline.ts'
const bytes=new Uint8Array(24);bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,100,0,0,0,100])
const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
const payload={imageBase64:btoa(String.fromCharCode(...bytes)),imageSha256:hash,widthPx:100,heightPx:100,commercialAiAllowed:true,cloudUploadAllowed:true}
const req=(body:unknown,token='Bearer user-token')=>new Request('https://example.supabase.co/functions/v1/roof-outline',{method:'POST',headers:{Authorization:token,'Content-Type':'application/json'},body:JSON.stringify(body)})
function fixture(status=200,allowed=true){
 let reservations=0, runs=0
 const deps={projectUrl:'https://example.supabase.co',anonKey:'test-anon',apiKey:'secret-not-returned',request:async(input:RequestInfo|URL,init?:RequestInit)=>{
  if(String(input).endsWith('/rest/v1/rpc/reserve_roof_inference')){
   reservations++;assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer user-token')
   return Response.json(allowed,{status})
  }
  throw Error('Unexpected fetch')
 },infer:async()=>{runs++;return {prompt_results:[]}}}
 return {deps,counts:()=>[reservations,runs]}
}
test('valid request reserves a quota then returns an image-bound envelope',async()=>{
 const f=fixture(),r=await handleRoofOutline(req(payload),f.deps)
 assert.equal(r.status,200);assert.deepEqual(f.counts(),[1,1])
 const body=await r.json();assert.equal(body.imageSha256,hash);assert.equal(body.model,'sam3/sam3_final');assert.ok(!JSON.stringify(body).includes('secret-not-returned'))
})
test('unauthorised, exhausted quota and invalid requests never invoke model',async()=>{
 for(const [data,token,status,allowed,want] of [[payload,'',200,true,401],[payload,'Bearer user-token',403,true,403],[payload,'Bearer user-token',200,false,429],[{...payload,cloudUploadAllowed:false},'Bearer user-token',200,true,400],[{...payload,imageSha256:'b'.repeat(64)},'Bearer user-token',200,true,400]] as const){
  const f=fixture(status,allowed),r=await handleRoofOutline(req(data,token),f.deps);assert.equal(r.status,want);assert.equal(f.counts()[1],0)
 }
})
test('browser transport sends only image and permission metadata to backend',async()=>{
 const evidence={id:'image',jobId:'job',filename:'roof.png',createdAt:'2026-01-01',blob:new Blob([bytes],{type:'image/png'}),sha256:hash,widthPx:100,heightPx:100,micrometresPerPixel:100000,sourceName:'fixture',licence:'fixture',displayAndMeasureAllowed:true,aiAllowed:true}
 const request:typeof fetch=async(input,init)=>{
  assert.equal(String(input),'https://example.supabase.co/functions/v1/roof-outline')
  assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer user-token')
  assert.deepEqual(JSON.parse(String(init?.body)),payload)
  return Response.json({schemaVersion:1,provider:'roboflow',model:'sam3/sam3_final',imageSha256:hash,widthPx:100,heightPx:100,response:{prompt_results:[{prompt_index:0,predictions:[]}]}})
 }
 await assert.rejects(requestHostedOutline({projectUrl:'https://example.supabase.co',publishableKey:'sb_publishable_test'},'user-token',evidence,false,request))
 const raw=await requestHostedOutline({projectUrl:'https://example.supabase.co',publishableKey:'sb_publishable_test'},'user-token',evidence,true,request)
 assert.equal(JSON.parse(raw).imageSha256,hash)
})
test('external permission expiry blocks transport while local use stays open until its own deadline',async()=>{
 const {imageUseStatus,parseImageCaptureMetadata}=await import('./image-trace.ts')
 const capture=parseImageCaptureMetadata({externalAiUntil:'2026-12-20',localUseUntil:'2999-01-02'})
 const evidence={id:'image',jobId:'job',filename:'roof.png',createdAt:'2026-01-01',blob:new Blob([bytes],{type:'image/png'}),sha256:hash,widthPx:100,heightPx:100,micrometresPerPixel:100000,sourceName:'fixture',licence:'fixture',displayAndMeasureAllowed:true,aiAllowed:true,capture}
 assert.deepEqual(imageUseStatus(evidence,Date.parse('2026-12-19T23:59:59.999Z')),{local:true,externalAi:true})
 assert.deepEqual(imageUseStatus(evidence,Date.parse('2026-12-20T00:00:00Z')),{local:true,externalAi:false})
 const expired={...evidence,capture:{localUseUntil:'2001-01-02'}}
 assert.deepEqual(imageUseStatus(expired),{local:false,externalAi:false})
 let calls=0
 const request:typeof fetch=async()=>{calls++;throw Error('Must not send image')}
 const config={projectUrl:'https://example.supabase.co',publishableKey:'sb_publishable_test'}
 await assert.rejects(requestHostedOutline(config,'user-token',{...evidence,capture:{externalAiUntil:'2001-01-01'}},true,request),/permission.*expired/i)
 await assert.rejects(requestHostedOutline(config,'user-token',expired,true,request),/permission.*expired/i)
 assert.equal(calls,0)
 assert.throws(()=>parseImageCaptureMetadata({localUseUntil:'2026-02-30'}),/valid/)
})
