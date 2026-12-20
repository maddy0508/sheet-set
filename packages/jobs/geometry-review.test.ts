import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comparePlanLength} from './geometry-review.ts'
test('field check compares integer plan lengths at an explicit inclusive tolerance',()=>{
 assert.deepEqual(comparePlanLength(1000,980,20),{differenceMm:-20,exceeds:false})
 assert.deepEqual(comparePlanLength(1000,1021,20),{differenceMm:21,exceeds:true})
 for(const value of [0,-1,1.5,Infinity,NaN])assert.throws(()=>comparePlanLength(1000,value,1))
 assert.throws(()=>comparePlanLength(1000,990,-10))
})

import {fieldCheck,fieldReview} from './geometry-review.ts'
import {measureRoof} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
const vertices=[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}]
function revision(rev:number,points=vertices):RoofMeasurementRevision{
 const plane={vertices:points,pitchCentidegrees:4500-rev*100}
 const roofTotals=measureRoof([plane])
 return {...plane,roofTotals,measurement:roofTotals.measurements[0]!,planes:[plane],id:'roof-'+rev,jobId:'job',revision:rev,createdAt:'2026-12-20T00:00:00Z',source:'manual-field',frame:'local-mm',status:'draft'}
}
test('only an exact recheck of the affected edge supersedes an older mismatch',()=>{
 const first=revision(1), second=revision(2,[vertices[1]!,vertices[2]!,vertices[3]!,vertices[0]!]), third=revision(3)
 const check=fieldCheck(first,{plane:0,edge:0,fieldMm:9900,toleranceMm:25,evidence:'Original field book'})
 const unrelated=fieldCheck(second,{plane:0,edge:0,fieldMm:4990,toleranceMm:25,evidence:'Other edge'})
 const fresh=fieldCheck(second,{plane:0,edge:3,fieldMm:9990,toleranceMm:25,evidence:'Recheck'})
 assert.match(fieldReview(second,[first,second],[check,unrelated]).priorIssues[0]!,/current plane 1 edge 4/)
 assert.deepEqual(fieldReview(third,[second,first,third],[check,fresh]).priorIssues,[])
 assert.equal(check.roofId,first.id)
})
test('changed or ambiguous plane outlines are flagged, never mapped by list position',()=>{
 const first=revision(1), changed=revision(2,[vertices[0]!,vertices[1]!,vertices[2]!,{x:0,y:4990}])
 const check=fieldCheck(first,{plane:0,edge:0,fieldMm:9900,toleranceMm:25,evidence:'Original field book'})
 const duplicate=revision(3)
 duplicate.planes!.push(duplicate.planes![0]!)
 for(const target of [changed,duplicate]){
  const review=fieldReview(target,[first,target],[check])
  assert.deepEqual(review.priorIssues,[])
  assert.match(review.priorWarnings[0]!,/does not match uniquely/)
 }
})
