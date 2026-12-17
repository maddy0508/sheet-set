import {test} from 'node:test'
import assert from 'node:assert/strict'
import {searchVicmap,buildVicmapQuery,parseVicmapResponse} from './vicmap.ts'
test('bounded, encoded, read-only query explicitly requests WGS84',()=>{
 const url=buildVicmapQuery("1 O'Connell Street, Bendigo VIC")
 assert.equal(url.searchParams.get('outSR'),'4326')
 assert.equal(url.searchParams.get('resultRecordCount'),'12')
 assert.match(url.searchParams.get('where')!,/O''CONNELL/)
 assert.throws(()=>buildVicmapQuery("1 %_"))
 assert.throws(()=>buildVicmapQuery("Bendigo"))
 assert.throws(()=>buildVicmapQuery("1 X; SELECT"))
})
const fixture={spatialReference:{wkid:4326},features:[{attributes:{pfi:'p123',property_pfi:'prop123',ezi_address:'1 EXAMPLE STREET BENDIGO 3550',feature_quality_id:'A'},geometry:{x:144.28,y:-36.76}}],exceededTransferLimit:true}
test('response preserves address and property identifiers and coordinate provenance',()=>{
 const result=parseVicmapResponse(fixture)
 assert.equal(result.truncated,true)
 assert.deepEqual(result.candidates,[{addressId:'p123',propertyId:'prop123',address:'1 EXAMPLE STREET BENDIGO 3550',qualityCode:'A',longitude:144.28,latitude:-36.76,source:'vicmap-address',crs:'EPSG:4326'}])
})
test('invalid CRS, provider errors and malformed results fail explicitly',()=>{
 assert.throws(()=>parseVicmapResponse({...fixture,spatialReference:{wkid:3857}}))
 assert.throws(()=>parseVicmapResponse({error:{message:'unavailable'}}))
 assert.throws(()=>parseVicmapResponse({...fixture,features:[{...fixture.features[0],geometry:{x:99,y:99}}]}))
 assert.deepEqual(parseVicmapResponse({spatialReference:{wkid:4326},features:[]}),{candidates:[],truncated:false})
})
test('search performs only the expected provider request and reports HTTP failure',async()=>{
 const request:typeof fetch=async(input,init)=>{
   assert.equal(new URL(String(input)).hostname,'services-ap1.arcgis.com')
   assert.equal(init?.credentials,'omit')
   assert.equal(init?.cache,'no-store')
   return Response.json(fixture)
 }
 assert.equal((await searchVicmap('1 Example Street Bendigo',request)).candidates.length,1)
 await assert.rejects(searchVicmap('1 Example Street Bendigo',async()=>new Response('',{status:503})))
})
