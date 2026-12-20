import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectJobTransport } from './supabase-transport.ts'
import { prepareJob } from './jobs.ts'

const config={projectUrl:'https://example.supabase.co',publishableKey:'sb_publishable_test'}
const operator='00000000-0000-4000-8000-000000000001'
const prepared=prepareJob({customerName:'Example',address:'Example street',notes:''},{jobId:'j',customerId:'c',propertyId:'p',mutationId:'m',createdAt:'2026-12-17T00:00:00Z'})
if (!prepared.ok) throw Error('fixture')
const mutation=prepared.mutation
function fixture(responses:Response[]){
  const calls:{url:string;init?:RequestInit}[]=[]
  const request:typeof fetch=async (input,init)=>{calls.push({url:String(input),init});const response=responses.shift();if(!response)throw Error('network unavailable');return response}
  return {calls,request}
}
test('verified operator precedes any job transfer and RPC body preserves the exact mutation',async()=>{
  const f=fixture([Response.json(operator),Response.json({status:'applied',revision:0})])
  const transport=await connectJobTransport(config,'user-jwt',f.request)
  assert.deepEqual(transport.workspace,{origin:config.projectUrl,ownerId:operator})
  assert.equal(f.calls.length,1)
  assert.equal(f.calls[0]?.url,config.projectUrl+'/rest/v1/rpc/current_sheet_set_operator')
  assert.deepEqual(await transport.send(mutation),{kind:'applied',revision:0})
  assert.equal(f.calls[1]?.url,config.projectUrl+'/rest/v1/rpc/apply_job_mutation')
  assert.deepEqual(JSON.parse(String(f.calls[1]?.init?.body)),{p_mutation:mutation})
  assert.equal(new Headers(f.calls[1]?.init?.headers).get('Authorization'),'Bearer user-jwt')
  assert.equal(new Headers(f.calls[1]?.init?.headers).get('apikey'),config.publishableKey)
  assert.equal(f.calls[1]?.init?.redirect,'error')
})
test('unverified operator cannot obtain a transport',async()=>{
  for(const response of [new Response('',{status:403}),Response.json(null),Response.json('not-a-uuid')]){
    const f=fixture([response])
    await assert.rejects(connectJobTransport(config,'user-jwt',f.request))
    assert.equal(f.calls.length,1)
  }
})
test('invalid origins and secret keys are rejected before making requests',async()=>{
  for(const bad of [{...config,projectUrl:'http://example.supabase.co'},{...config,projectUrl:'https://example.supabase.co.evil.test'},{...config,projectUrl:'https://example.supabase.co/path'},{...config,publishableKey:'sb_secret_test'}]){
    const f=fixture([])
    await assert.rejects(connectJobTransport(bad,'user-jwt',f.request))
    assert.equal(f.calls.length,0)
  }
})
test('conflicts, authentication failures and uncertain responses are distinct',async()=>{
  const f=fixture([Response.json(operator),Response.json({status:'conflict',revision:2}),Response.json({status:'conflict',revision:null}),new Response('',{status:401}),Response.json({code:'22023'},{status:400}),new Response('',{status:503}),Response.json({status:'applied',revision:'0'})])
  const transport=await connectJobTransport(config,'user-jwt',f.request)
  assert.deepEqual(await transport.send(mutation),{kind:'conflict',revision:2})
  assert.deepEqual(await transport.send(mutation),{kind:'conflict',revision:null})
  assert.deepEqual(await transport.send(mutation),{kind:'auth'})
  assert.deepEqual(await transport.send(mutation),{kind:'failed',code:'22023'})
  assert.deepEqual(await transport.send(mutation),{kind:'retry'})
  assert.deepEqual(await transport.send(mutation),{kind:'retry'})
  assert.deepEqual(await transport.send(mutation),{kind:'retry'})
})
test('operator denial during sync is distinct from transient server failure',async()=>{
 for(const status of [401,403,503]){
  const rejected=(error:Error)=>status===503?error.name!=='OperatorAccessDenied':error.name==='OperatorAccessDenied'
  const denial=()=>new Response(null,{status})
  await assert.rejects(connectJobTransport(config,'user-jwt',fixture([denial()]).request),rejected)
  const f=fixture([Response.json(operator),denial(),denial(),denial()])
  const transport=await connectJobTransport(config,'user-jwt',f.request)
  await assert.rejects(transport.pull('0'),rejected)
  await assert.rejects(transport.pullImageManifest(),rejected)
  await assert.rejects(transport.pullInvoiceTemplate(),rejected)
 }
})
