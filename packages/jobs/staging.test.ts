import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkStaging} from '../../scripts/check-staging.mjs'

const origin='https://sheet-set-staging.vercel.app'
const backend='https://hrxvvuzssgyfvawtskjm.supabase.co'
const bundle=backend+' "sb_publishable_example"'
function fixture(source:string,disable_signup:unknown=true){
 const requests:string[]=[]
 const request:typeof fetch=async(input,init)=>{
  const url=String(input)
  requests.push(url)
  assert.equal(init?.redirect,'error')
  assert.equal(init?.method,'GET')
  if(url===origin+'/')return new Response('<script type="module" crossorigin src="/assets/index-test.js"></script>')
  if(url===origin+'/assets/index-test.js')return new Response(source)
  assert.equal(url,backend+'/auth/v1/settings')
  assert.equal(new Headers(init?.headers).get('apikey'),'sb_publishable_example')
  return Response.json({disable_signup})
 }
 return {request,requests}
}
test('staging preflight rejects foreign or mixed project bindings before Auth',async()=>{
 for(const source of ['',bundle+' https://other.supabase.co',bundle.replace(backend,'https://other.supabase.co')]){
  const {request,requests}=fixture(source)
  await assert.rejects(checkStaging(request),/binding/)
  assert.equal(requests.length,2)
 }
})
test('staging requires explicit signup closure and never prints the public key',async()=>{
 for(const flag of [false,null,'true'])await assert.rejects(checkStaging(fixture(bundle,flag).request),/signup/)
 assert.equal(await checkStaging(fixture(bundle).request),'/assets/index-test.js')
})
test('staging stops at an unexpected or additional script without fetching it',async()=>{
 for(const html of ['<script src="https://other.example/assets/index-test.js"></script>',
  '<script src="/assets/index-test.js"></script><script src="/extra.js"></script>']){
  const calls:string[]=[]
  await assert.rejects(checkStaging(async input=>{
   calls.push(String(input))
   return new Response(html)
  }),/entry script/)
  assert.deepEqual(calls,[origin+'/'])
 }
})
