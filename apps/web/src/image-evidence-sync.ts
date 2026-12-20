import {hasImagePermissionDeadline} from '../../../packages/jobs/image-trace.ts'
import {describeEvidence,evidenceEqual} from '../../../packages/jobs/image-evidence-sync.ts'
import type {EvidenceManifest} from '../../../packages/jobs/image-evidence-sync.ts'
import {OperatorAccessDenied,type JobTransport} from '../../../packages/jobs/supabase-transport.ts'
import {readEvidenceLocal,installEvidenceLocal} from './job-store'
export async function syncImageEvidence(transport:JobTransport){
 const verified=new Map<string,EvidenceManifest>();let evidenceSynced=0,evidenceHeld=0
 try{
  const local=await readEvidenceLocal(transport.workspace),remote=await transport.pullImageManifest()
  const l=new Map(local.records.map(r=>[r.id,r])),r=new Map(remote.map(m=>[m.id,m])),jobs=new Set(local.jobs)
  for(const id of new Set([...l.keys(),...r.keys()])){
   const record=l.get(id),server=r.get(id)
   // Deadline-bearing evidence is device-only until connected storage enforces the same restrictions.
   if(hasImagePermissionDeadline(record?.capture)||hasImagePermissionDeadline(server?.capture)){evidenceHeld++;continue}
   if(!jobs.has((record??server)!.jobId)){evidenceHeld++;continue}
   try{
    if(record){
     const metadata=await describeEvidence(record)
     if(server?!evidenceEqual(metadata,server):!await transport.putImageEvidence(record)){evidenceHeld++;continue}
     verified.set(id,metadata)
    }else if(server){
     const downloaded=await transport.pullImageEvidence(server)
     if(!await installEvidenceLocal(transport.workspace,downloaded,server)){evidenceHeld++;continue}
     verified.set(id,server)
    }
    evidenceSynced++
   }catch(error){if(error instanceof OperatorAccessDenied)throw error;evidenceHeld++}
  }
  return {verified,evidenceSynced,evidenceHeld,evidenceAvailable:true}
 }catch(error){if(error instanceof OperatorAccessDenied)throw error;return {verified,evidenceSynced,evidenceHeld,evidenceAvailable:false}}
}
