import {test} from 'node:test'
import assert from 'node:assert/strict'
import {importOfflineMask} from './vision-import.ts'
import {evaluatePair} from './vision-evaluation.ts'
const crop={imageSha256:'a'.repeat(64),cropSha256:'b'.repeat(64),width:10,height:10}
const input={...crop,model:'SAM 3',version:'synthetic-v1',transform:[1,0,0,0,1,0],pixels:[11,12,21,22],building:'A'}
test('normalized synthetic SAM 3 and RF-DETR envelopes feed the same physical evaluator without conferring approval',()=>{
 const sam=importOfflineMask('site',crop,input)
 const rf=importOfflineMask('site',crop,{...input,model:'RF-DETR',version:'synthetic-v2',pixels:[11,12,21,23]})
 assert.equal(rf.reviewRequired,true)
 assert.equal(rf.provenance.version,'synthetic-v2')
 assert.equal(rf.provenance.imageSha256,crop.imageSha256)
 const report=evaluatePair([
  {id:'site',condition:'synthetic two model envelopes',width:10,height:10,groundSampleDistanceMm:80,truth:{building:'A',pixels:input.pixels}}
 ],{model:sam.provenance.model,predictions:[sam.prediction]},{model:rf.provenance.model,predictions:[rf.prediction]})
 assert.equal(report.rows[0]!.baseline.physical?.boundaryPixelHausdorffMm,0)
 assert.equal(report.rows[0]!.candidate.physical?.boundaryPixelHausdorffMm,80)
 assert.deepEqual(report.regressions,['site'])
})
test('import rejects capture mismatch, missing identity, changed transform and invalid mask pixels',()=>{
 for(const [key,value] of [
  ['imageSha256','c'.repeat(64)],['cropSha256','c'.repeat(64)],['version',''],['model','unknown'],
  ['transform',[2,0,0,0,2,0]],['pixels',[100]],['pixels',[11,11]],['pixels',[]],['width',11],
 ] as const)assert.throws(()=>importOfflineMask('site',crop,{...input,[key]:value}))
})
