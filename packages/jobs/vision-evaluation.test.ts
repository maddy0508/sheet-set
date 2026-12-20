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

const continuation=(name:string)=>JSON.parse(readFileSync(new URL(
 `../../fixtures/roof-ai/continuation-${name}.json`,import.meta.url
),'utf8'))
test('shared continuation bundle runs through the existing comparator, including deliberate regressions',()=>{
 for(const [name,exitCode,regressions] of [
  ['selection',0,[]],['regression',1,['house-shed','shared-driveway','safe-miss']]
 ] as const){
  const {sites,baseline,candidate}=continuation(name)
  const result=spawnSync(process.execPath,['scripts/compare-roof-masks.mjs',`fixtures/roof-ai/continuation-${name}.json`],{
   cwd:new URL('../..',import.meta.url),encoding:'utf8'
  })
  assert.equal(result.status,exitCode,result.stderr)
  const report=JSON.parse(result.stdout)
  assert.deepEqual(report,evaluatePair(sites,baseline,candidate))
  assert.deepEqual(report.regressions,regressions)
  assert.equal(report.metrics.candidate.wrong,exitCode===0?0:2)
  assert.equal(report.metrics.candidate.unsafe,exitCode===0?0:1)
  if(exitCode===0){
   assert.deepEqual(report.metrics.candidate,{
    expected:2,correct:1,wrong:0,missed:1,selectionAccuracy:0.5,totalAbstentions:2,
    expectedAbstentions:1,correctAbstentions:1,unsafe:0,outlineCases:1,meanIoUOnCorrectBuilding:1
   })
   assert.equal(report.rows[0].baseline.iou,null)
  }
 }
})

test('shared address pins do not select a roof; a separate explicit house or shed target can suggest it',()=>{
 const {cases:[lot,driveway]}=continuation('editor-cases')
 type EditorCase={
  id:string;width:number;addressPin:[number,number];explicitTap:[number,number];
  candidates:Parameters<typeof selectFixture>[2]
 }
 const at=(fixture:EditorCase,[x,y]:[number,number])=>selectFixture(fixture.id,y*fixture.width+x,fixture.candidates)
 assert.equal(lot.candidates[0].pixels.length,150)
 assert.equal(lot.candidates[1].pixels.length,36)
 assert.ok(lot.candidates[1].confidence>lot.candidates[0].confidence)
 for(const fixture of [lot,driveway])assert.deepEqual(at(fixture,fixture.addressPin),{
  id:fixture.id,reason:'anchor outside candidates'
 })
 assert.deepEqual(at(lot,lot.explicitTap),{id:lot.id,building:'house',pixels:lot.candidates[0].pixels})
 assert.deepEqual(at(lot,[24,14]),{id:lot.id,building:'shed',pixels:lot.candidates[1].pixels})
})

test('synthetic replacement capture requires new pixel coordinates even for the same ground outline',()=>{
 const {old,new:replacement,groundMm,expected}=continuation('replacement')
 type Coord = [number,number]
 type Frame = {originMm:Coord;gsdMm:number;sizePx:Coord}
 const toGround=(frame:Frame,vertices:Coord[])=>vertices.map(([x,y])=>[
  frame.originMm[0]+x*frame.gsdMm, frame.originMm[1]+y*frame.gsdMm
 ] as Coord)
 const area=(v:Coord[])=>Math.abs(v.reduce((sum,[x,y],i)=>{
  const [nx,ny]=v[(i+1)%v.length]!
  return sum+x*ny-y*nx
 },0))/2
 assert.deepEqual(toGround(old,old.outlinePx),groundMm)
 assert.equal(area(toGround(old,old.outlinePx)),expected.oldAreaMm2)
 assert.equal(area(toGround(replacement,old.outlinePx)),expected.naiveNewAreaMm2)
 assert.deepEqual(toGround(replacement,replacement.expectedOutlinePx),groundMm)
 assert.equal(area(toGround(replacement,replacement.expectedOutlinePx)),expected.transformedAreaMm2)
})

test('calibrated errors belong only to the correct building and catch worse edges even when IoU is unchanged',()=>{
 const a={id:'shift',condition:'same score, different metre error',width:8,height:6,groundSampleDistanceMm:100,truth:{building:'target',pixels:[9,10,17,18]}}
 const b={...a,id:'wrong'},c={...a,id:'uncertain',truth:null},d={...a,id:'miss'}
 const known={model:'fixture',predictions:[
  {id:a.id,building:'target',pixels:[9,10,17,19]},
  {id:b.id,building:'target',pixels:[9,10,17,18]},
  {id:c.id,reason:'Uncertain'},
  {id:d.id,reason:'Occluded'},
 ]}
 const candidate={model:'fixture2',predictions:[
  {id:a.id,building:'target',pixels:[9,10,17,23]},
  {id:b.id,building:'different roof',pixels:[9,10,17,18]},
  {id:c.id,reason:'Uncertain'},
  {id:d.id,reason:'Occluded'},
 ]}
 const result=evaluatePair([a,b,c,d],known,candidate)
 assert.equal(result.rows[0]?.baseline.iou,result.rows[0]?.candidate.iou)
 assert.equal(result.rows[0]?.baseline.physical?.boundaryPixelHausdorffMm,100)
 assert.equal(result.rows[0]?.candidate.physical?.boundaryPixelHausdorffMm,500)
 assert.equal(result.rows[0]?.candidate.physical?.signedAreaErrorMm2,0)
 assert.deepEqual(result.rows.slice(1).map(row=>row.candidate.physical),[null,null,null])
 assert.deepEqual(result.regressions,['shift','wrong'])
 assert.throws(()=>evaluatePair([{...a,groundSampleDistanceMm:0},b,c,d],known,candidate),/ground scale/)
})
