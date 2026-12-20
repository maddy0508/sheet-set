import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fitSampledRoofPitch} from './sampled-roof-pitch.ts'
const roof=[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}]
const samples=[500,5000,9500].flatMap(x=>[400,2500,4600].map(y=>[x,y,100000+y/2]))
const payload={schemaVersion:1,kind:'roof-surface-samples',jobId:'j1',planeNumber:1,frame:'local-mm',units:['mm','mm','mm'],surface:'roof',sourceName:'Synthetic roof capture',sourceId:'capture-001',capturedAt:'2026-12-19T00:00:00Z',modelVersion:'sam-fixture-1',commercialMeasurementAllowed:true,verticalUncertaintyMm:30,planeVertices:roof,samples}
const run=(changes:Record<string,unknown>={})=>fitSampledRoofPitch(JSON.stringify({...payload,...changes}),'j1',1,roof)
test('fits interior samples of the exact plane, not perimeter vertex elevations',()=>{
 const fit=run({planeVertices:[...roof].reverse()})
 assert.equal(fit.pitchCentidegrees,2657)
 assert.equal(fit.residualMm,0)
 assert.equal(fit.sampleCount,9)
 assert.equal(fit.verticalUncertaintyMm,30)
})
test('rejects mismatched targets, terrain, repeated samples and non-roof surfaces',()=>{
 for(const changes of [{jobId:'neighbor'}, {planeNumber:2},{planeVertices:roof.map(p=>({...p,y:p.y+1}))},
  {surface:'terrain'},{units:['mm','mm','m']},{commercialMeasurementAllowed:false},{capturedAt:'not a date'},
  {samples:samples.map(()=>samples[0])},{samples:samples.map((_,i)=>[1000+i*500,1000+i*300,0])},
  {samples:samples.map(([x,y,z])=>[x!/10,y!/10,z])},{samples:[...samples.slice(0,-1),[10000,5000,102500]]},
  {samples:samples.map(([x,y,z],i)=>[x,y,z!+(i%2)*500])}]) assert.throws(()=>run(changes))
})
