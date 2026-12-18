import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replayOutbox, type OutboxEntry, type SyncOutcome } from './sync.ts'
import { prepareJob, prepareJobUpdate } from './jobs.ts'
import type { CreateJobMutation, UpdateJobMutation } from './jobs.ts'
const owner = 'operator-a'
const workspace = { origin: 'https://example.supabase.co', ownerId: owner }
function create(id: string): CreateJobMutation {
  const prepared = prepareJob({customerName:'Example',address:'Example road',notes:''},{jobId:id,customerId:id+'c',propertyId:id+'p',mutationId:id+'0',createdAt:'2026-12-17T00:00:00Z'})
  if (!prepared.ok) throw Error('fixture')
  return prepared.mutation
}
function edit(record: CreateJobMutation | UpdateJobMutation, n: number): UpdateJobMutation {
  const prepared=prepareJobUpdate(record,{customerName:'Example',address:'Example road',notes:'edit '+n},'active',record.job.id+n,'2026-12-17T01:00:00Z')
  if (!prepared.ok) throw Error('fixture')
  return prepared.mutation
}
function entry(mutation: CreateJobMutation | UpdateJobMutation, state: OutboxEntry['state']='pending'): OutboxEntry {
  return {id:mutation.id,mutation,state}
}
function harness(entries: OutboxEntry[], outcomes: SyncOutcome[]) {
  const sent: string[] = []
  const writes: [string, SyncOutcome][] = []
  const deps = {
    workspace,
    read: async () => ({workspace, entries}),
    send: async (mutation: CreateJobMutation | UpdateJobMutation) => {sent.push(mutation.id);return outcomes.shift()!},
    record: async (id:string,outcome:SyncOutcome) => {writes.push([id,outcome])}
  }
  return {deps,sent,writes}
}
test('replay sorts create and edits by revision rather than random IDs or storage order', async () => {
  const first=create('a'), second=edit(first,1), third=edit(second,2)
  const h=harness([entry(third),entry(first),entry(second)],[{kind:'applied',revision:0},{kind:'applied',revision:1},{kind:'applied',revision:2}])
  await replayOutbox(h.deps)
  assert.deepEqual(h.sent,[first.id,second.id,third.id])
  assert.equal(h.writes.length,3)
})
test('conflict is retained and blocks later edits of that job, not unrelated jobs',async()=>{
  const a=create('a'), b=edit(a,1), c=create('b')
  const h=harness([entry(b),entry(c),entry(a)],[{kind:'conflict',revision:4},{kind:'applied',revision:0}])
  await replayOutbox(h.deps)
  assert.deepEqual(h.sent,[a.id,c.id])
  assert.deepEqual(h.writes[0],[a.id,{kind:'conflict',revision:4}])
})
test('existing failure or conflict blocks dependent operations across restarts',async()=>{
  const a=create('a'), b=edit(a,1), c=create('b')
  const h=harness([entry(a,'failed'),entry(b),entry(c)],[{kind:'applied',revision:0}])
  await replayOutbox(h.deps)
  assert.deepEqual(h.sent,[c.id])
})
test('uncertain network outcome leaves original mutation pending and stops replay',async()=>{
  const a=create('a'), b=create('b')
  const h=harness([entry(a),entry(b)],[{kind:'retry'}])
  await replayOutbox(h.deps)
  assert.deepEqual(h.sent,[a.id])
  assert.deepEqual(h.writes,[])
})
test('wrong account, wrong project and unbound data never transmit',async()=>{
  for(const binding of [null,{...workspace,ownerId:'other'},{...workspace,origin:'https://other.supabase.co'}]){
    const h=harness([entry(create('a'))],[])
    await assert.rejects(replayOutbox({...h.deps,read:async()=>({workspace:binding,entries:[entry(create('a'))]})}),/workspace/i)
    assert.equal(h.sent.length,0)
  }
})
test('applied acknowledgement must match the expected revision',async()=>{
  const h=harness([entry(create('a'))],[{kind:'applied',revision:7}])
  await replayOutbox(h.deps)
  assert.deepEqual(h.writes,[])
})
test('unacknowledged predecessor prevents a gap in replay',async()=>{
  const a=create('a'), b=edit(a,1), c=edit(b,2)
  const h=harness([entry(a,'applied'),entry(c)],[{kind:'applied',revision:2}])
  await replayOutbox(h.deps)
  assert.deepEqual(h.sent,[])
})

test('retry delay uses bounded half jitter',async()=>{const {retryDelay}=await import('./sync.ts');assert.equal(retryDelay(1,0),500);assert.equal(retryDelay(1,1),1000);assert.equal(retryDelay(100,1),300000)})

test('retry defers durably and respects deadline on replay',async()=>{
 const a=create('a'), e=entry(a), h=harness([e],[{kind:'retry'},{kind:'retry'}]);let now=1000
 const deps={...h.deps,now:()=>now,random:()=>0,defer:async(id:string,attempts:number,nextAttemptAt:number)=>{assert.equal(id,e.id);Object.assign(e,{attempts,nextAttemptAt})}}
 assert.equal(await replayOutbox(deps),'retry');assert.equal(e.attempts,1);assert.equal(e.nextAttemptAt,1500)
 await replayOutbox(deps);assert.equal(h.sent.length,1)
 now=1500;await replayOutbox(deps);assert.equal(e.attempts,2);assert.equal(e.nextAttemptAt,2500)
})
test('permanent failure never schedules retry',async()=>{const h=harness([entry(create('a'))],[{kind:'failed',code:'22023'}]);await replayOutbox({...h.deps,defer:async()=>{throw Error('unexpected defer')}});assert.equal(h.writes.length,1)})
