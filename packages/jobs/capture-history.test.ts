import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseCaptureHistory,planCaptureSync} from './capture-history.ts'
import {measureRoof} from './roof-model.ts'
const jobId='40000000-0000-4000-8000-000000000001'
const plane={vertices:[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}],pitchCentidegrees:3000}
const totals=measureRoof([plane])
const roof={id:'50000000-0000-4000-8000-000000000001',jobId,revision:1,createdAt:'2026-12-18T00:00:00Z',source:'manual-field',frame:'local-mm',status:'draft',vertices:plane.vertices,pitchCentidegrees:plane.pitchCentidegrees,measurement:totals.measurements[0],planes:[plane],roofTotals:totals}
const a={kind:'roof',jobId,rows:[roof]}
const b={...a,rows:[roof,{...roof,id:'50000000-0000-4000-8000-000000000002',revision:2}]}
test('manual measurement history synchronises only by extending exact immutable prefix',()=>{
 const first=parseCaptureHistory(a),second=parseCaptureHistory(b)
 assert.equal(planCaptureSync(first,null),'push')
 assert.equal(planCaptureSync(null,first),'pull')
 assert.equal(planCaptureSync(first,second),'pull')
 assert.equal(planCaptureSync(second,first),'push')
 assert.equal(planCaptureSync(second,second),'match')
 assert.equal(planCaptureSync(first,parseCaptureHistory({...a,rows:[{...roof,id:'50000000-0000-4000-8000-000000000009'}]})),'hold')
})
test('reject altered geometry, missing predecessor, image evidence and wrong job',()=>{
 for(const raw of [{...a,rows:[{...roof,source:'calibrated-image',imageEvidenceId:'image'}]},{...a,rows:[{...roof,revision:2}]},{...a,rows:[{...roof,jobId:'other'}]},{...a,rows:[{...roof,measurement:{...roof.measurement,planAreaMm2:1}}]}])assert.throws(()=>parseCaptureHistory(raw))
})
test('property location history validates coordinates and source',()=>{
 const r={id:roof.id,jobId,revision:1,confirmedAt:roof.createdAt,jobAddress:'5 Road',address:'5 Road',source:'manual-locator',crs:'EPSG:4326',longitude:144.28,latitude:-36.76,addressId:null,propertyId:null,qualityCode:null}
 assert.equal(parseCaptureHistory({kind:'location',jobId,rows:[r]}).rows.length,1)
 assert.throws(()=>parseCaptureHistory({kind:'location',jobId,rows:[{...r,latitude:100}]}))
})

test('national address records sync without rewriting historical source provenance',()=>{
 const legacy={id:roof.id,jobId,revision:1,confirmedAt:roof.createdAt,jobAddress:'5 Road',address:'5 Road',source:'vicmap-address',crs:'EPSG:4326',longitude:144.28,latitude:-36.76,addressId:'old-id',propertyId:null,qualityCode:'A'}
 const next={...legacy,id:'50000000-0000-4000-8000-000000000002',revision:2,source:'gnaf-address',addressId:'olf:5 ROAD:144.28,-36.76',qualityCode:'exact'}
 const a=parseCaptureHistory({kind:'location',jobId,rows:[legacy]})
 const b=parseCaptureHistory({kind:'location',jobId,rows:[legacy,next]})
 assert.equal(planCaptureSync(a,b),'pull')
 assert.throws(()=>parseCaptureHistory({kind:'location',jobId,rows:[legacy,{...next,qualityCode:'invalid'}]}))
})
