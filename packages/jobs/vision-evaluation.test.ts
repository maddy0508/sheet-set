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
 assert.equal(wrong.rows[0].candidate.iou,null)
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

import {selectFixture} from './vision-evaluation.ts'
test('selection, correct-building outline quality and unsafe abstentions have distinct denominators',()=>{
 const a={...site.truth,confidence:0.6},b={building:'neighbour',pixels:[2,3,6,7],confidence:0.99}
 const sites=['adjacent','wrong anchor','partial outline','occlusion','overlap','clipped','no target'].map((condition,i)=>({...site,id:condition,condition,truth:i<3?site.truth:null}))
 const predictions=[
  selectFixture('adjacent',0,[b,a]),selectFixture('wrong anchor',3,[a,b]),
  selectFixture('partial outline',0,[{...a,pixels:[0,1]}]),
  selectFixture('occlusion',1,[{...a,occluded:true}]),
  selectFixture('overlap',0,[a,{...b,pixels:[0,3]}]),
  selectFixture('clipped',0,[{...a,clipped:true}]),selectFixture('no target',9,[a,b])
 ]
 const before={model:'reference',predictions:sites.map(s=>s.truth?{id:s.id,...s.truth}:{id:s.id,reason:'manual'})}
 const result=evaluatePair(sites,before,{model:'anchor-fixture',predictions})
 assert.deepEqual(result.metrics.candidate,{expected:3,correct:2,wrong:1,missed:0,selectionAccuracy:2/3,totalAbstentions:4,expectedAbstentions:4,correctAbstentions:4,unsafe:0,outlineCases:2,meanIoUOnCorrectBuilding:0.75})
 assert.deepEqual(result.regressions,['wrong anchor','partial outline'])
 predictions[3]={id:'occlusion',...site.truth}
 assert.equal(evaluatePair(sites,before,{model:'unsafe',predictions}).metrics.candidate.unsafe,1)
})

import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
const benchmarkPath=new URL('../../fixtures/roof-ai/selection-benchmark-synthetic.json',import.meta.url)
const eightCases=()=>JSON.parse(readFileSync(benchmarkPath,'utf8'))
test('eight numeric cases report building selection, abstentions and outline IoU independently',()=>{
 const {sites,baseline,candidate}=eightCases()
 const report=evaluatePair(sites,baseline,candidate)
 assert.equal(report.rows.length,8)
 assert.deepEqual(report.metrics.baseline,{
  expected:4,correct:2,wrong:1,missed:1,selectionAccuracy:0.5,totalAbstentions:5,
  expectedAbstentions:4,correctAbstentions:4,unsafe:0,outlineCases:2,meanIoUOnCorrectBuilding:0.90625
 })
 assert.deepEqual(report.metrics.candidate,{
  expected:4,correct:3,wrong:0,missed:1,selectionAccuracy:0.75,totalAbstentions:5,
  expectedAbstentions:4,correctAbstentions:4,unsafe:0,outlineCases:3,meanIoUOnCorrectBuilding:1
 })
 assert.equal(report.rows.find(r=>r.id==='adjacent-roofs')?.baseline.iou,null)
 assert.deepEqual(report.regressions,[])
})
test('canonical comparator CLI rejects wrong-building and unsafe non-abstention regressions',()=>{
 const fixture=eightCases()
 const target=fixture.candidate.predictions.find(p=>p.id==='adjacent-roofs')
 const neighbour=fixture.baseline.predictions.find(p=>p.id==='adjacent-roofs')
 // Candidate loses a previously correct selection, proposes a roof for no-match.
 fixture.baseline=structuredClone(fixture.candidate)
 Object.assign(target,neighbour)
 fixture.candidate.predictions=fixture.candidate.predictions.map(p=>p.id==='no-match'?
  {id:p.id,building:'unrelated',pixels:[1]}:p)
 const directory=mkdtempSync(join(tmpdir(),'sheet-set-roof-benchmark-'))
 try{
  const file=join(directory,'regression.json')
  writeFileSync(file,JSON.stringify(fixture))
  const result=spawnSync(process.execPath,['scripts/compare-roof-masks.mjs',file],{
   cwd:new URL('../..',import.meta.url),encoding:'utf8'
  })
  assert.equal(result.status,1,result.stderr)
  const report=JSON.parse(result.stdout)
  assert.deepEqual(report.regressions,['adjacent-roofs','no-match'])
  assert.equal(report.metrics.candidate.wrong,1)
  assert.equal(report.metrics.candidate.unsafe,1)
  assert.equal(report.metrics.candidate.totalAbstentions,4)
 }finally{rmSync(directory,{recursive:true,force:true})}
})
