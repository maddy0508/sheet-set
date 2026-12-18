/// <reference types="vite/client" />
import {reportFailure,clearDiagnostics} from './diagnostics'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { signInOperator, signOutOperator } from '../../../packages/jobs/operator-auth.ts'
import type { OperatorSession } from '../../../packages/jobs/operator-auth.ts'
import { OperatorAccessDenied, validateBackendConfig } from '../../../packages/jobs/supabase-transport.ts'
import type {Workspace} from '../../../packages/jobs/sync.ts'
import { sameWorkspace } from '../../../packages/jobs/sync.ts'
import { bindWorkspace, readOutbox } from './job-store'
import { syncLocalJobs } from './job-sync'
import {requestHostedOutline} from '../../../packages/jobs/hosted-outline.ts'
import type {HostedOutline} from '../../../packages/jobs/hosted-outline.ts'

export type ConnectedControls={workspace:Workspace;runRoofAi:HostedOutline;syncVersion:number;busy:boolean;message:string;sync:()=>void;signOut:()=>void}
const config={projectUrl:import.meta.env.VITE_SUPABASE_URL??'',publishableKey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY??''}
const hosted=import.meta.env.MODE==='sheetset'||Boolean(config.projectUrl||config.publishableKey)
function Locked({children}:{children:ReactNode}){
  return <main className="auth-shell"><section className="panel detail"><img className="brand-logo" src={import.meta.env.BASE_URL+'assets/sheet-set-logo.webp'} alt="Sheet Set" width={165} height={80}/>{children}</section></main>
}
export function AppAccess({render}:{render:(controls?:ConnectedControls)=>ReactNode}){
  const [localAllowed,setLocalAllowed]=useState<boolean|null>(null)
  useEffect(()=>{
    if(hosted)return
    let active=true
    readOutbox().then(s=>{if(active)setLocalAllowed(!s.workspace)},()=>{if(active)setLocalAllowed(false)})
    return ()=>{active=false}
  },[])
  if(!hosted){
    if(localAllowed===null)return <Locked><p role="status">Checking device…</p></Locked>
    if(!localAllowed)return <Locked><h1>Workspace locked</h1><p>This browser is bound to a backend. Open the connected build to sign in. If storage is unavailable, no records are loaded.</p></Locked>
    return <>{render()}</>
  }
  try{validateBackendConfig(config)}catch{return <Locked><h1>Configuration required</h1><p role="alert">The hosted backend configuration is missing or invalid. No local records have been opened.</p></Locked>}
  return <HostedAccess render={render}/>
}
function HostedAccess({render}:{render:(controls:ConnectedControls)=>ReactNode}){
  const [session,setSession]=useState<OperatorSession|null>(null)
  const [candidate,setCandidate]=useState<OperatorSession|null>(null)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [syncVersion,setSyncVersion]=useState(0)
  const [online,setOnline]=useState(navigator.onLine)
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine)
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[])
  const running=useRef(false)
  const operation=useRef(0)
  const current=session??candidate
  useEffect(()=>{
    if(!current)return
    function expire(){
      if(Date.now()<current!.expiresAt)return
      clearDiagnostics()
      operation.current++
      setSession(null);setCandidate(null);setMessage('Session expired. Sign in again. Saved device records are retained.')
    }
    const timer=window.setTimeout(expire,Math.max(0,current.expiresAt-Date.now()))
    document.addEventListener('visibilitychange',expire)
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',expire)}
  },[current])
  async function signIn(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(running.current||!navigator.onLine)return
    const form=event.currentTarget
    const values=new FormData(form)
    const email=String(values.get('email')??''), password=String(values.get('password')??'')
    form.reset()
    running.current=true;setBusy(true);setMessage('')
    try{
      const verified=await signInOperator(config,email,password)
      const local=await readOutbox()
      if(verified.expiresAt<=Date.now())throw Error('Session expired')
      if(local.workspace&&!sameWorkspace(local.workspace,verified.workspace)){
        await signOutOperator(config,verified.accessToken).catch(()=>{})
        throw Error('Workspace mismatch')
      }
      if(local.workspace)setSession(verified)
      else setCandidate(verified)
    }catch{setMessage('Sign-in not completed. Check credentials, operator provisioning and the device workspace.')}
    finally{running.current=false;setBusy(false)}
  }
  async function adopt(){
    if(!candidate||running.current)return
    const verified=candidate
    running.current=true;setBusy(true);setMessage('')
    try{
      if(verified.expiresAt<=Date.now())throw Error('Session expired')
      await bindWorkspace(verified.workspace,true)
      if(verified.expiresAt<=Date.now())throw Error('Session expired')
      setCandidate(null);setSession(verified)
    }catch{setCandidate(null);setMessage('Device could not be linked. Sign in again.')}
    finally{running.current=false;setBusy(false)}
  }
  async function signOut(){
    if(!current||running.current)return
    if(session&&!window.confirm('Sign out? Save any open edits first. Saved device records will be kept.'))return
    const token=current.accessToken
    clearDiagnostics()
    operation.current++
    setSession(null);setCandidate(null);setBusy(true);running.current=true;setMessage('')
    try{await signOutOperator(config,token);setMessage('Signed out.')}
    catch{setMessage('Device locked. Server sign-out could not be confirmed.')}
    finally{setBusy(false);running.current=false}
  }
  async function sync(){
    if(!session||running.current||!navigator.onLine||session.expiresAt<=Date.now())return
    const token=session.accessToken, generation=operation.current
    running.current=true;setBusy(true);setMessage('Synchronising queued job changes…')
    try{
      const result=await syncLocalJobs(config,token)
      if(operation.current!==generation)return
      setSyncVersion(v=>v+1)
      if(result.outcome==='auth'){reportFailure('access');setSession(null);setMessage('Session rejected. Sign in again.')}
      else if(result.outcome==='retry'){reportFailure('sync');setMessage('Sync interrupted. Pending changes retained; retry when connected.')}
      else setMessage('Job sync complete. '+result.received+' server jobs checked; '+result.held+' held for review. Settings/catalogue: '+result.sharedSynced+' checked, '+result.sharedHeld+' held for review. Image evidence: '+(result.evidenceAvailable?result.evidenceSynced+' checked, '+result.evidenceHeld+' held':'unavailable')+'. Roof/location histories: '+result.captureSynced+' checked, '+result.captureHeld+' held. Takeoff/estimate histories: '+result.derivedSynced+' checked, '+result.derivedHeld+' held. Quotes/invoices/payments: '+result.commercialSynced+' checked, '+result.commercialHeld+' held. Original invoice template: '+result.invoiceTemplateStatus+'. Reopen a job to refresh synced records. Conflicting records retained.')
    }catch(error){
      if(operation.current!==generation)return
      reportFailure(error instanceof OperatorAccessDenied?'access':'sync')
      if(error instanceof OperatorAccessDenied){
        setSession(null)
        setMessage('Session rejected. Sign in again.')
      }else setMessage('Sync unavailable. Saved changes retained.')
    }
    finally{running.current=false;setBusy(false)}
  }
  if(session)return <>{render({workspace:session.workspace,runRoofAi:async(evidence,consent)=>{if(!navigator.onLine||session.expiresAt<=Date.now()||running.current)throw Error('Connected operator session required.');running.current=true;setBusy(true);try{return await requestHostedOutline(config,session.accessToken,evidence,consent)}finally{running.current=false;setBusy(false)}},syncVersion,busy,message,sync:()=>void sync(),signOut:()=>void signOut()})}</>
  if(candidate)return <Locked><h1>Link this device</h1><p>Bind the local workspace and any existing jobs to this verified operator and project. This does not upload records. A different account or project cannot reuse this binding.</p>{message&&<p role="alert">{message}</p>}<div className="actions"><button disabled={busy} onClick={()=>void signOut()}>Cancel</button><button className="primary" disabled={busy} onClick={()=>void adopt()}>Link device</button></div></Locked>
  return <Locked><h1>Operator sign-in</h1><p>Sign in to open the connected workspace. Internet access is required after reopening or session expiry.</p>{!online&&<p role="status">Offline — reconnect to sign in. Saved device records are retained.</p>}<form onSubmit={signIn}><fieldset disabled={busy||!online}><div className="field"><label htmlFor="login-email">Email</label><input id="login-email" name="email" type="email" autoComplete="username" required/></div><div className="field"><label htmlFor="login-password">Password</label><input id="login-password" name="password" type="password" autoComplete="current-password" required/></div><div className="actions"><button className="primary" type="submit">{busy?'Please wait…':'Sign in'}</button></div></fieldset></form>{message&&<p role="status">{message}</p>}</Locked>
}
