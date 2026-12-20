import {test} from 'node:test'
import assert from 'node:assert/strict'
import {takeoffDiagnostics} from './takeoff-diagnostics.ts'
import {measureRoof,type RoofPlane} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {deriveRoofTakeoff} from './roof-takeoff.ts'
const a:RoofPlane={vertices:[{x:0,y:0},{x:4000,y:0},{x:4000,y:5000},{x:0,y:5000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
const b:RoofPlane={vertices:[{x:0,y:5000},{x:4000,y:5000},{x:4000,y:9000},{x:0,y:9000}],pitchCentidegrees:3000,fallAzimuthCentidegrees:0,anchorHeightMm:5000}
function roof(planes:RoofPlane[],revision=1):RoofMeasurementRevision{
 const roofTotals=measureRoof(planes)
 return {id:'r'+revision,jobId:'fictional',revision,createdAt:'2026-12-20T00:00:00Z',source:'manual-field',frame:'local-mm',status:'draft',vertices:planes[0]!.vertices,pitchCentidegrees:planes[0]!.pitchCentidegrees,measurement:roofTotals.measurements[0]!,planes,roofTotals}
}
const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
test('unsupported takeoff preserves valid stock as partial, with exact plane and join blockers; no saved result fabricated',()=>{
 const r=roof([a,{...b,pitchCentidegrees:null}]),before=JSON.stringify(r)
 const p=takeoffDiagnostics(r,settings)
 assert.equal(p.partial,true);assert.deepEqual(p.rows,[{plane:1,sheets:6,stockMm:42732}])
 assert.equal(p.stockSubtotalMm,42732);assert.equal(p.manufacturingAllowed,false)
 assert.ok(p.blockers.includes('Plane 2: missing pitch.'))
 assert.ok(p.blockers.some(v=>v.includes('plane 1/2')&&v.includes('unavailable')))
 assert.equal(deriveRoofTakeoff(r.planes!,settings),null)
 assert.equal(JSON.stringify(r),before)
 const full=takeoffDiagnostics(roof([a,b]),settings)
 assert.equal(full.partial,false);assert.equal(full.stockSubtotalMm,42732+6*4669);assert.equal(full.manufacturingAllowed,false)
 const conflict=takeoffDiagnostics(roof([a,{...b,anchorHeightMm:5100}]),settings)
 assert.equal(conflict.partial,true);assert.ok(conflict.blockers.some(v=>v.includes('shared elevations conflict')))
})
