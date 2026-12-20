import {test} from 'node:test'
import assert from 'node:assert/strict'
import {archiveSource,fetchArchiveImage} from './aerial-archive.ts'
const point:[number,number]=[144.748,-36.129]
const noop:typeof fetch=()=>{throw Error('Unexpected network request')}
const header=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,2,0,0,0,2,0])
test('archive refuses unverified areas and invalid coordinates before any provider request',async()=>{
 const called:typeof fetch=()=>{assert.fail('Unexpected network request')}
 for(const outside of [[144.28,-36.76],[Infinity,0],[144.75,36.1]] as [number,number][]){
  assert.deepEqual(await fetchArchiveImage(outside,undefined,called),{kind:'outside-pilot'})
 }
})
test('point lookup distinguishes explicit no data from request failure and never retries',async()=>{
 let calls=0
 const response=(value:unknown):typeof fetch=>async()=>{calls++;return new Response(JSON.stringify(value))}
 assert.equal((await fetchArchiveImage(point,undefined,response({value:'NoData'}))).kind,'no-coverage')
 assert.equal((await fetchArchiveImage(point,undefined,response({value:'253,253,253,253'}))).kind,'no-coverage')
 assert.equal((await fetchArchiveImage(point,undefined,response({error:{code:403}}))).kind,'unavailable')
 assert.equal((await fetchArchiveImage(point,undefined,async()=>{calls++;return new Response(null,{status:403})})).kind,'unavailable')
 assert.equal(calls,4)
 assert.equal((await fetchArchiveImage(point,undefined,noop)).kind,'unavailable')
})
test('archive uses a fixed service, bounded display export and anonymous no-store requests',async()=>{
 const urls:URL[]=[]
 const options:RequestInit[]=[]
 const mock:typeof fetch=async(url,opts)=>{
  const u=new URL(String(url));urls.push(u);options.push(opts!)
  return u.pathname.endsWith('/identify')?Response.json({value:'19,35,50,100'}):
   new Response(header,{headers:{'Content-Type':'image/png'}})
 }
 const result=await fetchArchiveImage(point,undefined,mock)
 assert.equal(result.kind,'available')
 assert.deepEqual(urls.map(u=>u.href.split('?')[0]),[archiveSource.service+'/identify',archiveSource.service+'/exportImage'])
 assert.deepEqual(JSON.parse(urls[0]!.searchParams.get('geometry')!),{x:144.748,y:-36.129,spatialReference:{wkid:4326}})
 assert.equal(urls[1]!.searchParams.get('size'),'512,512')
 assert.equal(urls[1]!.searchParams.get('adjustAspectRatio'),'false')
 for(const o of options){assert.equal(o.credentials,'omit');assert.equal(o.cache,'no-store');assert.equal(o.redirect,'error');assert.equal(o.referrerPolicy,'no-referrer')}
 if(result.kind==='available')assert.deepEqual(result.image.corners,[[144.74736,-36.12848],[144.74864,-36.12848],[144.74864,-36.12952],[144.74736,-36.12952]])
})

test('the bundled archive verifies its exact bytes and only covers its public-site footprint',async()=>{
 const {readFile}=await import('node:fs/promises')
 const {inBundledEchucaCoverage,verifyBundledArchive,publicEchucaArchive}=await import('./aerial-archive.ts')
 const bytes=await readFile(new URL('../../apps/web/public/'+publicEchucaArchive.path,import.meta.url))
 assert.equal((await verifyBundledArchive(new Blob([bytes],{type:'image/png'}))).corners,publicEchucaArchive.corners)
 assert.ok(inBundledEchucaCoverage([144.7492431202,-36.1237462458]))
 assert.equal(inBundledEchucaCoverage(point),false)
 assert.equal(inBundledEchucaCoverage([144.28,-36.76]),false)
 bytes[100]^=1
 await assert.rejects(verifyBundledArchive(new Blob([bytes],{type:'image/png'})),/recorded source/)
})
