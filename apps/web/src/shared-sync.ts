import {planRecordSync,recordKey} from '../../../packages/jobs/shared-records.ts'
import type {JobTransport} from '../../../packages/jobs/supabase-transport.ts'
import {readSharedLocal,applySharedLocal ,retainSyncConflict} from './job-store'
export async function syncShared(transport:JobTransport){
 const local=await readSharedLocal(transport.workspace),remote=await transport.pullShared()
 const l=new Map(local.rows.map(r=>[recordKey(r),r])),r=new Map(remote.map(r=>[recordKey(r),r])),b=new Map(local.bases.map(r=>[recordKey(r),r]))
 let synced=0,held=0
 for(const key of new Set([...l.keys(),...r.keys(),...b.keys()])){
  const current=l.get(key)??null,server=r.get(key)??null,base=b.get(key)??null,action=planRecordSync(current,server,base)
  if(action==='hold'){await retainSyncConflict(transport.workspace,'shared',key,current,server);held++;continue}
  if(action==='push'&&current){
   if(await transport.putShared(current,server)==='conflict'){const latest=(await transport.pullShared()).find(record=>recordKey(record)===key)??null;await retainSyncConflict(transport.workspace,'shared',key,current,latest);held++;continue}
   if(await applySharedLocal(transport.workspace,current,current,false))synced++;else held++
  }else if(server){
   if(await applySharedLocal(transport.workspace,current,server,action==='pull'))synced++;else held++
  }
 }
 return {sharedSynced:synced,sharedHeld:held}
}
