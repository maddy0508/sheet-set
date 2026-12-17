import {captureKey,planCaptureSync} from '../../../packages/jobs/capture-history.ts'
import type {JobTransport} from '../../../packages/jobs/supabase-transport.ts'
import {readCaptureLocal,appendCaptureLocal} from './job-store'
export async function syncCapture(transport:JobTransport){
 const local=await readCaptureLocal(transport.workspace),remote=await transport.pullCapture()
 const l=new Map(local.rows.map(r=>[captureKey(r),r])),r=new Map(remote.map(r=>[captureKey(r),r])),blocked=new Set(local.blocked),jobs=new Set(local.jobs)
 let captureSynced=0,captureHeld=blocked.size
 for(const key of new Set([...l.keys(),...r.keys()])){
  const current=l.get(key)??null,server=r.get(key)??null
  if(blocked.has(key))continue
  if(!jobs.has((current??server)!.jobId)){captureHeld++;continue}
  const action=planCaptureSync(current,server)
  if(action==='hold'){captureHeld++;continue}
  if(action==='push'&&current){if(await transport.putCapture(current,server)==='applied')captureSynced++;else captureHeld++}
  else if(action==='pull'&&server){if(await appendCaptureLocal(transport.workspace,current,server))captureSynced++;else captureHeld++}
  else captureSynced++
 }
 return {captureSynced,captureHeld}
}
