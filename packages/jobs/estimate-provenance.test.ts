import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measureRoof,type RoofPlane} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {deriveRoofTakeoff,type TakeoffRevision} from './roof-takeoff.ts'
import {buildEstimate,type EstimateRevision,type ManualCharge} from './estimate.ts'
import {estimateLineProvenance} from './estimate-provenance.ts'
const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
const profile={id:'fixture-profile',revision:1,name:'Fictional stock',coverWidthMm:762,sheetRateCents:1250,cappingRateCents:null}
const at='2026-12-20T00:00:00Z'
function fixture(revision:number,manualCharges:ManualCharge[]=[],rate=profile){
 const p:RoofPlane={vertices:[{x:0,y:0},{x:10000,y:0},{x:revision===1?10000:5000,y:5000},{x:0,y:5000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
 const total=measureRoof([p])
 const roof:RoofMeasurementRevision={id:'roof'+revision,jobId:'fixture',revision,createdAt:at,source:'manual-field',frame:'local-mm',status:'draft',vertices:p.vertices,pitchCentidegrees:p.pitchCentidegrees,measurement:total.measurements[0]!,planes:[p],roofTotals:total}
 const takeoff:TakeoffRevision={id:'takeoff'+revision,jobId:roof.jobId,measurementId:roof.id,measurementRevision:revision,revision,createdAt:at,status:'draft',algorithm:'convex-strip-v1',settings:{...settings},result:deriveRoofTakeoff([p],settings)!}
 const estimate:EstimateRevision={id:'estimate'+revision,jobId:roof.jobId,revision,createdAt:at,status:'draft',manualCharges,...buildEstimate(takeoff,rate,manualCharges,'none')}
 return {roof,takeoff,estimate}
}
test('inspect exact saved estimate line, including historical rule inputs and rate, fails closed on mismatches',()=>{
 const input=fixture(1),next=fixture(2,[],{...profile,revision:2,sheetRateCents:1800})
 const historic=estimateLineProvenance(input.estimate,[next.roof,input.roof],[next.takeoff,input.takeoff],0)
 assert.equal(historic.roof.revision,1);assert.equal(historic.takeoff.revision,1)
 assert.deepEqual(historic.stock,[{plane:1,stockMm:99708}])
 assert.equal(historic.takeoff.settings.blankAllowanceMm,50)
 assert.equal(historic.line.unitRateCents,1250);assert.equal(historic.line.amountCents,124635)
 const edited=structuredClone(next.takeoff);edited.settings.blankAllowanceMm=100;edited.result=deriveRoofTakeoff(next.roof.planes!,edited.settings)!
 assert.deepEqual(estimateLineProvenance(input.estimate,[input.roof,next.roof],[input.takeoff,edited],0),historic)
 assert.throws(()=>estimateLineProvenance(input.estimate,[next.roof],[input.takeoff],0),/source measurement/)
 assert.throws(()=>estimateLineProvenance(input.estimate,[input.roof],[{...input.takeoff,settings:{...settings,blankAllowanceMm:100}}],0),/reproduce/)
 assert.throws(()=>estimateLineProvenance({...input.estimate,profile:{...profile,sheetRateCents:1800}},[input.roof],[input.takeoff],0),/does not reproduce/)
})
