import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deriveRoofTakeoff} from './roof-takeoff.ts'
import type {RoofPlane} from './roof-model.ts'
const a:RoofPlane={vertices:[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
const b:RoofPlane={vertices:[{x:0,y:5000},{x:10000,y:5000},{x:10000,y:10000},{x:0,y:10000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:0,anchorHeightMm:5000}
const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
test('gable automatically calculates ridge, eaves and sheet blanks from the same 3D geometry',()=>{
 const r=deriveRoofTakeoff([a,b],settings)!
 assert.equal(r.sheetCount,28)
 assert.equal(r.totalSheetLengthMm,28*7122)
 assert.equal(r.edges.filter(e=>e.kind==='ridge').length,1)
 assert.equal(r.edgeTotalsMm.ridge,10000)
 assert.equal(r.edgeTotalsMm.eave,20000)
 assert.equal(r.cappingEstimateMm,10500)
 assert.equal(r.planes[0]!.sheets.length,14)
})
test('inverted gable classifies a valley instead of a ridge',()=>{
 const r=deriveRoofTakeoff([{...a,fallAzimuthCentidegrees:0,anchorHeightMm:5000},{...b,fallAzimuthCentidegrees:18000,anchorHeightMm:0}],settings)!
 assert.equal(r.edgeTotalsMm.valley,10000)
 assert.equal(r.edgeTotalsMm.ridge,0)
 assert.equal(r.cappingEstimateMm,0)
})
test('hip roof derives sloping hips and shorter stock blanks on triangular planes',()=>{
 const p=(xy:number[][],fall:number,anchor:number):RoofPlane=>({vertices:xy.map(([x,y])=>({x:x!,y:y!})),pitchCentidegrees:4500,fallAzimuthCentidegrees:fall,anchorHeightMm:anchor})
 const planes=[p([[0,0],[12000,0],[9000,3000],[3000,3000]],18000,0),p([[12000,0],[12000,6000],[9000,3000]],9000,0),p([[12000,6000],[0,6000],[3000,3000],[9000,3000]],0,0),p([[0,6000],[0,0],[3000,3000]],27000,0)]
 const r=deriveRoofTakeoff(planes,settings)!
 assert.equal(r.edgeTotalsMm.ridge,6000)
 assert.equal(r.edgeTotalsMm.hip,4*5196)
 const sheets=r.planes[1]!.sheets.map(s=>s.lengthMm)
 assert.ok(Math.min(...sheets)<Math.max(...sheets))
 assert.ok(r.cappingEstimateMm>26000)
})
test('unknown 3D evidence and unsupported concave sheet layout do not fabricate takeoff',()=>{
 assert.equal(deriveRoofTakeoff([{...a,anchorHeightMm:undefined}],settings),null)
 const concave={...a,vertices:[{x:0,y:0},{x:4000,y:0},{x:4000,y:2000},{x:2000,y:2000},{x:2000,y:4000},{x:0,y:4000}]}
 assert.throws(()=>deriveRoofTakeoff([concave],settings),/convex/i)
 assert.throws(()=>deriveRoofTakeoff([a],{...settings,coverWidthMm:0}))
})

import {materialSummary} from './material-summary.ts'
import {measureRoof} from './roof-model.ts'
test('gable summary refuses altered stock or source pitch even with matching revision IDs',()=>{
 const roof={...a,planes:[a,b],id:'m',jobId:'j',revision:1,source:'manual-field',frame:'local-mm',status:'draft',createdAt:'fixture',measurement:measureRoof([a,b]).measurements[0]!} as const
 const input={...roof,planes:[a,b]}
 const takeoff={id:'t',jobId:'j',measurementId:'m',measurementRevision:1,revision:1,createdAt:'fixture',settings,status:'draft',algorithm:'convex-strip-v1',result:deriveRoofTakeoff(input.planes,settings)!} as const
 assert.match(materialSummary(input,takeoff),/199416 mm stock/)
 assert.throws(()=>materialSummary({...input,planes:[{...a,pitchCentidegrees:3000},b]},takeoff))
 takeoff.result.planes[0]!.sheets[0]!.lengthMm++
 assert.throws(()=>materialSummary(input,takeoff),/does not reproduce/)
})
