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
 <details><summary>Retained conflict history ({history.length})</summary>{history.map(h=><details key={h.id}><summary>{h.kind} · {h.key} · {h.at}</summary><h3>Local snapshot</h3><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(h.local,null,2)}</pre><h3>Server snapshot</h3><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(h.remote,null,2)}</pre></details>)}</details>
 </section>
}
