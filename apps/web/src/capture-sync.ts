import type {EvidenceManifest} from '../../../packages/jobs/image-evidence-sync.ts'
import {captureKey,planCaptureSync,validateCaptureSources} from '../../../packages/jobs/capture-history.ts'
import type {JobTransport} from '../../../packages/jobs/supabase-transport.ts'
import {readCaptureLocal,appendCaptureLocal ,retainSyncConflict} from './job-store'
export async function syncCapture(transport:JobTransport,verified:ReadonlyMap<string,EvidenceManifest>){
 const local=await readCaptureLocal(transport.workspace),remote=await transport.pullCapture()
 const l=new Map(local.rows.map(r=>[captureKey(r),r])),r=new Map(remote.map(r=>[captureKey(r),r])),blocked=new Set(local.blocked),jobs=new Set(local.jobs)
 let captureSynced=0,captureHeld=blocked.size
 for(const key of new Set([...l.keys(),...r.keys()])){
  const current=l.get(key)??null,server=r.get(key)??null
  if(blocked.has(key)){if(current&&server&&planCaptureSync(current,server)==='hold')await retainSyncConflict(transport.workspace,'capture',key,current,server);continue}
  if(!jobs.has((current??server)!.jobId)){captureHeld++;continue}
  try{if(current)validateCaptureSources(current,verified);if(server)validateCaptureSources(server,verified)}catch{if(current&&server)await retainSyncConflict(transport.workspace,'capture',key,current,server);captureHeld++;continue}
  const action=planCaptureSync(current,server)
  if(action==='hold'){await retainSyncConflict(transport.workspace,'capture',key,current,server);captureHeld++;continue}
  if(action==='push'&&current){if(await transport.putCapture(current,server)==='applied')captureSynced++;else{const latest=(await transport.pullCapture()).find(row=>captureKey(row)===key)??null;await retainSyncConflict(transport.workspace,'capture',key,current,latest);captureHeld++}}
  else if(action==='pull'&&server){if(await appendCaptureLocal(transport.workspace,current,server,verified))captureSynced++;else captureHeld++}
  else captureSynced++
 }
 return {captureSynced,captureHeld}
}
