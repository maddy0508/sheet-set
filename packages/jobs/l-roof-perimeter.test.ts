import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {measureRoof} from './roof-model.ts'
import {validateRoofPerimeter} from './roof-topology.ts'
import {buildRoof3d} from './roof-3d.ts'
import {deriveRoofTakeoff} from './roof-takeoff.ts'
const fixture=JSON.parse(readFileSync(new URL('../../fixtures/roof-ai/review-topology.json',import.meta.url),'utf8'))
const xy=(pairs:number[][])=>pairs.map(([x,y])=>({x:x!,y:y!}))
const perimeter=xy(fixture.outline)
const planes=fixture.planes.map((p:{polygon:number[][]})=>({vertices:xy(p.polygon),pitchCentidegrees:null}))
const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
test('L-shaped roof covers exact perimeter and has only projected shared length with unknown pitch',()=>{
 validateRoofPerimeter(planes,perimeter)
 const total=measureRoof(planes)
 assert.equal(total.planAreaMm2,27000000)
 assert.equal(total.exteriorPerimeterMm,24000)
 assert.equal(total.sharedEdgeLengthMm,4243)
 assert.equal(total.surfaceAreaMm2,null)
 assert.equal(buildRoof3d(planes),null)
 assert.equal(deriveRoofTakeoff(planes,settings),null)
 // Split a perimeter segment without changing its coverage.
 validateRoofPerimeter(planes,[perimeter[0]!,{x:3000,y:0},...perimeter.slice(1)])
})
test('supplied inward mutation removes 0.3 m2; the engine needs the expected perimeter',()=>{
 const gap=structuredClone(planes)
 gap[1]!.vertices[1]={x:2900,y:3000}
 assert.equal(measureRoof(gap).planAreaMm2,26700000)
 assert.throws(()=>validateRoofPerimeter(gap,perimeter),error=>{
  assert.ok(error instanceof Error)
  assert.match(error.message,/supplied perimeter/)
  assert.match(error.message,/300000 mm² short/)
  assert.match(error.message,/unmatched reference boundary:/)
  assert.match(error.message,/Review drawn planes: 1, 2/)
  return true
 })
})
test('supplied outward mutation overlaps the other plane; reject in existing engine',()=>{
 const overlap=structuredClone(planes)
 overlap[1]!.vertices[1]={x:3100,y:3000}
 assert.throws(()=>measureRoof(overlap),/matching vertices|overlap|cross/i)
 assert.throws(()=>validateRoofPerimeter(overlap,perimeter))
})
test('coincident total area cannot hide an exterior mismatch, and separate roofs remain legal',()=>{
 const shifted=planes.map(p=>({...p,vertices:p.vertices.map(v=>({...v,x:v.x+100}))}))
 assert.equal(measureRoof(shifted).planAreaMm2,27000000)
 assert.throws(()=>validateRoofPerimeter(shifted,perimeter),/supplied perimeter/)
 const separated=planes.map((p,i)=>({...p,vertices:p.vertices.map(v=>({...v,x:v.x+i*10000}))}))
 assert.equal(measureRoof(separated).planAreaMm2,27000000)
})
test('documented synthetic 45 degree faces classify the shared edge as a valley',()=>{
 const pitched=planes.map((p,i)=>({...p,pitchCentidegrees:4500,fallAzimuthCentidegrees:i===0?27000:18000,anchorHeightMm:0}))
 const result=deriveRoofTakeoff(pitched,settings)!
 const shared=result.edges.filter(e=>e.planes.length===2)
 assert.equal(shared.length,1)
 assert.equal(shared[0]!.kind,'valley')
 assert.equal(shared[0]!.lengthMm,5196)
})

test('exact coverage is not rejected due to per-plane half-mm area rounding',()=>{
 const tiny=[{vertices:xy([[0,0],[1,0],[1,1]]),pitchCentidegrees:null},{vertices:xy([[0,0],[1,1],[0,1]]),pitchCentidegrees:null}]
 validateRoofPerimeter(tiny,xy([[0,0],[1,0],[1,1],[0,1]]))
})
