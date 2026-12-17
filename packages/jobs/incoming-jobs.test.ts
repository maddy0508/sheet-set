import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planIncomingJobs,parseJobSnapshot} from './incoming-jobs.ts'
import {replayOutbox} from './sync.ts'
import type {JobRecord} from './jobs.ts'
import type {OutboxEntry} from './sync.ts'
const id='40000000-0000-4000-8000-000000000001',c='20000000-0000-4000-8000-000000000001',p='30000000-0000-4000-8000-000000000001'
const row:JobRecord={job:{id,customerId:c,propertyId:p,status:'active',revision:2,notes:'server',createdAt:'2026-12-17T00:00:00Z',activity:[]},customer:{id:c,name:'Customer'},property:{id:p,address:'Road'}}
test('new or newer server jobs merge, pending jobs are preserved',()=>{
 assert.equal(planIncomingJobs([],[],[row]).accepted.length,1)
 const local={...row,job:{...row.job,revision:1,notes:'local'}}
 assert.equal(planIncomingJobs([local],[],[row]).accepted.length,1)
 const pending=[{id:'m',state:'pending',mutation:{job:local.job}}] as OutboxEntry[]
 const r=planIncomingJobs([local],pending,[row])
 assert.equal(r.accepted.length,0);assert.equal(r.held,1)
})
test('equal revision divergence or stale server cannot overwrite local data',()=>{
 for(const local of [{...row,job:{...row.job,notes:'different'}},{...row,job:{...row.job,revision:3}}]){
  const result=planIncomingJobs([local],[],[row])
  assert.equal(result.accepted.length,0);assert.equal(result.held,1)
 }
 assert.equal(planIncomingJobs([row],[],[row]).accepted.length,1)
})
test('snapshot rejects invalid links, duplicate IDs and malformed data before local writes',()=>{
 assert.deepEqual(parseJobSnapshot([row]),[row])
 for(const bad of [[row,row],[{...row,customer:{...row.customer,id:p}}],[{...row,job:{...row.job,revision:-1}}],{},[{...row,job:{...row.job,status:'nonsense'}}]])assert.throws(()=>parseJobSnapshot(bad))
})
test('verified pull checkpoint allows editing an imported job, but not skipping a gap',async()=>{
 const workspace={origin:'https://example.supabase.co',ownerId:'operator'}
 const mutation={...row,id:'m',type:'job.update' as const,version:1 as const,expectedRevision:2,job:{...row.job,revision:3}}
 const entries:OutboxEntry[]=[{id:'m',state:'pending',mutation}]
 let sends=0
 const deps={workspace,read:async()=>({workspace,entries,baselines:{[id]:2}}),send:async()=>{sends++;return {kind:'applied' as const,revision:3}},record:async()=>{}}
 await replayOutbox(deps);assert.equal(sends,1)
 await replayOutbox({...deps,read:async()=>({workspace,entries,baselines:{[id]:1}})});assert.equal(sends,1)
})
