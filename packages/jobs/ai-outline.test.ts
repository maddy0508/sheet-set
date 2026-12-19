import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseRoofOutlineRun,runSam3Pilot} from './ai-outline.ts'
const hash='a'.repeat(64)
const evidence={widthPx:100,heightPx:100,micrometresPerPixel:100000,sourceName:'Fixture',licence:'Test',displayAndMeasureAllowed:true,aiAllowed:true,sha256:hash}
const response={prompt_results:[{prompt_index:0,predictions:[{format:'polygon',confidence:0.91,masks:[[[0,0],[100,0],[100,50],[0,50]]]}]}]}
const envelope={schemaVersion:1,provider:'roboflow',model:'sam3/sam3_final',imageSha256:hash,widthPx:100,heightPx:100,response}
test('SAM3 polygons become selectable calibrated outlines, never fabricated elevations',()=>{
 const r=parseRoofOutlineRun(JSON.stringify(envelope),evidence)
 assert.equal(r.candidates[0]!.confidence,0.91)
 assert.deepEqual(r.candidates[0]!.pixels,[{x:0,y:0},{x:100,y:0},{x:100,y:50},{x:0,y:50}])
 assert.deepEqual(r.candidates[0]!.vertices,[{x:0,y:0},{x:10000,y:0},{x:10000,y:-5000},{x:0,y:-5000}])
})
test('wrong image, missing AI rights and unsupported model fail closed',()=>{
 for(const v of [{...envelope,imageSha256:'b'.repeat(64)},{...envelope,widthPx:99},{...envelope,model:'unknown'}])assert.throws(()=>parseRoofOutlineRun(JSON.stringify(v),evidence))
 assert.throws(()=>parseRoofOutlineRun(JSON.stringify(envelope),{...evidence,aiAllowed:false}))
})
test('multiple masks, out of bounds and crossing polygons are rejected, not merged',()=>{
 for(const masks of [[[[0,0],[10,0],[0,10]],[[20,20],[30,20],[20,30]]],[[[0,0],[101,0],[0,10]]],[[[0,0],[100,100],[100,0],[0,100]]]]) {
 const r=parseRoofOutlineRun(JSON.stringify({...envelope,response:{prompt_results:[{prompt_index:0,predictions:[{format:'polygon',confidence:0.9,masks}]}]}}),evidence)
 assert.equal(r.candidates.length,0)
 assert.equal(r.rejected,1)
 }
})
test('pilot request uses fixed endpoint, secret header, no redirect or implicit transmission',async()=>{
 let calls=0
 const request:typeof fetch=async(input,init)=>{
  calls++
  assert.equal(String(input),'https://serverless.roboflow.com/sam3/concept_segment')
  assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer test-key')
  assert.equal(init?.redirect,'error')
  assert.equal(JSON.parse(String(init?.body)).prompts[0].text,'building roof')
  return Response.json(response)
 }
 const input={imageBase64:'YWJj',apiKey:'test-key',commercialAiAllowed:true,cloudUploadAllowed:true}
 await assert.rejects(runSam3Pilot({...input,cloudUploadAllowed:false},request))
 assert.equal(calls,0)
 assert.deepEqual(await runSam3Pilot(input,request),response)
 assert.equal(calls,1)
})
