import type { CreateJobMutation, UpdateJobMutation } from './jobs.ts'
export type JobMutation = CreateJobMutation | UpdateJobMutation
export type Workspace = { origin: string; ownerId: string }
export type SyncOutcome = {kind:'applied';revision:number} | {kind:'conflict';revision:number|null} | {kind:'failed';code:string} | {kind:'retry'} | {kind:'auth'}
export type RecordedOutcome = Extract<SyncOutcome,{kind:'applied'|'conflict'|'failed'}>
export type OutboxEntry = { id:string; mutation:JobMutation; state:'pending'|'applied'|'conflict'|'failed'; outcome?:RecordedOutcome }
export function sameWorkspace(a: Workspace|null, b: Workspace) {
  return a !== null && a.origin === b.origin && a.ownerId === b.ownerId
}
export function mutationRevision(m:JobMutation) {
  return m.type === 'job.create' ? 0 : m.expectedRevision + 1
}
export interface ReplayDependencies {
  workspace: Workspace
  read:()=>Promise<{workspace:Workspace|null;entries:OutboxEntry[];baselines?:Record<string,number>}>
  send:(m:JobMutation)=>Promise<SyncOutcome>
  record:(id:string,outcome:RecordedOutcome)=>Promise<void>
}
export function retryDelay(attempt:number,random=Math.random()){return Math.floor(Math.min(300000,1000*2**Math.min(20,Math.max(0,attempt-1)))*(0.5+0.5*Math.max(0,Math.min(1,random))))}
export async function replayOutbox(deps:ReplayDependencies):Promise<'complete'|'retry'|'auth'> {
  const snapshot=await deps.read()
  if (!sameWorkspace(snapshot.workspace,deps.workspace)) throw Error('Local workspace does not match authenticated operator and project.')
  const entries=[...snapshot.entries].sort((a,b)=>a.mutation.job.id.localeCompare(b.mutation.job.id)||mutationRevision(a.mutation)-mutationRevision(b.mutation))
  let jobId:string|undefined
  let nextRevision=0
  let blocked=false
  for (const entry of entries) {
    const m=entry.mutation
    if (m.job.id!==jobId) { jobId=m.job.id;const baseline=snapshot.baselines?.[jobId];nextRevision=baseline===undefined?0:baseline+1;blocked=false }
    if (blocked) continue
    const revision=mutationRevision(m)
    if(entry.state==='applied'&&entry.id===m.id&&revision<nextRevision)continue
    if (entry.id!==m.id || revision!==nextRevision || !Number.isSafeInteger(revision) || (revision===0 ? m.type!=='job.create' : m.type!=='job.update')) {blocked=true;continue}
    if (entry.state==='applied') {nextRevision++;continue}
    if (entry.state!=='pending') {blocked=true;continue}
    let result:SyncOutcome
    try { result=await deps.send(m) } catch { return 'retry' }
    if (result.kind==='retry'||result.kind==='auth') return result.kind
    if (result.kind==='applied' && result.revision!==revision) return 'retry'
    await deps.record(entry.id,result)
    if(result.kind==='applied')nextRevision++
    else blocked=true
  }
  return 'complete'
}
