import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planRecordSync,parseSharedRecord,recordEqual} from './shared-records.ts'
const row=(revision:number,name:string)=>({kind:'profile' as const,id:'10000000-0000-4000-8000-000000000001',value:{id:'10000000-0000-4000-8000-000000000001',revision,name,coverWidthMm:762,sheetRateCents:1200,cappingRateCents:null}})
test('first device uploads, second device imports, independent local edits conflict',()=>{
 const a=row(1,'A'),b=row(2,'B'),c=row(2,'C')
 assert.equal(planRecordSync(a,null,null),'push')
 assert.equal(planRecordSync(null,a,null),'pull')
 assert.equal(planRecordSync(b,a,a),'push')
 assert.equal(planRecordSync(a,b,a),'pull')
 assert.equal(planRecordSync(b,c,a),'hold')
 assert.equal(planRecordSync(a,a,null),'match')
 assert.equal(planRecordSync(b,c,null),'hold')
 assert.equal(planRecordSync(null,null,a),'hold')
 assert.equal(planRecordSync(a,null,a),'hold')
})
test('same payload in different JSON key order is identical',()=>{
 const a=row(1,'A')
 assert.ok(recordEqual(a,{value:{...a.value},id:a.id,kind:a.kind}))
 assert.deepEqual(parseSharedRecord(a),a)
})
test('invalid material rates, identity and business payload rejected',()=>{
 const a=row(1,'A')
 for(const bad of [{...a,value:{...a.value,sheetRateCents:-1}},{...a,id:'wrong'},{...a,value:{...a.value,revision:0}},{kind:'business',id:'business',value:{id:'business',revision:1,details:{businessName:'A'}}}])assert.throws(()=>parseSharedRecord(bad))
})
