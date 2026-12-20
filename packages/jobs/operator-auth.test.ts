import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signInOperator, signOutOperator } from './operator-auth.ts'
const config={projectUrl:'https://example.supabase.co',publishableKey:'sb_publishable_test'}
const id='00000000-0000-4000-8000-000000000001'
test('password exchange is followed by server-side operator verification',async()=>{
 const calls:string[]=[]
 const request:typeof fetch=async(input,init)=>{
   calls.push(String(input))
   assert.equal(init?.redirect,'error')
   if(calls.length===1){assert.equal(new Headers(init?.headers).get('apikey'),config.publishableKey);assert.deepEqual(JSON.parse(String(init?.body)),{email:'example@example.test',password:'test-password'});return Response.json({access_token:'test-access',expires_in:3600})}
   assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer test-access')
   return Response.json(id)
 }
 const session=await signInOperator(config,'example@example.test','test-password',request)
 assert.deepEqual(calls,[config.projectUrl+'/auth/v1/token?grant_type=password',config.projectUrl+'/rest/v1/rpc/current_sheet_set_operator'])
 assert.equal(session.workspace.ownerId,id)
 assert.equal(session.accessToken,'test-access')
 assert.ok(session.expiresAt>Date.now())
})
test('a valid login without operator permission never unlocks the app',async()=>{
 let n=0
 const request:typeof fetch=async()=>++n===1?Response.json({access_token:'test-access',expires_in:3600}):new Response('',{status:403})
 await assert.rejects(signInOperator(config,'x@y.test','password',request),/operator/i)
})
test('invalid project and expired session are rejected',async()=>{
 let called=false
 const request:typeof fetch=async()=>{called=true;return Response.json({access_token:'x',expires_in:0})}
 await assert.rejects(signInOperator({...config,projectUrl:'https://example.evil.test'},'x@y.test','password',request))
 assert.equal(called,false)
 await assert.rejects(signInOperator(config,'x@y.test','password',request),/session/i)
})
test('sign-out uses local scope and rejects unsuccessful server revocation',async()=>{
 const request:typeof fetch=async(input,init)=>{
   assert.equal(String(input),config.projectUrl+'/auth/v1/logout?scope=local')
   assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer test-access')
   return new Response(null,{status:204})
 }
 await signOutOperator(config,'test-access',request)
 await assert.rejects(signOutOperator(config,'test-access',async()=>new Response('',{status:500})))
})
test('failed operator verification attempts local logout and preserves the denial if logout fails',async()=>{
 const calls:{url:string;auth:string|null}[]=[]
 const request:typeof fetch=async(input,init)=>{
   calls.push({url:String(input),auth:new Headers(init?.headers).get('Authorization')})
   if(calls.length===1)return Response.json({access_token:'denied-access',expires_in:3600})
   return new Response(null,{status:calls.length===2?403:503})
 }
 await assert.rejects(signInOperator(config,'denied@example.test','password',request),/operator/i)
 assert.deepEqual(calls.slice(2),[{url:config.projectUrl+'/auth/v1/logout?scope=local',auth:'Bearer denied-access'}])
})
