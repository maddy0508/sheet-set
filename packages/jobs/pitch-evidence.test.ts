import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {reviewPitch} from './pitch-evidence.ts'
import type {PitchEvidence} from './pitch-evidence.ts'
import {measureRoof} from './roof-model.ts'
import {parseModelProposal} from './roof-proposal.ts'
import type {ModelEvidence} from './roof-proposal.ts'
const fixture=JSON.parse(readFileSync(new URL('../../fixtures/roof-ai/review-pitch.json',import.meta.url),'utf8'))
const points=fixture.cases[0].points
// Boundary order; same four supplied points, no bow-tie.
const vertices=[points[0],points[1],points[3],points[2]].map(([x,y,z]:number[])=>({x,y,z}))
const model:ModelEvidence={schemaVersion:1,sourceKind:'lidar-derived',sourceName:'Synthetic documented roof surface',sourceId:'surface-A',capturedAt:null,licence:'Fictional fixture',commercialMeasurementAllowed:true,frame:'local-mm',planes:[{vertices}]}
const plane={vertices:vertices.map(({x,y})=>({x,y})),pitchCentidegrees:null}
const ref='synthetic-r1:P1'
const surface:PitchEvidence={planeRef:ref,kind:'roof-surface',source:'surface-A',units:['mm','mm','mm'],model}
const field=(degrees:string):PitchEvidence=>({planeRef:ref,kind:'field',source:'synthetic field reading',degrees})
function check(evidence:PitchEvidence[],pitch:number|null,reason:string,area:number|null){
 const reviewed=reviewPitch(ref,plane,evidence)
 assert.deepEqual(reviewed,{pitchCentidegrees:pitch,reason})
 assert.equal(measureRoof([{...plane,pitchCentidegrees:reviewed.pitchCentidegrees}]).surfaceAreaMm2,area)
}
test('roof surface uses existing XYZ fit and centidegree slope area, not exact angle display',()=>{
 assert.equal(parseModelProposal(JSON.stringify(model)).planes[0]!.pitchCentidegrees,2657)
 assert.ok(Math.abs(Math.atan2(1500,3000)*180/Math.PI-fixture.cases[0].expectedPitchDeg)<1e-8)
 check([surface],2657,'supported',33542468)
 check([surface,field('26.57')],2657,'supported',33542468)
})
test('bare earth, RGB and incompatible axes cannot establish a roof pitch',()=>{
 const ground={...model,sourceId:'bare-earth-B',sourceName:'Synthetic sloped terrain',planes:[{vertices:vertices.map(p=>({...p,z:2000+p.y/2}))}]}
 check([{...surface,kind:'terrain',source:'bare-earth-B',model:ground}],null,'unsupported',null)
 check([{...surface,kind:'rgb'}],null,'unsupported',null)
 check([{...surface,units:fixture.cases[2].units}],null,'unsupported',null)
 check([],null,'missing',null)
})
test('conflicting field or surface readings remain unknown; no averaging or priority',()=>{
 check([surface,field(String(fixture.cases[3].measuredPitchDeg))],null,'conflict',null)
 check([field('30'),field('45')],null,'conflict',null)
 check([{...surface,planeRef:'synthetic-r2:P2'}],null,'invalid',null)
 check([field('30')],3000,'supported',34641016)
})
