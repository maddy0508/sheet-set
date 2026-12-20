import {test} from 'node:test'
import assert from 'node:assert/strict'
import {describeEvidence,assembleEvidence,encodeEvidenceChunk,parseEvidenceManifest,evidenceEqual,chunkCount} from './image-evidence-sync.ts'
import type {ImageEvidence} from './image-trace.ts'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9iUAAAAASUVORK5CYII=','base64')
const source:ImageEvidence={id:'a0000000-0000-4000-8000-000000000001',jobId:'40000000-0000-4000-8000-000000000001',createdAt:'2026-12-18T00:00:00Z',filename:'roof.png',widthPx:1,heightPx:1,micrometresPerPixel:100000,sourceName:'Operator-owned image',licence:'Own photograph',displayAndMeasureAllowed:true,aiAllowed:false,sha256:Buffer.from(await crypto.subtle.digest('SHA-256',png)).toString('hex'),blob:new Blob([png],{type:'image/png'})}
test('verified evidence round trips with identical original bytes, calibration and permission',async()=>{
 const meta=await describeEvidence(source)
 assert.equal(chunkCount(meta.sizeBytes),1)
 const chunk=await encodeEvidenceChunk(source.blob,0)
 const restored=await assembleEvidence(meta,[chunk])
 assert.deepEqual(new Uint8Array(await restored.blob.arrayBuffer()),new Uint8Array(png))
 assert.ok(evidenceEqual(meta,await describeEvidence(restored)))
 assert.equal(restored.aiAllowed,false)
})
test('reject tampered bytes, missing pieces, unknown rights and duplicate manifest ids',async()=>{
 const m=await describeEvidence(source)
 await assert.rejects(assembleEvidence(m,[]))
 await assert.rejects(assembleEvidence(m,[Buffer.alloc(png.length).toString('base64')]))
 await assert.rejects(describeEvidence({...source,sha256:'0'.repeat(64)}))
 assert.throws(()=>parseEvidenceManifest([{...m,displayAndMeasureAllowed:false}]))
 assert.throws(()=>parseEvidenceManifest([m,m]))
 assert.equal(evidenceEqual(m,{...m,micrometresPerPixel:999}),false)
})
test('chunk boundaries stay bounded and cannot omit or read surplus bytes',async()=>{
 const large=new Blob([new Uint8Array(1000001)])
 assert.equal(chunkCount(large.size),2)
 assert.equal(Buffer.from(await encodeEvidenceChunk(large,0),'base64').length,1000000)
 assert.equal(Buffer.from(await encodeEvidenceChunk(large,1),'base64').length,1)
 await assert.rejects(encodeEvidenceChunk(large,2))
})

test('capture provenance survives byte round-trip and detects a changed reported capture',async()=>{
 const capture={providerImageId:'ORTHO-21',capturedOn:'2025-12-09',horizontalAccuracyMm:125,limitations:'Operator provided'}
 const media={...source,capture}
 const manifest=await describeEvidence(media)
 assert.deepEqual(manifest.capture,capture)
 const restored=await assembleEvidence(manifest,[await encodeEvidenceChunk(source.blob,0)])
 assert.deepEqual(restored.capture,capture)
 assert.equal(evidenceEqual(manifest,{...manifest,capture:{...capture,horizontalAccuracyMm:250}}),false)
 assert.throws(()=>parseEvidenceManifest([{...manifest,capture:{...capture,capturedOn:'2025-02-30'}}]))
 assert.throws(()=>parseEvidenceManifest([{...manifest,capture:{...capture,aiAllowed:true}}]))
})
