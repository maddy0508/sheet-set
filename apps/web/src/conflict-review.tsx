import {compareSnapshots} from '../../../packages/jobs/conflict-review.ts'
import type {SyncConflict} from './job-store'
import {useEffect,useState} from 'react'
import type {Workspace,OutboxEntry} from '../../../packages/jobs/sync.ts'
import {summarizeJobSync} from '../../../packages/jobs/sync-dashboard.ts'
import {acceptHeldServerJob,readSyncConflicts} from './job-store'
import type {JobRecord} from '../../../packages/jobs/jobs.ts'
type Review=Awaited<ReturnType<typeof readSyncConflicts>>
export function ConflictReview({workspace,version,busy,online,rows,outbox,onOpen,onSync,onResolved}:{workspace:Workspace;version:number;busy:boolean;online:boolean;rows:JobRecord[];outbox:OutboxEntry[];onOpen:(record:JobRecord)=>void;onSync:()=>void;onResolved:()=>void}){
 const [review,setReview]=useState<Review|null>(null),[message,setMessage]=useState(''),[working,setWorking]=useState(false)
 useEffect(()=>{let active=true;readSyncConflicts(workspace).then(v=>{if(active)setReview(v)},()=>{if(active)setMessage('Conflict history could not be opened.')});return()=>{active=false}},[workspace.origin,workspace.ownerId,version])
 const held=review?.checkpoint.held??[],history=review?.history??[]
 const byId=new Map(rows.map(row=>[row.job.id,row]))
 const activity=[...summarizeJobSync(outbox,held.map(change=>change.record.job.id)).values()]
 if(!activity.length&&!held.length&&!history.length&&!message)return null
 function reviewHeld(jobId:string){
  const detail=document.getElementById('sync-conflict-'+jobId)
  if(!(detail instanceof HTMLDetailsElement))return
  detail.open=true
  const summary=detail.querySelector('summary')
  summary?.focus({preventScroll:true});summary?.scrollIntoView({block:'start'})
 }
 return <>
 {activity.length>0&&<section className="panel detail" aria-labelledby="job-sync-queue">
  <h2 id="job-sync-queue">Sync queue</h2>
  <p>This list shows saved changes to job details. A job needing review is listed separately from other queued jobs. Roof and document sync results appear in the sync message.</p>
  <ul>{activity.map(status=>{
   const record=byId.get(status.jobId)
   const address=record?.property.address??held.find(change=>change.record.job.id===status.jobId)?.record.property.address??'Job record unavailable'
   return <li key={status.jobId} style={{overflowWrap:'anywhere'}}><article aria-label={'Sync status for '+address}>
    <h3>{address}</h3>
    {status.held||status.conflict>0?<p>Conflict needs review{status.conflict?' · '+status.conflict+' blocked '+(status.conflict===1?'change':'changes'):''}.</p>:null}
    {status.failed>0&&<p>{status.failed} rejected {status.failed===1?'change':'changes'}. Review the saved job before retrying; they are not sent again automatically.</p>}
    {status.queued>0&&<p>{status.queued} {status.queued===1?'change':'changes'} queued.</p>}
    {status.retry>0&&<p>{status.retry} {status.retry===1?'change is':'changes are'} waiting to retry.</p>}
    {status.held&&<button type="button" onClick={()=>reviewHeld(status.jobId)}>Review conflict</button>}
    {!status.held&&status.conflict>0&&<p>Sync again to check for the server version.</p>}
    {record&&<button type="button" onClick={()=>onOpen(record)}>Open job</button>}
   </article></li>
  })}</ul>
  {!online?<p role="status">Reconnect before syncing.</p>:<button type="button" onClick={onSync} disabled={busy||working}>Retry eligible changes</button>}
 </section>}
 {(held.length>0||history.length>0||!!message)&&<section className="panel" aria-label="Sync conflicts"><h2 className="panel-title">Sync conflicts</h2>{message&&<p role="status">{message}</p>}
 {held.map(change=>{
  const row=change.record,local=history.filter(h=>h.kind==='job'&&h.key===row.job.id&&h.id.startsWith('job:'+row.job.id+':'+change.cursor+':')).sort((a,b)=>a.at.localeCompare(b.at)).at(-1)?.local as JobRecord|null|undefined
  return <details key={row.job.id} id={'sync-conflict-'+row.job.id}><summary>{row.property.address} · server revision {row.job.revision}</summary>
   <h3>Local version</h3><p>{local?.customer.name} · {local?.property.address} · {local?.job.status}</p><p>{local?.job.notes||'No saved notes'}</p>
   <h3>Server version</h3><p>{row.customer.name} · {row.property.address} · {row.job.status}</p><p>{row.job.notes||'No saved notes'}</p>
   <button disabled={busy||working||!local} onClick={async()=>{if(!local||!window.confirm('Use the displayed server job? The original local version and its unacknowledged changes will be retained in conflict history.'))return;setWorking(true);setMessage('');try{await acceptHeldServerJob(workspace,row.job.id,change.cursor,local);setMessage('Server version selected. Sync again to recheck the held revision.');onResolved()}catch{setMessage('Conflict changed or cannot safely be resolved. Sync again before reviewing.')}finally{setWorking(false)}}}>Use server job version</button>
  </details>
 })}
 <details><summary>Retained conflict history ({history.length})</summary>{history.map(h=><ArchiveEntry key={h.id} entry={h}/>)}</details>
 </section>}
 </>
}

function ArchiveEntry({entry}:{entry:SyncConflict}){
 const [open,setOpen]=useState(false)
 const comparison=open&&entry.kind!=='job-resolution'?compareSnapshots(entry.local,entry.remote):null
 return <details style={{overflowWrap:'anywhere'}} onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary>{entry.kind} · {entry.key} · {entry.at}</summary>
  {comparison&&<>
   <h3>Recorded differences</h3>
   <p>These are saved snapshots. Review both versions before using measurements or recording payments. This comparison does not merge changes.</p>
   <ul>{comparison.changes.map((change,i)=><li key={i}>
    <strong>{change.path}</strong>
    <div>Local: {change.local}</div><div>Server: {change.remote}</div>
   </li>)}</ul>
   {comparison.truncated&&<p>First 25 differences shown. See both full snapshots below.</p>}
  </>}
  {open&&(['local','remote'] as const).map(side=><details key={side}>
   <summary>{side==='local'?'Local':'Server'} snapshot</summary>
   <pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(entry[side],null,2)}</pre>
  </details>)}
 </details>
}
