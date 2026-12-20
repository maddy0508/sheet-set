import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planIncomingJobs,parseJobSnapshot,planIncomingPage,parseJobPage} from './incoming-jobs.ts'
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

test('cursor advances while an unsynced edit holds a remote revision; empty next page retries held data',()=>{
 const local={...row,job:{...row.job,revision:1,notes:'local'}}
 const pending=[{id:'m',state:'pending',mutation:{job:local.job}}] as OutboxEntry[]
 const first=planIncomingPage([local],pending,{cursor:'0',held:[]},{cursor:'2',rows:[{cursor:'2',record:row}]})
 assert.equal(first.cursor,'2');assert.equal(first.held.length,1);assert.equal(first.accepted.length,0)
 const second=planIncomingPage([local],[],first,{cursor:'2',rows:[]})
 assert.equal(second.held.length,0);assert.deepEqual(second.accepted,[row])
})
test('page cursor must strictly advance independently of tied timestamps',()=>{
 const other={...row,job:{...row.job,id:'40000000-0000-4000-8000-000000000002',customerId:'20000000-0000-4000-8000-000000000002',propertyId:'30000000-0000-4000-8000-000000000002'},customer:{...row.customer,id:'20000000-0000-4000-8000-000000000002'},property:{...row.property,id:'30000000-0000-4000-8000-000000000002'}}
 const first=parseJobPage([{cursor:'9007199254740992',record:row}],'0')
 const second=parseJobPage([{cursor:'9007199254740993',record:other}],first.cursor)
 assert.equal(second.rows.length,1);assert.equal(second.cursor,'9007199254740993')
 assert.throws(()=>parseJobPage([{cursor:first.cursor,record:other}],first.cursor))
})
