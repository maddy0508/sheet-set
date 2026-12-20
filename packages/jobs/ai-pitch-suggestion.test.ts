import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aiPitchForPlane,proposalDraftPlanes} from './ai-pitch-suggestion.ts'
import {parseModelProposal} from './roof-proposal.ts'
import {reviewPitch} from './pitch-evidence.ts'

const vertices=[{x:0,y:0,z:100},{x:10000,y:0,z:100},{x:10000,y:5000,z:2600},{x:0,y:5000,z:2600}]
const source={schemaVersion:1,sourceKind:'ai-derived',sourceName:'Synthetic 3D estimate',sourceId:'test-001',capturedAt:null,licence:'Synthetic test',commercialMeasurementAllowed:true,frame:'local-mm',modelVersion:'fixture-1',aiProcessingAllowed:true,planes:[{vertices}]}
test('AI face suggestion gives the slope for the exact plane but leaves draft pitch and 3D measurements blank',()=>{
 const proposal=parseModelProposal(JSON.stringify(source))
 const plane=proposal.planes[0]!
 assert.deepEqual(aiPitchForPlane(proposal,plane.vertices),{pitchCentidegrees:2657,version:'fixture-1',source:'Synthetic 3D estimate · test-001'})
 assert.equal(aiPitchForPlane(proposal,[...plane.vertices].reverse())?.pitchCentidegrees,2657)
 assert.equal(aiPitchForPlane(proposal,plane.vertices.map((p,i)=>i===0?{...p,x:5}:p)),undefined)
 assert.deepEqual(proposalDraftPlanes(proposal),[{vertices:plane.vertices,pitchCentidegrees:null}])
 assert.equal(reviewPitch('P1',plane,[{kind:'roof-surface',units:['mm','mm','mm'],planeRef:'P1',source:'Fixture',model:proposal.evidence}]).pitchCentidegrees,null)
 assert.equal(aiPitchForPlane(parseModelProposal(JSON.stringify({...source,sourceKind:'lidar-derived'})),plane.vertices),undefined)
})
