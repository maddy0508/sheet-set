import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildEstimate,parseLabourHours,parseRate,validateProfile} from './estimate.ts'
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
test('optional priced labour, overhead, surcharge and discount stay traceable before GST',()=>{
 const manual=[
  {kind:'labour' as const,description:'Install',quantity:2,unitRateCents:8000},
  {kind:'overhead' as const,description:'Site overhead',quantity:1,unitRateCents:4500},
  {kind:'surcharge' as const,description:'Delivery',quantity:1,unitRateCents:2500},
  {kind:'discount' as const,description:'Quoted discount',quantity:1,unitRateCents:1250}
 ]
 const original=buildEstimate(takeoff,profile,[],'gst-10')
 const repriced=buildEstimate(takeoff,profile,manual,'gst-10')
 assert.equal(original.subtotalCents,134085)
 assert.equal(original.totalCents,147494)
 assert.deepEqual(repriced.lines.slice(0,2),original.lines)
 assert.deepEqual(repriced.lines.slice(2).map(r=>[r.chargeKind,r.unit,r.amountCents]),[
  ['labour','hour',16000],['overhead','each',4500],['surcharge','each',2500],['discount','each',-1250]
 ])
 assert.equal(repriced.subtotalCents,155835)
 assert.equal(repriced.taxCents,15584)
 assert.equal(repriced.totalCents,171419)
 manual[0]!.unitRateCents=1
 assert.equal(repriced.lines[2]!.unitRateCents,8000)
})

test('manual charges without a category retain the legacy line shape',()=>{
 const e=buildEstimate(takeoff,profile,[{description:'Fasteners',quantity:2,unitRateCents:105}],'none')
 assert.deepEqual(e.lines[2],{description:'Fasteners',unit:'each',quantity:2,unitRateCents:105,amountCents:210,source:'manual'})
})

test('invalid charge categories and discounts that exceed material and other charges are rejected',()=>{
 assert.throws(()=>buildEstimate(takeoff,profile,[{kind:'unsupported' as never,description:'Adjustment',quantity:1,unitRateCents:500}],'none'),/Unknown manual charge category/)
 assert.throws(()=>buildEstimate(takeoff,profile,[{kind:'surcharge',description:'Adjustment',quantity:2,unitRateCents:500}],'none'),/fixed amount/)
 assert.throws(()=>buildEstimate(takeoff,profile,[{kind:'discount',description:'Adjustment',quantity:1,unitRateCents:134086}],'none'),/exceed/)
})


test('partial labour hours round once without altering historical whole-hour estimates',()=>{
 assert.equal(parseLabourHours('1.25'),1.25)
 assert.equal(parseLabourHours('0.50'),0.5)
 for(const bad of ['','0','-1','1.234','1e2','100000.01'])assert.throws(()=>parseLabourHours(bad))
 const legacy=buildEstimate(takeoff,profile,[{kind:'labour',description:'Hours',quantity:2,unitRateCents:8501}],'none')
 const partial=buildEstimate(takeoff,profile,[{kind:'labour',description:'Hours',quantity:1.25,unitRateCents:8501}],'none')
 assert.equal(legacy.lines.at(-1)?.amountCents,17002)
 assert.equal(partial.lines.at(-1)?.amountCents,10626)
 assert.equal(partial.lines.at(-1)?.quantity,1.25)
 assert.throws(()=>buildEstimate(takeoff,profile,[{kind:'overhead',description:'Site overhead',quantity:1.25,unitRateCents:8501}],'none'))
 const halfCent=buildEstimate(takeoff,profile,[{kind:'labour',description:'Hours',quantity:.5,unitRateCents:8501}],'none')
 assert.equal(halfCent.lines.at(-1)?.amountCents,4251)
})
