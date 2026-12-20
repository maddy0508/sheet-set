import type {OutboxEntry} from './sync.ts'

export type JobSyncStatus={jobId:string;queued:number;retry:number;conflict:number;failed:number;held:boolean}
export function summarizeJobSync(entries:readonly OutboxEntry[],heldJobIds:readonly string[]=[]){
 const jobs=new Map<string,JobSyncStatus>()
 function find(jobId:string){
  const existing=jobs.get(jobId)
  if(existing)return existing
  const next={jobId,queued:0,retry:0,conflict:0,failed:0,held:false}
  jobs.set(jobId,next)
  return next
 }
 for(const row of entries){
  if(row.state==='applied'||row.state==='superseded')continue
  const job=find(row.mutation.job.id)
  if(row.state==='conflict')job.conflict++
  else if(row.state==='failed')job.failed++
  else if(row.attempts)job.retry++
  else job.queued++
 }
 for(const id of heldJobIds)find(id).held=true
 return jobs
}
