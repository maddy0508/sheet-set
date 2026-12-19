import {test} from 'node:test'
import assert from 'node:assert/strict'
import {findJobs} from './job-finder.ts'
const row=(id:string,name:string)=>({job:{id},customer:{name},property:{address:'High Road'}})
const rows=[row('id-1','Alex Example'),row('id-2','Álex')]
const refs=new Map([['id-1',{invoice:'ABC-123',quotes:['Q-900']}]])

test('exact names rank first, multi-field queries expose match reasons and unlinked records stay hidden',()=>{
 assert.equal(findJobs(rows,refs,'alex')[0].record.job.id,'id-2')
 assert.equal(findJobs(rows,refs,'abc-12 High')[0].reason,'Address · Invoice ABC-123')
 assert.equal(findJobs(rows,refs,'q-90')[0].record.job.id,'id-1')
 assert.equal(findJobs(rows.slice(1),refs,'ABC-123').length,0)
 assert.equal(findJobs(rows,refs,'id-2')[0].reason,'Job id-2')
})
test('a full customer match is not attributed to an incidental invoice token',()=>{
 assert.equal(findJobs([row('j','Trial fixture')],new Map([['j',{invoice:'TRIAL-001',quotes:[]}]]),'Trial fixture')[0].reason,'Customer')
})
