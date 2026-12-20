import {fieldCheck} from './geometry-review.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {releaseMeasurement,changes} from './measurement-release.ts'
import {measureRoof} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
const p={vertices:[{x:0,y:0},{x:3000,y:0},{x:0,y:4000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
const roofTotals=measureRoof([p])
const at='2026-12-18T12:00:00Z'
const roof:RoofMeasurementRevision={...p,id:'r',jobId:'j',revision:1,createdAt:at,frame:'local-mm',status:'draft',source:'manual-field',planes:[p],roofTotals,measurement:roofTotals.measurements[0]!}
const review={operator:'Fixture',evidence:'field book 7',reviewed:true,confirmed:true,check:'Compare diagonal',uncertaintyMm:2,toleranceMm:3}
test('manual release locks its inputs and model, including on re-release',()=>{
 const draft=structuredClone(roof)
 const first=releaseMeasurement(draft,review,1,at)
 assert.deepEqual(first,releaseMeasurement(roof,review,1,at))
 assert.notEqual(first.id,releaseMeasurement(roof,review,2,at).id)
 draft.planes![0]!.pitchCentidegrees=3000
 assert.match(changes(first.roof,draft).join(),/4500 → 3000/)
 assert.equal(first.model!.planes[0]![2]!.z,4000)
 assert.throws(()=>releaseMeasurement(draft,review,2,at),/disagree/)
})
test('proposal, incomplete plane, self-intersection and incomplete review cannot release',()=>{
 const sign=(r:RoofMeasurementRevision)=>releaseMeasurement(r,review,1,at)
 assert.throws(()=>sign({...roof,proposalJson:'{}'}),/manual field/)
 assert.throws(()=>sign({...roof,planes:[{...p,anchorHeightMm:undefined}]}),/anchor/)
 assert.throws(()=>sign({...roof,planes:[{...p,vertices:[{x:0,y:0},{x:4,y:4},{x:4,y:0},{x:0,y:4}]}]}))
 assert.throws(()=>releaseMeasurement(roof,{...review,confirmed:false},1,at),/job check/)
 assert.throws(()=>releaseMeasurement(roof,{...review,toleranceMm:1},1,at),/exceeds/)
})

import {emptyBackup,sealBackup,openBackup,validateBackupData} from './backup.ts'
import {deriveRoofTakeoff} from './roof-takeoff.ts'
test('encrypted recovery verifies the release model and its exact takeoff link',async()=>{
 const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
 const data=emptyBackup(),jobId=id(3)
 data.customers.push({id:id(1),name:'Fixture'})
 data.properties.push({id:id(2),address:'Fixture road'})
 data.jobs.push({id:jobId,customerId:id(1),propertyId:id(2),status:'draft',createdAt:at,notes:''})
 const source={...roof,id:id(4),jobId}
 data.roofMeasurements.push(source)
 const good=fieldCheck(source,{plane:0,edge:0,fieldMm:2999,toleranceMm:3,evidence:'Verified tape'})
 const bad=fieldCheck(source,{plane:0,edge:0,fieldMm:2900,toleranceMm:25,evidence:'Second field reading'})
 const snapshot=releaseMeasurement(source,{...review,fieldChecks:[good]},1,at)
 assert.throws(()=>releaseMeasurement(source,{...review,fieldChecks:[bad]},2,at),/Plane 1 edge 1/)
 assert.throws(()=>releaseMeasurement({...source,id:id(6)},{...review,fieldChecks:[good]},2,at),/Invalid saved field check/)
 assert.throws(()=>releaseMeasurement(source,{...review,fieldChecks:[{...bad,exceeds:false}]},2,at),/Invalid saved field check/)
 const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
 data.takeoffs.push({id:id(5),jobId,measurementId:source.id,measurementRevision:1,revision:1,status:'draft',createdAt:at,algorithm:'convex-strip-v1',settings,result:deriveRoofTakeoff([p],settings)})
 data.syncMeta.push(snapshot,{id:'takeoff-release:'+id(5),releaseId:snapshot.id},bad)
 const pass='fixture-recovery-secret'
 const restored=await openBackup(await sealBackup(data,pass),pass)
 assert.deepEqual(restored.syncMeta,data.syncMeta)
 assert.deepEqual(snapshot.review.fieldChecks,[good])
 const changed=structuredClone(restored)
 changed.syncMeta[2]!.planMm=2900
 await assert.rejects(validateBackupData(changed),/Invalid field check/)
 restored.syncMeta[1]!.releaseId='release:missing'
 await assert.rejects(validateBackupData(restored),/takeoff release link/)
 snapshot.model!.planes[0]![0]!.z++
 await assert.rejects(validateBackupData(data),/Invalid measurement release/)
})
