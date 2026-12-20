import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {matchNativeRoofEvidence,parsePilotFieldReference,compareNativeRoofPilot,verifyNativeRoofCapture} from './native-roof-pilot.ts'

// Synthetic bytes and synthetic declarations only; not a field trial.
const bytes=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAIAAAD/gAIDAAAA7ElEQVR4nO3QQQ3AIADAQEDTJGAB/1ZmYX2RJXcKms5nn8E363bAn5gVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBWYFZgVmBW8kWEBlYgpoNAAAAAASUVORK5CYII=','base64'))
const hash=createHash('sha256').update(bytes).digest('hex'),today='2026-12-20'
const manifest={sourceName:'Synthetic',licence:'Fixture only',imageSha256:hash,sourceSha256:'a'.repeat(64),widthPx:100,heightPx:100,micrometresPerPixel:100000,
 capturedOn:'2026-12-01',providerImageId:'fixture',horizontalAccuracyMm:50,permissionReference:'Test only',permissionValidUntil:'2026-12-21',
 displayAndMeasureAllowed:true,commercialAiAllowed:true,cloudUploadAllowed:true,nativeCrop:{epsg:7855,x:10,y:20,sourceWidthPx:120,sourceHeightPx:130,
 sourceTransform:[300000,.1,0,5900000,0,-.1],cropTransform:[300001,.1,0,5899998,0,-.1]}}
const evidence={id:'evidence',jobId:'job',createdAt:today,filename:'roof.png',blob:new Blob([bytes],{type:'image/png'}),sha256:hash,
 widthPx:100,heightPx:100,micrometresPerPixel:100000,sourceName:'Synthetic',licence:'Fixture only',displayAndMeasureAllowed:true,aiAllowed:true,
 capture:{providerImageId:'fixture',capturedOn:'2026-12-01',horizontalAccuracyMm:50}}
const field={schemaVersion:1,imageSha256:hash,providerImageId:'fixture',independent:true,method:'field',measuredOn:'2026-12-02',
 referenceId:'fixture-field-record',buildingReference:'target',targetPixel:{x:20,y:20},planAreaMm2:26910000,areaUncertaintyMm2:200000,checks:[
 {label:'eave',fromVertex:1,toVertex:2,lengthMm:6900,uncertaintyMm:20},{label:'run',fromVertex:2,toVertex:3,lengthMm:3900,uncertaintyMm:20}]}
const target=[[10,10],[80,10],[80,50],[10,50]],neighbour=[[10,60],[80,60],[80,90],[10,90]]
const point=(ring:number[][])=>ring.map(([x,y])=>({x,y}))
const prediction=(ring:number[][],confidence:number)=>({format:'polygon',confidence,masks:[ring]})
const run=(rings=[prediction(neighbour,.99),prediction(target,.62)])=>JSON.stringify({schemaVersion:1,provider:'roboflow',model:'sam3/sam3_final',
 imageSha256:hash,widthPx:100,heightPx:100,response:{prompt_results:[{prompt_index:0,predictions:rings}]}})
test('native manifest is checked against exact PNG bytes and saved calibration',async()=>{
 const c=await matchNativeRoofEvidence(evidence,manifest,today)
 assert.equal(c.imageSha256,hash)
 assert.equal(c.nativeCrop.epsg,7855)
 await assert.rejects(matchNativeRoofEvidence({...evidence,blob:new Blob([bytes,'altered'],{type:'image/png'})},manifest,today),/Image identity/)
 await assert.rejects(matchNativeRoofEvidence({...evidence,micrometresPerPixel:50000},manifest,today),/does not match/)
 await assert.rejects(matchNativeRoofEvidence({...evidence,capture:undefined},manifest,today),/does not match/)
 await assert.rejects(verifyNativeRoofCapture(bytes.buffer,{...manifest,micrometresPerPixel:undefined},today))
 await assert.rejects(verifyNativeRoofCapture(bytes.buffer,{...manifest,permissionValidUntil:'2026-12-19'},today),/expired/)
})
test('reference must match capture and include independent check lengths and area',async()=>{
 const c=await matchNativeRoofEvidence(evidence,manifest,today)
 for(const v of [{...field,independent:false},{...field,imageSha256:'b'.repeat(64)},{...field,providerImageId:'other'},
  {...field,checks:[]},{...field,planAreaMm2:null},{...field,method:'image'}])
  assert.throws(()=>parsePilotFieldReference(v,c,today))
})
test('higher-confidence neighbouring roof, overlapping target and no match are rejected',async()=>{
 const c=await matchNativeRoofEvidence(evidence,manifest,today),r=parsePilotFieldReference(field,c,today)
 assert.throws(()=>compareNativeRoofPilot(c,r,run(),0,point(neighbour)),/Wrong or ambiguous/)
 assert.throws(()=>compareNativeRoofPilot(c,r,run([prediction(target,.9),prediction([[5,5],[50,5],[50,30],[5,30]],.8)]),0,point(target)),/Wrong or ambiguous/)
 assert.throws(()=>compareNativeRoofPilot(c,r,run([]),0,point(target)),/intact candidate/)
 assert.throws(()=>compareNativeRoofPilot(c,r,run(),1,point(neighbour)),/Wrong or ambiguous/)
})
test('correct selected outline and edited draft separately compared to independent measurements; no pitch',async()=>{
 const c=await matchNativeRoofEvidence(evidence,manifest,today),r=parsePilotFieldReference(field,c,today)
 const edited=point([[10,10],[79,10],[79,49],[10,49]])
 const report=compareNativeRoofPilot(c,r,run(),1,edited)
 assert.deepEqual(report.proposed.checks.map(x=>x.deltaMm),[100,100])
 assert.equal(report.proposed.areaDeltaMm2,1090000)
 assert.deepEqual(report.reviewed.checks.map(x=>x.deltaMm),[0,0])
 assert.equal(report.reviewed.planAreaMm2,26910000)
 assert.equal(report.reviewed.areaDeltaMm2,0)
 assert.equal(report.reviewed.pitchCentidegrees,null)
 assert.equal(report.reviewed.surfaceAreaMm2,null)
 assert.equal(report.rawRun,run())
 assert.equal(report.status,'comparison-only-not-release')
 assert.throws(()=>compareNativeRoofPilot(c,r,run(),1,point([[0,0],[80,0],[80,50],[0,50]])),/crop edge/)
})
