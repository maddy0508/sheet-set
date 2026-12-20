import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measuredRunQuantity,measuredRunsRevision,verifyMeasuredRunsRevision} from './measured-runs.ts'
import type {MeasuredRun} from './measured-runs.ts'
import {measureRoof} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {emptyBackup,sealBackup,openBackup,validateBackupData} from './backup.ts'

const stamp='2026-12-18T00:00:00Z'
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const vertices=[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}]
const planes=[{vertices,pitchCentidegrees:4500}]
const roofTotals=measureRoof(planes)
const roof:RoofMeasurementRevision={...planes[0]!,roofTotals,measurement:roofTotals.measurements[0]!,planes,id:id(4),jobId:id(3),revision:1,createdAt:stamp,source:'manual-field',frame:'local-mm',status:'draft'}
const known:MeasuredRun={kind:'ridge',lengthMm:2451,allowanceBasisPoints:500,source:'Field book p.4'}

test('measured draft quantities do not fill unknowns or round twice',()=>{
 assert.equal(measuredRunQuantity(known),2574)
 assert.equal(measuredRunQuantity({...known,allowanceBasisPoints:0}),2451)
 assert.equal(measuredRunQuantity({...known,kind:'flashing',allowanceBasisPoints:null}),null)
 assert.equal(measuredRunQuantity({...known,kind:'hip',lengthMm:null,source:''}),null)
 assert.throws(()=>measuredRunQuantity({...known,source:' '}),/source reference/)
 for(const lengthMm of [0,1.25,1000001,Infinity])assert.throws(()=>measuredRunQuantity({...known,lengthMm}))
 assert.throws(()=>measuredRunQuantity({...known,allowanceBasisPoints:10001}))
})

test('encrypted recovery binds separately saved revisions to the original roof and preserves unknowns',async()=>{
 const data=emptyBackup()
 data.customers.push({id:id(1),name:'Fixture'})
 data.properties.push({id:id(2),address:'Fixture road'})
 data.jobs.push({id:id(3),customerId:id(1),propertyId:id(2),status:'draft',createdAt:stamp,notes:''})
 data.roofMeasurements.push(roof)
 const original=measuredRunsRevision(roof,1,stamp,[known,{kind:'flashing',lengthMm:null,allowanceBasisPoints:null,source:''}])
 const next=measuredRunsRevision(roof,2,stamp,[{...known,lengthMm:2801,source:'Field recheck'}])
 data.syncMeta.push(original,next)
 const restored=await openBackup(await sealBackup(data,'synthetic-backup-password'),'synthetic-backup-password')
 assert.deepEqual(restored.syncMeta,[original,next])
 assert.throws(()=>verifyMeasuredRunsRevision({...roof,id:id(5)},original))
 const orphan=structuredClone(data);orphan.syncMeta.shift()
 await assert.rejects(validateBackupData(orphan),/Orphan measured runs revision/)
})
