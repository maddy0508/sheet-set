import {compareSnapshots} from '../../../packages/jobs/conflict-review.ts'
import type {SyncConflict} from './job-store'
import {useEffect,useState} from 'react'
import type {Workspace} from '../../../packages/jobs/sync.ts'
import {acceptHeldServerJob,readSyncConflicts} from './job-store'
import type {JobRecord} from '../../../packages/jobs/jobs.ts'
type Review=Awaited<ReturnType<typeof readSyncConflicts>>
export function ConflictReview({workspace,version,busy,onResolved}:{workspace:Workspace;version:number;busy:boolean;onResolved:()=>void}){
 const [review,setReview]=useState<Review|null>(null),[message,setMessage]=useState(''),[working,setWorking]=useState(false)
 useEffect(()=>{let active=true;readSyncConflicts(workspace).then(v=>{if(active)setReview(v)},()=>{if(active)setMessage('Conflict history could not be opened.')});return()=>{active=false}},[workspace.origin,workspace.ownerId,version])
 if(!review&&!message)return null
 const held=review?.checkpoint.held??[],history=review?.history??[]
 if(!held.length&&!history.length&&!message)return null
 return <section className="panel"><h2 className="panel-title">Sync conflicts</h2>{message&&<p role="status">{message}</p>}
 {held.map(change=>{
  const row=change.record,local=history.filter(h=>h.kind==='job'&&h.key===row.job.id&&h.id.startsWith('job:'+row.job.id+':'+change.cursor+':')).sort((a,b)=>a.at.localeCompare(b.at)).at(-1)?.local as JobRecord|null|undefined
  return <details key={row.job.id}><summary>{row.property.address} · server revision {row.job.revision}</summary>
   <h3>Local version</h3><p>{local?.customer.name} · {local?.property.address} · {local?.job.status}</p><p>{local?.job.notes||'No saved notes'}</p>
   <h3>Server version</h3><p>{row.customer.name} · {row.property.address} · {row.job.status}</p><p>{row.job.notes||'No saved notes'}</p>
   <button disabled={busy||working||!local} onClick={async()=>{if(!local||!window.confirm('Use the displayed server job? The original local version and its unacknowledged changes will be retained in conflict history.'))return;setWorking(true);setMessage('');try{await acceptHeldServerJob(workspace,row.job.id,change.cursor,local);setMessage('Server version selected. Sync again to recheck the held revision.');onResolved()}catch{setMessage('Conflict changed or cannot safely be resolved. Sync again before reviewing.')}finally{setWorking(false)}}}>Use server job version</button>
  </details>
 })}
 <details><summary>Retained conflict history ({history.length})</summary>{history.map(h=><ArchiveEntry key={h.id} entry={h}/>)}</details>
 </section>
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
