import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildAddressQuery,parseAddressResponse,searchAddress,manualLocator} from './address-search.ts'
const candidate={address:'145 ANN STREET BRISBANE CITY QLD 4000',attributes:{NumberMatch:'exact',Addr_type:'PointAddress',Status:'M',Country:'AUS',ParcelID:'opf:qld:25614490'},location:{x:153.02465866,y:-27.46780056},score:100}
const fixture={spatialReference:{wkid:4326,latestWkid:4326},candidates:[candidate]}
test('national locator API sends only encoded address and explicitly requests WGS84',()=>{
 const url=buildAddressQuery("1 O'Connell Street, Bendigo VIC")
 assert.equal(url.hostname,'openlandfabric.org')
 assert.equal(url.searchParams.get('SingleLine'),"1 O'Connell Street, Bendigo VIC")
 assert.equal(url.searchParams.get('outSR'),'4326')
 assert.equal(url.searchParams.get('maxLocations'),'12')
 assert.throws(()=>buildAddressQuery('  '))
 assert.throws(()=>buildAddressQuery('1 X; SELECT'))
})
test('exact and uncertain candidates are distinguished; parcel and CRS are preserved',()=>{
 const result=parseAddressResponse({...fixture,candidates:[{...candidate,address:'145 OTHER STREET',score:70},candidate]})
 assert.deepEqual(result.candidates.map(c=>c.qualityCode),['exact','review'])
 assert.equal(result.candidates[0]!.propertyId,candidate.attributes.ParcelID)
 assert.equal(result.candidates[0]!.source,'gnaf-address')
 assert.equal(result.candidates[0]!.crs,'EPSG:4326')
 assert.equal(result.candidates[0]!.latitude,candidate.location.y)
 assert.match(result.candidates[0]!.addressId,/^olf:/)
 assert.deepEqual(parseAddressResponse({...fixture,candidates:[]}),{candidates:[],truncated:false})
})
test('wrong CRS, non-Australian coordinates and invalid payloads fail closed',()=>{
 assert.throws(()=>parseAddressResponse({...fixture,spatialReference:{wkid:7844}}))
 assert.throws(()=>parseAddressResponse({error:{message:'Unavailable'}}))
 assert.throws(()=>parseAddressResponse({...fixture,candidates:[{...candidate,location:{x:99,y:99}}]}))
 assert.throws(()=>parseAddressResponse({...fixture,candidates:[{...candidate,attributes:{...candidate.attributes,Country:'USA'}}]}))
 assert.throws(()=>manualLocator('address',0,0))
})
test('bounded retries for transient failures, no retry for throttling',async()=>{
 let calls=0;const waits:number[]=[]
 const request:typeof fetch=async(input,init)=>{assert.equal(new URL(String(input)).hostname,'openlandfabric.org');assert.equal(init?.credentials,'omit');assert.equal(init?.redirect,'error');return ++calls<3?new Response('',{status:503}):Response.json(fixture)}
 assert.equal((await searchAddress('145 Ann Street Brisbane',request,async ms=>{waits.push(ms)})).candidates.length,1)
 assert.equal(calls,3);assert.deepEqual(waits,[500,1000])
 calls=0;await assert.rejects(searchAddress('145 Ann Street Brisbane',async()=>{calls++;return new Response('',{status:429})}));assert.equal(calls,1)
})
