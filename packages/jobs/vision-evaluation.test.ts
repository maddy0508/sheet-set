import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluatePair} from './vision-evaluation.ts'
const site={id:'synthetic-1',condition:'shadow',width:4,height:3,truth:{building:'A',pixels:[0,1,4,5]}}
const baseline={model:'fixture-v1',predictions:[{id:site.id,building:'A',pixels:[0,1,4,5]}]}
test('same crop scores overlap, wrong-building failures and appropriate abstention separately',()=>{
 const result=evaluatePair([site],baseline,{model:'fixture-v2',predictions:[{id:site.id,building:'A',pixels:[0,1,4,6]}]})
 assert.equal(result.rows[0].candidate.iou,3/5)
 assert.deepEqual(result.regressions,[site.id])
 const wrong=evaluatePair([site],baseline,{model:'fixture-v2',predictions:[{...baseline.predictions[0],building:'B'}]})
 assert.equal(wrong.rows[0].candidate.iou,0)
 assert.equal(wrong.rows[0].candidate.status,'wrong-building')
 const abstain={model:'fixture-v2',predictions:[{id:site.id,reason:'occluded'}]}
 assert.equal(evaluatePair([site],baseline,abstain).rows[0].candidate.status,'missed')
 assert.equal(evaluatePair([{...site,truth:null}],baseline,abstain).rows[0].candidate.status,'correct-abstention')
})
test('missing, repeated and invalid pixels or cases cannot silently change denominators',()=>{
 for(const pixels of [[],[1,1],[12],[-1],[0.5]]){
  assert.throws(()=>evaluatePair([site],baseline,{model:'test',predictions:[{id:site.id,building:'A',pixels}]}))
 }
 assert.throws(()=>evaluatePair([site],baseline,{model:'test',predictions:[]}))
 assert.throws(()=>evaluatePair([site,site],baseline,baseline))
})
