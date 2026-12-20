import {test} from 'node:test'
import assert from 'node:assert/strict'
import {splitPlane,mergePlanes,validateTopologyEdit} from './roof-topology.ts'
import {measureRoof} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {RoofPlane} from './roof-model.ts'
const plane:RoofPlane={vertices:[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
test('diagonal split and coplanar merge preserve the exact rectangle area, pitch and datum',()=>{
 const source=structuredClone(plane)
 const split=splitPlane([plane],0,0,2)
 assert.equal(split.length,2)
 const totals=measureRoof(split)
 assert.equal(totals.planAreaMm2,50000000)
 assert.equal(totals.measurements[0]!.planAreaMm2,25000000)
 assert.equal(totals.measurements[1]!.planAreaMm2,25000000)
 assert.ok(Math.abs(totals.surfaceAreaMm2!-measureRoof([plane]).surfaceAreaMm2!)<=1)
 assert.deepEqual(mergePlanes(split,0,1),[plane])
 assert.deepEqual(plane,source)
})
test('reject adjacent endpoints, non-convex split, mismatched plane gradients, datum and disconnected planes',()=>{
 assert.throws(()=>splitPlane([plane],0,0,1),/non-adjacent/)
 assert.throws(()=>splitPlane([{...plane,vertices:[{x:0,y:0},{x:10000,y:0},{x:3000,y:1000},{x:0,y:5000}]}],0,0,2),/convex/)
 const split=splitPlane([plane],0,0,2)
 assert.throws(()=>mergePlanes([split[0]!,{...split[1]!,pitchCentidegrees:3000}],0,1),/elevations|pitch/)
 assert.throws(()=>mergePlanes([split[0]!,{...split[1]!,anchorHeightMm:split[1]!.anchorHeightMm!+1}],0,1),/datum/)
 assert.throws(()=>mergePlanes([plane,{...plane,vertices:plane.vertices.map(p=>({...p,x:p.x+20000}))}],0,1),/shared edge/)
 assert.throws(()=>mergePlanes(split,0,0),/different/)
})
test('provenance requires a previous saved revision and bounded operation metadata',()=>{
 const totals=measureRoof([plane])
 const row:RoofMeasurementRevision={id:'r1',jobId:'job',revision:1,createdAt:'2026-12-20T00:00:00Z',source:'manual-field',frame:'local-mm',status:'draft',planes:[plane],vertices:plane.vertices,pitchCentidegrees:plane.pitchCentidegrees,measurement:totals.measurements[0]!}
 const children=splitPlane([plane],0,0,2)
 const next={...row,id:'r2',revision:2,planes:children}
 const edit={sourceRevisionId:'r1',sourceRevision:1,operations:[{kind:'split',plane:1,vertices:[1,3]}]}
 assert.doesNotThrow(()=>validateTopologyEdit(edit,[row],next))
 assert.throws(()=>validateTopologyEdit({...edit,sourceRevisionId:'r2'},[row],next),/source revision/)
 assert.throws(()=>validateTopologyEdit({...edit,operations:[{kind:'merge',planes:[1,1]}]},[row],next),/operation/)
 assert.throws(()=>validateTopologyEdit({...edit,operations:[]},[row],next),/operation/)
 assert.throws(()=>validateTopologyEdit({...edit,operations:[{kind:'split',plane:2,vertices:[1,3]}]},[row],next),/Select a plane/)
 assert.throws(()=>validateTopologyEdit(edit,[row],{...next,planes:[plane]}),/do not reproduce/)
 assert.throws(()=>validateTopologyEdit(edit,[row],{...next,source:'calibrated-image'}),/source frame/)
})

test('split children share one rounding datum even for oblique gradients',()=>{
 const oblique={...plane,vertices:[{x:0,y:0},{x:10001,y:0},{x:10001,y:5003},{x:0,y:5003}],pitchCentidegrees:233,fallAzimuthCentidegrees:1}
 const children=splitPlane([oblique],0,1,3)
 assert.equal(children[0]!.anchorHeightMm,children[1]!.anchorHeightMm)
 assert.equal(measureRoof(mergePlanes(children,0,1)).planAreaMm2,measureRoof([oblique]).planAreaMm2)
})
