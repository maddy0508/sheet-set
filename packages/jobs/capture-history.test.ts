import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseCaptureHistory,planCaptureSync,validateCaptureSources} from './capture-history.ts'
import {splitPlane} from './roof-topology.ts'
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

test('calibrated-image history carries the original source and cannot sync without verified evidence',()=>{
 const imageId='a0000000-0000-4000-8000-000000000001'
 const h=parseCaptureHistory({...a,rows:[{...roof,source:'calibrated-image',imageEvidenceId:imageId}]})
 const meta={id:imageId,jobId,sha256:'a'.repeat(64),widthPx:100,heightPx:50,micrometresPerPixel:100000,sourceName:'Owned photo',licence:'Own',displayAndMeasureAllowed:true,aiAllowed:false}
 assert.throws(()=>validateCaptureSources(h,new Map()))
 assert.throws(()=>validateCaptureSources(h,new Map([[imageId,{...meta,jobId:'other'}]])))
 assert.doesNotThrow(()=>validateCaptureSources(h,new Map([[imageId,meta]])))
 const invalid=parseCaptureHistory({...a,rows:[{...roof,source:'calibrated-image',imageEvidenceId:imageId,aiOutline:{runJson:'{}',candidateIndex:0}}]})
 assert.throws(()=>validateCaptureSources(invalid,new Map([[imageId,meta]])))
})
test('imported model keeps the source proposal and rejects stripped provenance',()=>{
 const proposal={schemaVersion:1,sourceKind:'building-model',sourceName:'Operator source',sourceId:'fixture',capturedAt:null,licence:'Own',commercialMeasurementAllowed:true,frame:'local-mm',planes:[{vertices:[{x:0,y:0,z:0},{x:10000,y:0,z:0},{x:10000,y:5000,z:0},{x:0,y:5000,z:0}]}]}
 const row={...roof,source:'imported-model',proposalJson:JSON.stringify(proposal),proposalSource:proposal.sourceName}
 assert.doesNotThrow(()=>parseCaptureHistory({...a,rows:[row]}))
 assert.throws(()=>parseCaptureHistory({...a,rows:[{...row,proposalSource:'Different source'}]}))
 assert.throws(()=>parseCaptureHistory({...a,rows:[{...row,proposalJson:undefined}]}))
})

test('topology operations survive immutable capture history and reject unrelated source revisions',()=>{
 const originalPlane={...plane,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
 const original={...roof,planes:[originalPlane],roofTotals:measureRoof([originalPlane])}
 const planes=splitPlane([originalPlane],0,0,2),roofTotals=measureRoof(planes)
 const next={...roof,id:b.rows[1]!.id,revision:2,planes,vertices:planes[0]!.vertices,measurement:roofTotals.measurements[0],roofTotals,topologyEdit:{sourceRevisionId:original.id,sourceRevision:1,operations:[{kind:'split',plane:1,vertices:[1,3]}]}}
 const first=parseCaptureHistory({...a,rows:[original]})
 const second=parseCaptureHistory({...a,rows:[original,next]})
 assert.equal(planCaptureSync(first,second),'pull')
 assert.deepEqual(second.rows[1],next)
 assert.throws(()=>parseCaptureHistory({...a,rows:[original,{...next,topologyEdit:{...next.topologyEdit,sourceRevisionId:next.id}}]}),/Invalid topology source revision/)
})
