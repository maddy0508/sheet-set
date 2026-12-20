import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseDerivedHistory,planDerivedSync} from './derived-history.ts'
import {measureRoof} from './roof-model.ts'
import {deriveRoofTakeoff} from './roof-takeoff.ts'
import {buildEstimate} from './estimate.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {TakeoffRevision} from './roof-takeoff.ts'
const jobId='40000000-0000-4000-8000-000000000001'
const plane={vertices:[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}],pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
const total=measureRoof([plane])
const roof:RoofMeasurementRevision={id:'50000000-0000-4000-8000-000000000001',jobId,revision:1,createdAt:'2026-12-18T00:00:00Z',source:'manual-field',frame:'local-mm',status:'draft',vertices:plane.vertices,pitchCentidegrees:4500,measurement:total.measurements[0]!,planes:[plane],roofTotals:total}
const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
const takeoff:TakeoffRevision={id:'60000000-0000-4000-8000-000000000001',jobId,revision:1,createdAt:roof.createdAt,measurementId:roof.id,measurementRevision:1,status:'draft',algorithm:'convex-strip-v1',settings,result:deriveRoofTakeoff([plane],settings)!}
const profile={id:'70000000-0000-4000-8000-000000000001',name:'Fixture',revision:1,coverWidthMm:762,sheetRateCents:1250,cappingRateCents:null}
const estimate={...buildEstimate(takeoff,profile,[],'none'),id:'80000000-0000-4000-8000-000000000001',jobId,revision:1,createdAt:roof.createdAt,status:'draft',manualCharges:[]}
const history={jobId,takeoffs:[takeoff],estimates:[estimate]}
test('recalculates synced quantities and exact cents from immutable source roof and rates',()=>{
 const result=parseDerivedHistory(history,[roof])
 assert.equal(result.estimates[0]!.totalCents,124635)
 assert.equal(result.takeoffs[0]!.result.sheetCount,14)
 assert.throws(()=>parseDerivedHistory({...history,takeoffs:[{...takeoff,result:{...takeoff.result,sheetCount:1}}]},[roof]))
 assert.throws(()=>parseDerivedHistory({...history,estimates:[{...estimate,totalCents:1}]},[roof]))
 assert.throws(()=>parseDerivedHistory(history,[]))
})
test('only exact prefix extension is transferred; divergence and mixed extensions held',()=>{
 const a=parseDerivedHistory(history,[roof])
 const b=parseDerivedHistory({...history,estimates:[]},[roof])
 assert.equal(planDerivedSync(a,null),'push')
 assert.equal(planDerivedSync(null,a),'pull')
 assert.equal(planDerivedSync(a,b),'push')
 assert.equal(planDerivedSync(b,a),'pull')
 assert.equal(planDerivedSync(a,a),'match')
 const c=parseDerivedHistory({...history,takeoffs:[{...takeoff,id:'60000000-0000-4000-8000-000000000002'}],estimates:[]},[roof])
 assert.equal(planDerivedSync(a,c),'hold')
})
test('missing source and forged job IDs never accepted',()=>{
 for(const value of [{...history,estimates:[{...estimate,takeoffId:'unknown'}]},{...history,estimates:[{...estimate,jobId:'other'}]},{...history,takeoffs:[{...takeoff,revision:2}]}])assert.throws(()=>parseDerivedHistory(value,[roof]))
})

test('derived quantities can be replayed from a synced source-backed draft, not just field measurements',()=>{
 const source:RoofMeasurementRevision={...roof,source:'calibrated-image',imageEvidenceId:'a0000000-0000-4000-8000-000000000001'}
 assert.equal(parseDerivedHistory(history,[source]).takeoffs[0]!.result.sheetCount,14)
})
