import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseModelProposal} from './roof-proposal.ts'
import {deriveRoofTakeoff} from './roof-takeoff.ts'
const evidence={schemaVersion:1,sourceKind:'building-model',sourceName:'Synthetic model fixture',sourceId:'test-roof',capturedAt:'2026-01-01',licence:'Test fixture',commercialMeasurementAllowed:true,frame:'local-mm',planes:[
 {vertices:[{x:0,y:0,z:0},{x:10000,y:0,z:0},{x:10000,y:5000,z:5000},{x:0,y:5000,z:5000}]},
 {vertices:[{x:0,y:5000,z:5000},{x:10000,y:5000,z:5000},{x:10000,y:10000,z:0},{x:0,y:10000,z:0}]}
]}
test('XYZ model derives pitch and fall, feeding takeoff without re-entry',()=>{
 const proposal=parseModelProposal(JSON.stringify(evidence))
 assert.equal(proposal.planes[0]!.pitchCentidegrees,4500)
 assert.equal(proposal.planes[0]!.fallAzimuthCentidegrees,18000)
 assert.equal(proposal.planes[1]!.fallAzimuthCentidegrees,0)
 assert.equal(proposal.planes[1]!.anchorHeightMm,5000)
 assert.equal(deriveRoofTakeoff(proposal.planes,{coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500})!.sheetCount,28)
})
test('invalid rights, nonlocal frame, malformed geometry and missing AI provenance are rejected',()=>{
 for(const input of [{...evidence,commercialMeasurementAllowed:false},{...evidence,frame:'EPSG:4326'},{...evidence,sourceKind:'ai-derived'}, {...evidence,planes:[{vertices:[{x:0,y:0,z:0},{x:10000,y:0,z:0},{x:10000,y:5000,z:5000},{x:0,y:5000,z:6000}]}]}, {...evidence,planes:[evidence.planes[0],{vertices:evidence.planes[1]!.vertices.map(p=>({...p,z:p.z+100}))}]}])assert.throws(()=>parseModelProposal(JSON.stringify(input)))
})
test('original source and raw XYZ vertices are preserved',()=>{
 const result=parseModelProposal(JSON.stringify(evidence))
 assert.deepEqual(result.evidence.planes,evidence.planes)
 assert.equal(result.evidence.sourceId,'test-roof')
 assert.equal(result.evidence.capturedAt,'2026-01-01')
})
