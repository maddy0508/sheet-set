import type {EvidenceManifest} from '../../../packages/jobs/image-evidence-sync.ts'
import {parseDerivedHistory,planDerivedSync} from '../../../packages/jobs/derived-history.ts'
import type {DerivedHistory} from '../../../packages/jobs/derived-history.ts'
import {parseCaptureHistory,captureEqual,validateCaptureSources} from '../../../packages/jobs/capture-history.ts'
import type {JobTransport} from '../../../packages/jobs/supabase-transport.ts'
import {readDerivedLocal,appendDerivedLocal ,retainSyncConflict} from './job-store'
export async function syncDerived(transport:JobTransport,verified:ReadonlyMap<string,EvidenceManifest>){
 const local=await readDerivedLocal(transport.workspace),remote=await transport.pullDerived(),capture=await transport.pullCapture()
 const jobs=new Set(local.jobs),server=new Map(remote.map(r=>[r.jobId,r]))
 let derivedSynced=0,derivedHeld=0
 const ids=new Set([...local.takeoffs.map(r=>r.jobId),...local.estimates.map(r=>r.jobId),...server.keys()])
 for(const jobId of ids){
  const ts=local.takeoffs.filter(r=>r.jobId===jobId).sort((a,b)=>a.revision-b.revision),es=local.estimates.filter(r=>r.jobId===jobId).sort((a,b)=>a.revision-b.revision),roofs=local.roofs.filter(r=>r.jobId===jobId).sort((a,b)=>a.revision-b.revision)
  if(!jobs.has(jobId)||local.blocked.has(jobId)){const pending=ts.length||es.length?{jobId,takeoffs:ts,estimates:es}:null,other=server.get(jobId)??null;if(pending&&other&&planDerivedSync(pending,other)==='hold')await retainSyncConflict(transport.workspace,'derived',jobId,pending,other);derivedHeld++;continue}
  let current:DerivedHistory|null=null,other:DerivedHistory|null=null
  try{
   const source=capture.find(r=>r.jobId===jobId&&r.kind==='roof')
   if(!source||!captureEqual(parseCaptureHistory({kind:'roof',jobId,rows:roofs}),source))throw Error('Roof must be synchronised first.')
   validateCaptureSources(source,verified)
   current=ts.length||es.length?parseDerivedHistory({jobId,takeoffs:ts,estimates:es},roofs):null
   other=server.has(jobId)?parseDerivedHistory(server.get(jobId),roofs):null
  }catch{if((ts.length||es.length)&&server.has(jobId))await retainSyncConflict(transport.workspace,'derived',jobId,{jobId,takeoffs:ts,estimates:es},server.get(jobId));derivedHeld++;continue}
  const action=planDerivedSync(current,other)
  if(action==='hold'){await retainSyncConflict(transport.workspace,'derived',jobId,current,other);derivedHeld++;continue}
  if(action==='push'&&current){if(await transport.putDerived(current,other)==='applied')derivedSynced++;else{const latest=(await transport.pullDerived()).find(row=>row.jobId===jobId)??null;await retainSyncConflict(transport.workspace,'derived',jobId,current,latest);derivedHeld++}}
  else if(action==='pull'&&other){if(await appendDerivedLocal(transport.workspace,current,other))derivedSynced++;else derivedHeld++}
  else derivedSynced++
 }
 return {derivedSynced,derivedHeld}
}
