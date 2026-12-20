import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {validateRoofAiManifest} from '../../scripts/validate-roof-ai-dataset.mjs'

const fixture=()=>JSON.parse(readFileSync(new URL('../../fixtures/roof-ai/synthetic-dataset-manifest.json',import.meta.url),'utf8'))
const asOf='2026-12-20'
const preflight=data=>validateRoofAiManifest(data,asOf)
const realFixture=()=>{
 const data=fixture()
 data.syntheticOnly=false
 for(const a of data.assets)Object.assign(a,{source:'declared-test-provider',sourceAssetId:a.id,
  capturedOn:'2026-12-01',crs:'EPSG:7855',gsdMm:50,rightsReviewedOn:'2026-12-02',rightsExpiresOn:null})
 return data
}

test('synthetic preflight passes all four declared splits, unmistakably marked synthetic',()=>{
 const report=preflight(fixture())
 assert.equal(report.ok,true,JSON.stringify(report.issues))
 assert.equal(report.syntheticOnly,true)
 assert.deepEqual(report.splitCounts,{train:1,valid:1,test:1,blind:1})
})
test('every required permission must explicitly be true; absent, false and unknown fail closed',()=>{
 for(const permission of Object.keys(fixture().assets[0].rights)){
  for(const value of [undefined,false,null,'true']){
   const data=fixture()
   data.assets[0].rights[permission]=value
   const report=preflight(data)
   assert.equal(report.ok,false)
   assert.ok(report.issues.some(x=>x.includes(permission+' NOT CLEARED')))
  }
 }
})
test('site, block, capture, overlap and digest cannot cross dataset splits',()=>{
 for(const field of ['siteId','blockId','captureGroupId','overlapGroupId','sha256']){
  const data=fixture()
  data.assets[2][field]=data.assets[0][field]
  const report=preflight(data)
  assert.equal(report.ok,false)
  assert.ok(report.issues.some(x=>x.includes(field+' crosses split')))
 }
})
test('missing split, duplicate ID, invalid digest or missing evaluation truth fails',()=>{
 const data=fixture()
 data.assets[3].split='test'
 data.assets[1].id=data.assets[0].id
 data.assets[1].sha256='not-a-hash'
 data.assets[2].independentTruthReference=' '
 const report=preflight(data)
 assert.equal(report.ok,false)
 for(const error of ['Missing blind split','id missing or duplicated','SHA-256 missing or invalid','evaluation truth reference'])
  assert.ok(report.issues.some(x=>x.includes(error)),error)
})
test('real declarations require exact asset, valid date, CRS, positive GSD and rights review',()=>{
 // Artificial metadata exercises the schema only; no real rights are asserted.
 assert.equal(preflight(realFixture()).ok,true)
 for(const change of [{sourceAssetId:''},{capturedOn:'2026-02-30'},{capturedOn:'2027-01-01'},
  {crs:' '},{gsdMm:0},{gsdMm:'50'},{rightsReviewedOn:undefined},{rightsExpiresOn:'2026-12-19'},
  {termsReference:' '},{rightsReviewer:null}]){
  const data=realFixture()
  Object.assign(data.assets[0],change)
  assert.equal(preflight(data).ok,false,JSON.stringify(change))
 }
})
test('synthetic declarations may not masquerade as real or be mixed into a real dataset',()=>{
 for(const syntheticOnly of [undefined,false]){
  const data=fixture()
  data.syntheticOnly=syntheticOnly
  assert.equal(preflight(data).ok,false)
 }
 const data=fixture()
 data.assets[0].source='declared-test-provider'
 assert.equal(preflight(data).ok,false)
})
