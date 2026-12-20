import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildRoof3d,missingRoofInputs} from './roof-3d.ts'
import type {RoofPlane} from './roof-model.ts'
const first:RoofPlane={vertices:[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
const second:RoofPlane={vertices:[{x:0,y:5000},{x:10000,y:5000},{x:10000,y:10000},{x:0,y:10000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:0,anchorHeightMm:5000}
test('explicit gable elevations meet along shared ridge; slope lengths are geometric',()=>{
 const roof=buildRoof3d([first,second])!
 assert.deepEqual(roof.planes[0]!.map(p=>p.z),[0,0,5000,5000])
 assert.deepEqual(roof.planes[1]!.map(p=>p.z),[5000,5000,0,0])
 assert.equal(roof.edges.find(e=>e.planes.length===2)?.lengthMm,10000)
 assert.ok(roof.edges.some(e=>e.lengthMm===7071))
})
test('missing pitch or elevation data yields no complete 3D model',()=>{
 assert.equal(buildRoof3d([{...first,anchorHeightMm:undefined}]),null)
 assert.equal(buildRoof3d([{...first,pitchCentidegrees:null}]),null)
})
test('inconsistent shared heights and out-of-range fall direction rejected',()=>{
 assert.throws(()=>buildRoof3d([first,{...second,anchorHeightMm:6000}]),/height|elevation/i)
 assert.throws(()=>buildRoof3d([{...first,fallAzimuthCentidegrees:36000}]))
})

test('missing roof inputs report the exact plane and preserve valid zero values',()=>{
 assert.deepEqual(missingRoofInputs([{...first,pitchCentidegrees:0,fallAzimuthCentidegrees:0},second]),[])
 assert.deepEqual(missingRoofInputs([
  first,{...second,pitchCentidegrees:null,fallAzimuthCentidegrees:undefined,anchorHeightMm:undefined},
 ]),[{plane:1,missing:['pitch','fall','anchor']}])
})
