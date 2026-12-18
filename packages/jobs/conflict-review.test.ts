import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compareSnapshots} from './conflict-review.ts'

test('critical review identifies payment changes, removed fields and added geometry without comparing object order',()=>{
 const a={payments:[{amountCents:10000,reference:'local'}],plane:{pitch:20,area:200},removed:null}
 const b={plane:{area:200,pitch:20},payments:[{amountCents:15000,reference:'server'}],vertices:[1]}
 assert.deepEqual(compareSnapshots(a,b).changes.map(d=>d.path),['payments[0].amountCents','payments[0].reference','removed','vertices'])
 assert.deepEqual(compareSnapshots(a,b).changes[2],{path:'removed',local:'null',remote:'Missing'})
})
test('previews are bounded while the archived objects remain intact',()=>{
 const values=Array.from({length:100},(_,i)=>i)
 const result=compareSnapshots(values,values.map(n=>n+1))
 assert.equal(result.truncated,true)
 assert.equal(result.changes.length,25)
 assert.equal(values.length,100)
})
