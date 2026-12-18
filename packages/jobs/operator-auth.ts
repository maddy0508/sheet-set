import { connectJobTransport, validateBackendConfig } from './supabase-transport.ts'
import type { BackendConfig } from './supabase-transport.ts'
import type { Workspace } from './sync.ts'

export type OperatorSession = {accessToken:string;expiresAt:number;workspace:Workspace}

export async function signInOperator(config:BackendConfig,email:string,password:string,request:typeof fetch=fetch):Promise<OperatorSession>{
  const url=validateBackendConfig(config)
  if(!email.trim()||!password)throw Error('Email and password are required.')
  const started=Date.now()
  const response=await request(url.origin+'/auth/v1/token?grant_type=password',{
    method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),password}),
    credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw Error('Sign-in unsuccessful.')
  const data:unknown=await response.json()
  if(!data||typeof data!=='object'||!('access_token' in data)||typeof data.access_token!=='string'||!data.access_token||!('expires_in' in data)||typeof data.expires_in!=='number'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw Error('Invalid session returned.')
  const expiresAt=started+Math.min(data.expires_in,3600)*1000-5000
  try{
    if(expiresAt<=Date.now())throw Error('Session has expired.')
    const transport=await connectJobTransport(config,data.access_token,request)
    if(expiresAt<=Date.now())throw Error('Session has expired.')
    return {accessToken:data.access_token,expiresAt,workspace:transport.workspace}
  }catch(error){
    // Auth may have issued a session even though this device cannot use it.
    await signOutOperator(config,data.access_token,request).catch(()=>{})
    throw error
  }
}

export async function signOutOperator(config:BackendConfig,accessToken:string,request:typeof fetch=fetch):Promise<void>{
  const url=validateBackendConfig(config)
  const response=await request(url.origin+'/auth/v1/logout?scope=local',{
    method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+accessToken},
    credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw Error('Server sign-out could not be confirmed.')
}
