import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measureRoof} from './roof-model.ts'
import {slopeFactor,sheetLength,rectangularTakeoff,cappingLength} from './roof-rules.ts'
const rect=(x:number,y:number,w:number,h:number)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
const plane=(vertices:ReturnType<typeof rect>,pitchCentidegrees:number|null=3000)=>({vertices,pitchCentidegrees})
test('gable planes sum area and count the common boundary once',()=>{
 const result=measureRoof([plane(rect(0,0,10000,5000)),plane(rect(0,5000,10000,5000))])
 assert.equal(result.planAreaMm2,100000000)
 assert.equal(result.surfaceAreaMm2,115470054)
 assert.equal(result.exteriorPerimeterMm,40000)
 assert.equal(result.sharedEdgeLengthMm,10000)
 assert.equal(result.edges.filter(e=>e.planes.length===2).length,1)
})
test('unknown pitch keeps total sloped area unknown; reversed winding works',()=>{
 const result=measureRoof([plane(rect(0,0,1000,1000),0),plane(rect(1000,0,1000,1000).reverse(),null)])
 assert.equal(result.planAreaMm2,2000000)
 assert.equal(result.surfaceAreaMm2,null)
 assert.equal(result.sharedEdgeLengthMm,1000)
})
test('reject overlapping, contained, duplicate and nonconforming boundaries',()=>{
 const a=plane(rect(0,0,1000,1000))
 for(const b of [plane(rect(500,500,1000,1000)),plane(rect(100,100,200,200)),plane(rect(0,0,1000,1000).reverse()),plane(rect(1000,500,1000,1000))])assert.throws(()=>measureRoof([a,b]))
})
test('separate surfaces and corner touches are supported; no artificial shared edge',()=>{
 const result=measureRoof([plane(rect(0,0,1000,1000),0),plane(rect(1000,1000,1000,1000),0)])
 assert.equal(result.sharedEdgeLengthMm,0)
 assert.equal(result.exteriorPerimeterMm,8000)
})
test('hip roof with two triangles and two trapezoids has four shared hips and ridge',()=>{
 const p=(xy:number[][])=>plane(xy.map(([x,y])=>({x:x!,y:y!})),3000)
 const roof=measureRoof([p([[0,0],[12000,0],[9000,3000],[3000,3000]]),p([[12000,0],[12000,6000],[9000,3000]]),p([[12000,6000],[0,6000],[3000,3000],[9000,3000]]),p([[0,6000],[0,0],[3000,3000]])])
 assert.equal(roof.planAreaMm2,72000000)
 assert.equal(roof.exteriorPerimeterMm,36000)
 assert.equal(roof.edges.filter(e=>e.planes.length===2).length,5)
})
test('explicit run and overhang conventions never apply pitch twice',()=>{
 assert.equal(slopeFactor(3000).toFixed(3),'1.155')
 assert.equal(slopeFactor(4500).toFixed(3),'1.414')
 assert.equal(sheetLength({runMm:4000,runKind:'plan',pitchCentidegrees:3000,overhangMm:50,overhangKind:'along-slope'}),4669)
 assert.equal(sheetLength({runMm:4000,runKind:'slope',pitchCentidegrees:null,overhangMm:50,overhangKind:'along-slope'}),4050)
 assert.equal(sheetLength({runMm:4000,runKind:'plan',pitchCentidegrees:3000,overhangMm:50,overhangKind:'horizontal'}),4677)
 assert.throws(()=>sheetLength({runMm:4000,runKind:'plan',pitchCentidegrees:null,overhangMm:50,overhangKind:'along-slope'}))
})
test('rectangular takeoff uses effective cover width and ceiling only for count',()=>{
 const result=rectangularTakeoff({widthMm:10000,coverWidthMm:762,runMm:4000,runKind:'plan',pitchCentidegrees:3000,overhangMm:50,overhangKind:'along-slope'})
 assert.deepEqual(result,{sheetCount:14,sheetLengthMm:4669,totalSheetLengthMm:65366})
 assert.throws(()=>rectangularTakeoff({widthMm:10000,coverWidthMm:0,runMm:4000,runKind:'slope',pitchCentidegrees:null,overhangMm:0,overhangKind:'along-slope'}))
})
test('capping sums explicitly measured true lengths then applies explicit allowance',()=>{
 assert.equal(cappingLength([4000,2000],500),6300)
 assert.throws(()=>cappingLength([],500))
 assert.throws(()=>cappingLength([0],500))
})

test('contained polygon with all vertices on the parent boundary is rejected',()=>{
 const outer=[{x:0,y:0},{x:2000,y:0},{x:3000,y:1000},{x:2000,y:2000},{x:0,y:2000},{x:-1000,y:1000}]
 assert.throws(()=>measureRoof([plane(outer),plane([outer[0]!,outer[2]!,outer[4]!])]))
})


test('handoff gable keeps aggregate slope unknown and hip edges stay projected',()=>{
 const gable=measureRoof([plane(rect(0,0,10000,3000),3000),plane(rect(0,3000,10000,3000),null)])
 assert.deepEqual(gable.measurements.map(p=>[p.planAreaMm2,p.surfaceAreaMm2]),[[30_000_000,34_641_016],[30_000_000,null]])
 assert.equal(gable.planAreaMm2,60_000_000)
 assert.equal(gable.surfaceAreaMm2,null)
 assert.equal(gable.exteriorPerimeterMm,32_000)
 assert.deepEqual(gable.edges.filter(e=>e.planes.length===2).map(e=>e.lengthMm),[10_000])

 const input=[
  [[0,0],[10000,0],[7000,3000],[3000,3000]],
  [[0,6000],[3000,3000],[7000,3000],[10000,6000]],
  [[0,0],[3000,3000],[0,6000]],
  [[10000,0],[10000,6000],[7000,3000]],
 ]
 const hip=measureRoof(input.map(vertices=>plane(vertices.map(([x,y])=>({x:x!,y:y!})),null)))
 assert.deepEqual(hip.measurements.map(p=>p.planAreaMm2),[21_000_000,21_000_000,9_000_000,9_000_000])
 assert.equal(hip.planAreaMm2,60_000_000)
 assert.equal(hip.surfaceAreaMm2,null)
 assert.equal(hip.exteriorPerimeterMm,32_000)
 assert.deepEqual(hip.edges.filter(e=>e.planes.length===2).map(e=>e.lengthMm).sort((a,b)=>a-b),[4_000,4_243,4_243,4_243,4_243])
})
