import {parseInvoiceTemplate,encodeInvoiceTemplate} from './invoice-template-sync.ts'
import type {InvoiceTemplate} from './commercial-document.ts'
import {parseCommercialSnapshot} from './commercial-history.ts'
import type {CommercialState} from './commercial.ts'
import {parseDerivedSnapshot} from './derived-history.ts'
import type {DerivedHistory} from './derived-history.ts'
import {parseCaptureSnapshot} from './capture-history.ts'
import type {CaptureHistory} from './capture-history.ts'
import {parseSharedRecord,parseSharedSnapshot,recordEqual} from './shared-records.ts'
import type {SharedRecord} from './shared-records.ts'
import {parseJobSnapshot} from './incoming-jobs.ts'
import type {JobRecord} from './jobs.ts'
import type { JobMutation, SyncOutcome, Workspace } from './sync.ts'
export type BackendConfig={projectUrl:string;publishableKey:string}
export interface JobTransport {workspace:Workspace;pullInvoiceTemplate:()=>Promise<InvoiceTemplate|null>;putInvoiceTemplate:(template:InvoiceTemplate)=>Promise<void>;send:(mutation:JobMutation)=>Promise<SyncOutcome>;pull:()=>Promise<JobRecord[]>;pullCommercial:()=>Promise<CommercialState[]>;putCommercial:(history:CommercialState,expected:CommercialState|null)=>Promise<'applied'|'conflict'>;pullDerived:()=>Promise<DerivedHistory[]>;putDerived:(history:DerivedHistory,expected:DerivedHistory|null)=>Promise<'applied'|'conflict'>;pullCapture:()=>Promise<CaptureHistory[]>;putCapture:(history:CaptureHistory,expected:CaptureHistory|null)=>Promise<'applied'|'conflict'>;pullShared:()=>Promise<SharedRecord[]>;putShared:(record:SharedRecord,expected:SharedRecord|null)=>Promise<'applied'|'conflict'>}
export async function connectJobTransport(config:BackendConfig,accessToken:string,request:typeof fetch=fetch):Promise<JobTransport> {
  const url=validateBackendConfig(config)
  if(!accessToken)throw Error('Invalid backend session.')
  const headers={'apikey':config.publishableKey,'Authorization':'Bearer '+accessToken,'Content-Type':'application/json'}
  const rpc=(name:string,payload:unknown)=>request(url.origin+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(payload),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)})
  const identity=await rpc('current_sheet_set_operator',{})
  if (!identity.ok) throw Error('Operator session not verified.')
  const ownerId:unknown=await identity.json()
  if(typeof ownerId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId))throw Error('Invalid operator identity.')
  return {workspace:{origin:url.origin,ownerId},pullInvoiceTemplate:async()=>{const r=await rpc('read_invoice_template',{});if(!r.ok)throw Error('Invoice template read HTTP '+r.status);return parseInvoiceTemplate(await r.json())},putInvoiceTemplate:async template=>{const r=await rpc('put_invoice_template',{p_base64:await encodeInvoiceTemplate(template)});if(!r.ok||(await r.json())?.status!=='applied')throw Error('Invoice template write not confirmed')},pullCommercial:async()=>{const r=await rpc('read_commercial_histories',{});if(!r.ok)throw Error('Commercial sync HTTP '+r.status);return parseCommercialSnapshot(await r.json())},putCommercial:async(history,expected)=>{const r=await rpc('put_commercial_history',{p_history:history,p_expected:expected});if(!r.ok)throw Error('Commercial write HTTP '+r.status);const body=await r.json();if(body.status==='applied'||body.status==='conflict')return body.status;throw Error('Invalid commercial acknowledgement')},pullDerived:async()=>{const r=await rpc('read_derived_histories',{});if(!r.ok)throw Error('Estimate sync HTTP '+r.status);return parseDerivedSnapshot(await r.json())},putDerived:async(history,expected)=>{const r=await rpc('put_derived_history',{p_history:history,p_expected:expected});if(!r.ok)throw Error('Estimate write HTTP '+r.status);const body=await r.json();if(body.status==='applied'||body.status==='conflict')return body.status;throw Error('Invalid estimate acknowledgement')},pullCapture:async()=>{const r=await rpc('read_capture_histories',{});if(!r.ok)throw Error('Capture sync HTTP '+r.status);return parseCaptureSnapshot(await r.json())},putCapture:async(history,expected)=>{const r=await rpc('put_capture_history',{p_history:history,p_expected:expected});if(!r.ok)throw Error('Capture write HTTP '+r.status);const body=await r.json();if(body.status==='applied'||body.status==='conflict')return body.status;throw Error('Invalid capture acknowledgement')},pullShared:async()=>{const r=await rpc('read_shared_records',{});if(!r.ok)throw Error('Shared sync HTTP '+r.status);return parseSharedSnapshot(await r.json())},putShared:async(record,expected)=>{const r=await rpc('put_shared_record',{p_record:record,p_expected:expected});if(!r.ok)throw Error('Shared write HTTP '+r.status);const body=await r.json();if(body.status==='conflict')return 'conflict';if(body.status==='applied'&&recordEqual(parseSharedRecord(body.record),record))return 'applied';throw Error('Invalid shared acknowledgement')},pull:async()=>{const response=await rpc('read_job_snapshot',{});if(!response.ok)throw Error('Incoming sync HTTP '+response.status);return parseJobSnapshot(await response.json())},send:async mutation=>{
    try {
      const response=await rpc('apply_job_mutation',{p_mutation:mutation})
      if(response.status===401||response.status===403)return {kind:'auth'}
      if(!response.ok){
        if(response.status===400||response.status===409||response.status===422) {
          const body=await response.json()
          if(typeof body?.code==='string' && /^(22|23)[0-9A-Z]{3}$/.test(body.code))return {kind:'failed',code:body.code}
        }
        return {kind:'retry'}
      }
      const body=await response.json()
      const rev=body?.revision
      const validRevision=Number.isSafeInteger(rev)&&rev>=0
      if(body?.status==='applied'&&validRevision)return {kind:'applied',revision:rev}
      if(body?.status==='conflict'&&(validRevision||rev===null))return {kind:'conflict',revision:rev}
      return {kind:'retry'}
    }catch{return {kind:'retry'}}
  }}
}

export function validateBackendConfig(config:BackendConfig):URL {
  const url=new URL(config.projectUrl)
  if(url.protocol!=='https:' || !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname) || url.port || url.pathname!=='/' || url.search || url.hash || url.username || url.password || !config.publishableKey.startsWith('sb_publishable_'))throw Error('Invalid backend configuration.')
  return url
}
