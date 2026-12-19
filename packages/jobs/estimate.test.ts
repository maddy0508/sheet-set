import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildEstimate,parseRate,validateProfile} from './estimate.ts'
const profile={id:'p1',revision:1,name:'Fixture profile',coverWidthMm:762,sheetRateCents:1250,cappingRateCents:900}
const takeoff={id:'t1',jobId:'j1',measurementId:'m1',measurementRevision:1,revision:1,createdAt:'2026-12-18',status:'draft' as const,algorithm:'convex-strip-v1' as const,settings:{coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500},result:{sheetCount:14,totalSheetLengthMm:99708,cappingEstimateMm:10500,edges:[],edgeTotalsMm:{ridge:10000,hip:0,valley:0,eave:10000,rake:5000,transition:0,unknown:1000},planes:[]}}
test('estimate uses exact source quantities and rounds each line once in integer cents',()=>{
 const e=buildEstimate(takeoff,profile,[{description:'Labour',quantity:2,unitRateCents:10000}],'gst-10')
 assert.equal(e.lines[0]!.amountCents,124635)
 assert.equal(e.lines[1]!.amountCents,9450)
 assert.equal(e.subtotalCents,154085)
 assert.equal(e.taxCents,15409)
 assert.equal(e.totalCents,169494)
 assert.equal(e.takeoffId,'t1')
 assert.equal(e.profile.revision,1)
 assert.ok(e.warnings.some(w=>w.includes('Unknown')))
})
test('missing rate is not a zero price and mismatched cover is rejected',()=>{
 assert.throws(()=>buildEstimate(takeoff,{...profile,sheetRateCents:null},[],'none'))
 assert.throws(()=>buildEstimate(takeoff,{...profile,coverWidthMm:1000},[],'none'))
 assert.throws(()=>buildEstimate(takeoff,profile,[],'unknown' as never))
})
test('decimal rates are parsed without float money arithmetic',()=>{
 assert.equal(parseRate('12.05'),1205);assert.equal(parseRate('0'),0);assert.equal(parseRate(''),null)
 for(const v of ['-1','1.001','1e3','Infinity'])assert.throws(()=>parseRate(v))
 assert.throws(()=>validateProfile({...profile,name:' '}))
})
test('saved estimate snapshots do not change when catalogue inputs are edited',()=>{
 const p={...profile};const e=buildEstimate(takeoff,p,[],'none');p.sheetRateCents=9999
 assert.equal(e.profile.sheetRateCents,1250);assert.equal(e.lines[0]!.amountCents,124635)
})
