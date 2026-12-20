import {test} from 'node:test'
import assert from 'node:assert/strict'
import { measurePlane, parseVertices, parsePitch, rectangleVertices } from './roof-geometry.ts'
const rect=[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}]
test('rectangle in millimetres has exact projected area and perimeter',()=>{
 const m=measurePlane(rect,0)
 assert.equal(m.planAreaMm2,50000000)
 assert.equal(m.perimeterMm,30000)
 assert.deepEqual(m.edgeLengthsMm,[10000,5000,10000,5000])
 assert.equal(m.surfaceAreaMm2,50000000)
})
test('30-degree single plane applies slope once',()=>{
 assert.equal(measurePlane(rect,3000).surfaceAreaMm2,57735027)
 assert.equal(measurePlane(rect,null).surfaceAreaMm2,null)
})
test('concave outline and reverse orientation give the same plan area',()=>{
 const pts=[{x:0,y:0},{x:6000,y:0},{x:6000,y:2000},{x:2000,y:2000},{x:2000,y:6000},{x:0,y:6000}]
 assert.equal(measurePlane(pts,null).planAreaMm2,20000000)
 assert.equal(measurePlane([...pts].reverse(),null).planAreaMm2,20000000)
})
test('diagonal edges round to nearest millimetre; half-square area rounds half up',()=>{
 const m=measurePlane([{x:0,y:0},{x:1,y:0},{x:0,y:1}],0)
 assert.equal(m.planAreaMm2,1)
 assert.equal(m.surfaceAreaMm2,1)
 assert.deepEqual(m.edgeLengthsMm,[1,1,1])
})
test('reject crossed, repeated, degenerate and backtracking outlines',()=>{
 for(const points of [
  [rect[0]!,rect[2]!,rect[1]!,rect[3]!],
  [rect[0]!,rect[1]!,rect[0]!],
  [{x:0,y:0},{x:1,y:0},{x:2,y:0}],
  [{x:0,y:0},{x:5,y:0},{x:2,y:0},{x:2,y:4},{x:0,y:4}]
 ])assert.throws(()=>measurePlane(points,null))
})
test('reject noninteger coordinates, invalid pitch and excessive extent',()=>{
 assert.throws(()=>measurePlane([{x:0,y:0},{x:1.5,y:0},{x:0,y:2}],0))
 assert.throws(()=>measurePlane(rect,9000))
 assert.throws(()=>measurePlane(rect,-1))
 assert.throws(()=>measurePlane([{x:0,y:0},{x:1000001,y:0},{x:0,y:1}],0))
})
test('numeric entry preserves integer millimetres and explicit blank pitch',()=>{
 assert.deepEqual(parseVertices('0, 0\n10000, 0\n10000, 5000\n0, 5000'),rect)
 assert.equal(parsePitch('30.25'),3025)
 assert.equal(parsePitch(''),null)
 assert.throws(()=>parseVertices('0,0\n1e3,0\n0,200'))
 assert.throws(()=>parsePitch('30.123'))
})

test('quick rectangle converts only positive whole horizontal millimetres',()=>{
 const vertices=rectangleVertices(' 10000 ','5000')
 assert.deepEqual(vertices,rect)
 assert.equal(measurePlane(vertices,null).planAreaMm2,50000000)
 assert.equal(measurePlane(vertices,null).surfaceAreaMm2,null)
 for(const invalid of ['','0','-2','1.5','1e4','1000001']){
  assert.throws(()=>rectangleVertices(invalid,'5000'),/Eave width/)
  assert.throws(()=>rectangleVertices('10000',invalid),/Horizontal run/)
 }
})
