import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planeDecision,planeReviewStatus,verifyPlaneDecision} from './plane-review-history.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {measureRoof,type RoofPlane} from './roof-model.ts'

const box=(x:number,y:number,pitch=3000):RoofPlane=>({vertices:[{x,y},{x:x+4000,y},{x:x+4000,y:y+4000},{x,y:y+4000}],pitchCentidegrees:pitch})
const a=box(0,0),b=box(0,4000),c=box(8000,0),at='2026-12-20T00:00:00Z'
function roof(revision:number,planes:RoofPlane[]):RoofMeasurementRevision{
 const totals=measureRoof(planes)
 return {id:'r'+revision,jobId:'j',revision,createdAt:at,source:'manual-field',frame:'local-mm',
  status:'draft',vertices:planes[0]!.vertices,pitchCentidegrees:planes[0]!.pitchCentidegrees,measurement:totals.measurements[0]!,planes,roofTotals:totals}
}
test('a changed plane invalidates a shared-edge review but not an independent structure',()=>{
 const r1=roof(1,[a,b,c]),r2=roof(2,[a,box(0,4000,3500),c]),r3=roof(3,[a,b,c])
 const records=[planeDecision(r1,0,1,'reviewed','Field sketch',at),planeDecision(r1,2,1,'reviewed','Second structure',at)]
 const history=[r3,r2,r1]
 assert.equal(planeReviewStatus(r2,0,history,records).status,'needs review')
 assert.equal(planeReviewStatus(r3,0,history,records).status,'needs review')
 assert.deepEqual(planeReviewStatus(r3,2,history,records),{status:'reviewed',record:records[1],sequence:0,revision:1})
})
test('history is replay-verified and retains both conflicting decisions for the exact roof revision',()=>{
 const r=roof(1,[a,b,c])
 const r1=planeDecision(r,0,1,'reviewed','Field sketch',at),r2=planeDecision(r,0,2,'rejected','Wrong edge',at)
 verifyPlaneDecision(r,r1);verifyPlaneDecision(r,r2,r1)
 assert.throws(()=>verifyPlaneDecision(r,r2))
 assert.throws(()=>verifyPlaneDecision(r,{...r2,jobId:'other'},r1))
 assert.throws(()=>planeDecision(r,0,3,'reviewed','  ',at))
 const view=planeReviewStatus(r,0,[r],[r1,r2])
 assert.equal(view.record?.evidence,'Wrong edge')
 assert.equal(view.sequence,2)
})
