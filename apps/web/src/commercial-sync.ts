import {parseCaptureHistory,validateCaptureSources} from '../../../packages/jobs/capture-history.ts'
import type {EvidenceManifest} from '../../../packages/jobs/image-evidence-sync.ts'
import {parseCommercialHistory,planCommercialSync} from '../../../packages/jobs/commercial-history.ts'
import type {CommercialState} from '../../../packages/jobs/commercial.ts'
import {parseDerivedHistory,derivedEqual} from '../../../packages/jobs/derived-history.ts'
import type {JobTransport} from '../../../packages/jobs/supabase-transport.ts'
import {readDerivedLocal,appendCommercialLocal ,retainSyncConflict} from './job-store'
export async function syncCommercial(transport:JobTransport,verified:ReadonlyMap<string,EvidenceManifest>){
 const local=await readDerivedLocal(transport.workspace),remote=await transport.pullCommercial(),derived=await transport.pullDerived()
 const jobs=new Set(local.jobs),localRows=new Map(local.commercial.map(r=>[r.id,r])),server=new Map(remote.map(r=>[r.id,r]))
 let commercialSynced=0,commercialHeld=0
 for(const jobId of new Set([...localRows.keys(),...server.keys()])){
  if(!jobs.has(jobId)||local.blocked.has(jobId)){const pending=localRows.get(jobId)??null,other=server.get(jobId)??null;if(pending&&other&&planCommercialSync(pending,other)==='hold')await retainSyncConflict(transport.workspace,'commercial',jobId,pending,other);commercialHeld++;continue}
  let current:CommercialState|null=null,other:CommercialState|null=null
  try{
   validateCaptureSources(parseCaptureHistory({kind:'roof',jobId,rows:local.roofs.filter(r=>r.jobId===jobId).sort((a,b)=>a.revision-b.revision)}),verified)
   const source=derived.find(r=>r.jobId===jobId)
   const history=parseDerivedHistory({jobId,takeoffs:local.takeoffs.filter(r=>r.jobId===jobId).sort((a,b)=>a.revision-b.revision),estimates:local.estimates.filter(r=>r.jobId===jobId).sort((a,b)=>a.revision-b.revision)},local.roofs)
   if(!source||!derivedEqual(history,parseDerivedHistory(source,local.roofs)))throw Error('Estimate history must be synchronised first.')
   current=localRows.has(jobId)?parseCommercialHistory(localRows.get(jobId),history.estimates):null
   other=server.has(jobId)?parseCommercialHistory(server.get(jobId),history.estimates):null
  }catch{if(localRows.has(jobId)&&server.has(jobId))await retainSyncConflict(transport.workspace,'commercial',jobId,localRows.get(jobId),server.get(jobId));commercialHeld++;continue}
  const action=planCommercialSync(current,other)
  if(action==='hold'){await retainSyncConflict(transport.workspace,'commercial',jobId,current,other);commercialHeld++;continue}
  if(action==='push'&&current){if(await transport.putCommercial(current,other)==='applied')commercialSynced++;else{const latest=(await transport.pullCommercial()).find(row=>row.id===jobId)??null;await retainSyncConflict(transport.workspace,'commercial',jobId,current,latest);commercialHeld++}}
  else if(action==='pull'&&other){if(await appendCommercialLocal(transport.workspace,current,other))commercialSynced++;else commercialHeld++}
  else commercialSynced++
 }
 return {commercialSynced,commercialHeld}
}
