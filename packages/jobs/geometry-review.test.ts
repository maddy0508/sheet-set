import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comparePlanLength} from './geometry-review.ts'
test('field check compares integer plan lengths at an explicit inclusive tolerance',()=>{
 assert.deepEqual(comparePlanLength(1000,980,20),{differenceMm:-20,exceeds:false})
 assert.deepEqual(comparePlanLength(1000,1021,20),{differenceMm:21,exceeds:true})
 for(const value of [0,-1,1.5,Infinity,NaN])assert.throws(()=>comparePlanLength(1000,value,1))
 assert.throws(()=>comparePlanLength(1000,990,-10))
})
