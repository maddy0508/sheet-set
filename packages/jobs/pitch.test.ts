import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pitchFromRise,pitchFromFactor,pitchMetrics} from './roof-rules.ts'

test('supplied slope factors are display precision only',()=>{
 assert.equal(pitchMetrics(3000,10000).factor.toFixed(3),'1.155')
 assert.equal(pitchMetrics(3000,10000).lengthMm,11547)
 assert.equal(pitchMetrics(4500,10000).factor.toFixed(3),'1.414')
 assert.equal(pitchFromRise(3000,4000),3687)
 assert.equal(pitchFromRise(0,4000),0)
 assert.equal(pitchFromFactor(Math.SQRT2),4500)
 assert.equal(pitchMetrics(4500,10000).riseMm,10000)
})
test('rejects unknown or unrepresentable slopes and incompatible profile limits',()=>{
 for(const value of [NaN,Infinity,-1,9000,null])assert.throws(()=>pitchMetrics(value,1000))
 for(const value of [0.99,Infinity,NaN,1e9])assert.throws(()=>pitchFromFactor(value))
 for(const run of [0,-1,0.2])assert.throws(()=>pitchFromRise(100,run))
 assert.throws(()=>pitchFromRise(1000000,1))
 assert.throws(()=>pitchMetrics(499,5000,{minimum:500,maximum:7500}))
 assert.throws(()=>pitchMetrics(7501,5000,{minimum:500,maximum:7500}))
 assert.equal(pitchMetrics(500,5000,{minimum:500,maximum:7500}).riseMm,437)
})
