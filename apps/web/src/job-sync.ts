import {syncImageEvidence} from './image-evidence-sync'
import {syncInvoiceTemplate} from './invoice-template-sync'
import {syncCommercial} from './commercial-sync'
import {syncDerived} from './derived-sync'
import {syncCapture} from './capture-sync'
import {syncShared} from './shared-sync'
import { replayOutbox } from '../../../packages/jobs/sync.ts'
import type { BackendConfig } from '../../../packages/jobs/supabase-transport.ts'
import { connectJobTransport } from '../../../packages/jobs/supabase-transport.ts'
import { bindWorkspace, readOutbox, recordOutboxOutcome, mergeIncomingJobs, deferOutbox } from './job-store'

// Integration entry point: call only from the future authenticated app controller.
// No automatic upload or local ownership adoption occurs on application startup.
export async function syncLocalJobs(config:BackendConfig,accessToken:string,adoptLocalData=false){
  if(!navigator.locks)throw Error('Safe cross-tab synchronisation unavailable.')
  return navigator.locks.request('sheet-set-job-sync',async()=>{
    const transport=await connectJobTransport(config,accessToken)
    if(adoptLocalData)await bindWorkspace(transport.workspace,true)
    const outcome=await replayOutbox({workspace:transport.workspace,read:readOutbox,send:transport.send,record:(id,outcome)=>recordOutboxOutcome(transport.workspace,id,outcome),defer:(id,attempts,nextAttemptAt)=>deferOutbox(transport.workspace,id,attempts,nextAttemptAt)})
    if(outcome!=='complete')return {outcome,received:0,held:0,sharedSynced:0,sharedHeld:0,evidenceSynced:0,evidenceHeld:0,evidenceAvailable:false,captureSynced:0,captureHeld:0,derivedSynced:0,derivedHeld:0,commercialSynced:0,commercialHeld:0,invoiceTemplateStatus:'not checked' as const}
    const remote=await transport.pull()
    const jobs=await mergeIncomingJobs(transport.workspace,remote)
    const shared=await syncShared(transport)
    const {verified,...evidence}=await syncImageEvidence(transport)
    return {outcome,...jobs,...shared,...evidence,...await syncCapture(transport,verified),...await syncDerived(transport,verified),...await syncCommercial(transport,verified),...await syncInvoiceTemplate(transport)}
  })
}
