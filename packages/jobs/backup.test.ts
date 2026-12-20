import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measureRoof} from './roof-model.ts'
import {verifyBackup,backupStores,emptyBackup,sealBackup,openBackup,validateBackupData,assertRestoreTarget} from './backup.ts'
const stamp='2026-12-18T00:00:00Z'
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const password='synthetic-backup-password'
test('encrypted backup rejects wrong password, missing stores and dangling records',async()=>{
 const data=emptyBackup()
 data.customers.push({id:id(1),name:'Fixture'})
 data.properties.push({id:id(2),address:'Fixture road'})
 data.jobs.push({id:id(3),customerId:id(1),propertyId:id(2),status:'draft',createdAt:stamp,notes:''})
 const json=await sealBackup(data,password)
 assert.ok(!json.includes('Fixture'))
 const restored=await openBackup(json,password)
 assert.deepEqual(restored,data)
 await assert.rejects(openBackup(json,'incorrect-password'))
 await assert.rejects(openBackup(json.slice(0,-10),password))
 const missing=structuredClone(data);delete (missing as Partial<typeof missing>).properties
 await assert.rejects(validateBackupData(missing))
 const dangling=structuredClone(data);dangling.properties=[]
 await assert.rejects(validateBackupData(dangling))
 assert.equal(Object.keys(restored).length,backupStores.length)
})
test('original evidence bytes and hash survive encrypted round trip; altered file is rejected',async()=>{
 const data=emptyBackup()
 data.customers.push({id:id(1),name:'Fixture'})
 data.properties.push({id:id(2),address:'Fixture road'})
 data.jobs.push({id:id(3),customerId:id(1),propertyId:id(2),status:'draft',createdAt:stamp,notes:''})
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9iUAAAAASUVORK5CYII=','base64')
 const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex')
 data.imageEvidence.push({id:id(4),jobId:id(3),createdAt:stamp,filename:'roof.png',widthPx:1,heightPx:1,micrometresPerPixel:100000,sourceName:'Fixture',licence:'Own photograph',displayAndMeasureAllowed:true,aiAllowed:false,sha256,capture:{providerImageId:'ORTHO-21',capturedOn:'2025-12-09',horizontalAccuracyMm:125},blob:new Blob([bytes],{type:'image/png'})})
 const vertices=[{x:0,y:0},{x:100,y:0},{x:100,y:-100},{x:0,y:-100}]
 const planes=[{vertices,pitchCentidegrees:null}],roofTotals=measureRoof(planes)
 data.roofMeasurements.push({id:id(5),jobId:id(3),createdAt:stamp,revision:1,source:'calibrated-image',imageEvidenceId:id(4),status:'draft',frame:'local-mm',vertices,pitchCentidegrees:null,measurement:roofTotals.measurements[0],planes,roofTotals})
 const restored=await openBackup(await sealBackup(data,password),password)
 assert.deepEqual(restored.roofMeasurements,data.roofMeasurements)
 assert.equal(restored.roofMeasurements[0]!.imageEvidenceId,restored.imageEvidence[0]!.id)
 assert.deepEqual(restored.imageEvidence[0]!.capture,data.imageEvidence[0]!.capture)
 const missing=structuredClone(data);missing.imageEvidence=[]
 await assert.rejects(sealBackup(missing,password))
 assert.equal(restored.imageEvidence[0]!.sha256,sha256)
 assert.deepEqual(Buffer.from(await (restored.imageEvidence[0]!.blob as Blob).arrayBuffer()),bytes)
 const invalid=structuredClone(data);invalid.imageEvidence[0]!.sha256='0'.repeat(64)
 await assert.rejects(sealBackup(invalid,password))
})
test('restore only permits an empty device already scoped to the same workspace',()=>{
 const local=emptyBackup(),source=emptyBackup(),same=emptyBackup(),other=emptyBackup()
 const binding={id:'workspace',workspace:{origin:'https://example.supabase.co',ownerId:id(7)}}
 source.syncMeta.push(binding);same.syncMeta.push(binding);other.syncMeta.push({...binding,workspace:{...binding.workspace,ownerId:id(8)}})
 assert.doesNotThrow(()=>assertRestoreTarget(source,same))
 assert.doesNotThrow(()=>assertRestoreTarget(local,emptyBackup()))
 assert.throws(()=>assertRestoreTarget(source,other),/different workspace/)
 assert.throws(()=>assertRestoreTarget(source,local),/different workspace/)
 assert.throws(()=>assertRestoreTarget(local,same),/different workspace/)
 same.jobs.push({id:id(9)})
 assert.throws(()=>assertRestoreTarget(source,same),/empty workspace/)
})
test('read-only verification reveals counts only for the same operator and project',async()=>{
 const data=emptyBackup()
 const workspace={origin:'https://example.supabase.co',ownerId:id(7)}
 data.syncMeta.push({id:'workspace',workspace})
 const json=await sealBackup(data,password)
 assert.deepEqual(await verifyBackup(json,password,workspace),{jobs:0,images:0,commercialHistories:0})
 for(const other of [null,{...workspace,ownerId:id(8)},{...workspace,origin:'https://other.supabase.co'}]){
  await assert.rejects(verifyBackup(json,password,other),/different workspace/)
 }
 await assert.rejects(verifyBackup(json,'wrong-password',workspace),/authentication failed/)
})
