import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measureRoof} from './roof-model.ts'
import type {RoofMeasurementRevision,PointMm} from './roof-geometry.ts'
import {roofFeaturesRevision,roofValleyCandidates,verifyRoofFeaturesRevision,removeRoofFeature} from './roof-features.ts'
import type {RoofFeature} from './roof-features.ts'
import {emptyBackup,sealBackup,openBackup,validateBackupData} from './backup.ts'

const at='2026-12-18T00:00:00Z'
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const vertices=(points:number[][]):PointMm[]=>points.map(([x,y])=>({x:x!,y:y!}))
function roof(revision:number,dx:number):RoofMeasurementRevision{
 const planes=[
  vertices([[0,0],[3000+dx,2000],[6000,4000],[0,4000]]),
  vertices([[3000+dx,2000],[6000,0],[10000,0],[10000,4000],[6000,4000]])
 ].map(vertices=>({vertices,pitchCentidegrees:3000}))
 const roofTotals=measureRoof(planes)
 return {...planes[0]!,roofTotals,measurement:roofTotals.measurements[0]!,planes,id:id(3+revision),jobId:id(3),revision,createdAt:at,source:'manual-field',frame:'local-mm',status:'draft'}
}
// The feature geometry and areas match continuation-features.json; the marker is the rectangle centre.
const skylight:RoofFeature={id:'F2',kind:'skylight',plane:2,xMm:7600,yMm:1500,widthMm:1200,lengthMm:1000,source:'Synthetic field sketch'}
const valley:RoofFeature={id:'F1',kind:'valley',edge:'3000,2000|6000,4000',source:'Synthetic adjacency review'}

test('geometry correction does not reuse the previous valley edge or affect roof measurements',()=>{
 const original=roof(1,0),edited=roof(2,500)
 const before=structuredClone(original.roofTotals)
 assert.ok(roofValleyCandidates(original).some(e=>e.key===valley.edge&&e.label.includes('3606 mm projected')))
 const rev1=roofFeaturesRevision(original,1,at,[skylight,valley])
 assert.deepEqual(original.roofTotals,before)
 assert.throws(()=>roofFeaturesRevision(edited,2,at,[valley]),/current shared edge/)
 assert.throws(()=>verifyRoofFeaturesRevision(edited,rev1),/current shared edge/)
 const rev2=roofFeaturesRevision(edited,2,at,[{...skylight,xMm:7500,widthMm:1000}])
 assert.equal(rev1.features[0]?.kind==='skylight'&&rev1.features[0].widthMm*rev1.features[0].lengthMm,1200000)
 assert.equal(rev2.features[0]?.kind==='skylight'&&rev2.features[0].widthMm*rev2.features[0].lengthMm,1000000)
 assert.equal(rev2.features[0]?.id,rev1.features[0]?.id)
 assert.equal(edited.roofTotals?.planAreaMm2,original.roofTotals?.planAreaMm2)
 assert.throws(()=>roofFeaturesRevision(edited,2,at,[{...skylight,xMm:10001}]),/inside/)
 assert.throws(()=>roofFeaturesRevision(edited,2,at,[{...skylight,source:' '}]),/source/)
})

test('encrypted restore preserves edited skylight, original valley and exact roof revision binding',async()=>{
 const data=emptyBackup()
 data.customers.push({id:id(1),name:'Fixture'})
 data.properties.push({id:id(2),address:'Fixture road'})
 data.jobs.push({id:id(3),customerId:id(1),propertyId:id(2),status:'draft',createdAt:at,notes:''})
 const original=roof(1,0),edited=roof(2,500)
 const first=roofFeaturesRevision(original,1,at,[skylight,valley])
 const second=roofFeaturesRevision(edited,2,at,[{...skylight,xMm:7500,widthMm:1000,source:'Corrected sketch'}])
 data.roofMeasurements.push(original,edited)
 data.syncMeta.push(first,second)
 const key='synthetic-feature-backup'
 assert.deepEqual((await openBackup(await sealBackup(data,key),key)).syncMeta,data.syncMeta)
 const orphan=structuredClone(data);orphan.syncMeta.shift()
 await assert.rejects(validateBackupData(orphan),/Orphan roof feature revision/)
 const tampered=structuredClone(data);tampered.syncMeta[0]!.roofId=edited.id
 await assert.rejects(validateBackupData(tampered),/current shared edge/)
})

test('feature removal requires a reason and can only remove one current annotation',async()=>{
 const original=roof(1,0)
 const first=roofFeaturesRevision(original,1,at,[skylight,valley])
 assert.throws(()=>removeRoofFeature(original,first,at,valley.id,'  '),/reason/)
 assert.throws(()=>removeRoofFeature(original,first,at,'missing','Site check'),/current annotation/)
 const second=removeRoofFeature(original,first,at,valley.id,'  Verified as a ridge in the field  ')
 assert.deepEqual(second.features,[skylight])
 assert.deepEqual(first.features,[skylight,valley])
 assert.deepEqual(second.removal,{featureId:valley.id,reason:'Verified as a ridge in the field'})
 assert.doesNotThrow(()=>verifyRoofFeaturesRevision(original,second,first))
 assert.throws(()=>verifyRoofFeaturesRevision(original,{...second,features:[]},first),/Invalid roof feature revision/)
 assert.throws(()=>verifyRoofFeaturesRevision(original,second),/previous/)
 const data=emptyBackup()
 data.customers.push({id:id(1),name:'Fixture'})
 data.properties.push({id:id(2),address:'Fixture road'})
 data.jobs.push({id:id(3),customerId:id(1),propertyId:id(2),status:'draft',createdAt:at,notes:''})
 data.roofMeasurements.push(original)
 data.syncMeta.push(first,second)
 const key='synthetic-feature-backup'
 assert.deepEqual((await openBackup(await sealBackup(data,key),key)).syncMeta,data.syncMeta)
 const corrupt=structuredClone(data);corrupt.syncMeta[1]!.features=[]
 await assert.rejects(validateBackupData(corrupt),/Invalid roof feature revision/)
})
