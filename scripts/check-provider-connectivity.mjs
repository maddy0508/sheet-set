import {readFile} from 'node:fs/promises'
import {searchAddress} from '../packages/jobs/address-search.ts'
const config=Object.fromEntries((await readFile(new URL('../apps/web/.env.sheetset',import.meta.url),'utf8')).trim().split(/\r?\n/).map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)]}))
const url=config.VITE_SUPABASE_URL
const key=config.VITE_SUPABASE_PUBLISHABLE_KEY
if(url!=='https://sxilbcwzcfjodulqcury.supabase.co'||!key?.startsWith('sb_publishable_'))throw Error('Unexpected configured backend.')
const headers={apikey:key,'Content-Type':'application/json'}
const request=(target,init={})=>fetch(target,{...init,redirect:'error',signal:AbortSignal.timeout(15000)})
const probes=[
 ['Supabase anonymous roof inference denied',async()=>{const response=await request(url+'/functions/v1/roof-outline',{method:'POST',headers,body:'{}'});if(![401,403].includes(response.status))throw Error('Unexpected HTTP '+response.status);return 'HTTP '+response.status}],
 ['Supabase Auth health',async()=>{const response=await request(url+'/auth/v1/health',{headers});if(!response.ok)throw Error('HTTP '+response.status);return 'HTTP '+response.status}],
 ['Supabase anonymous operator RPC denied',async()=>{const response=await request(url+'/rest/v1/rpc/current_sheet_set_operator',{method:'POST',headers,body:'{}'});if(![401,403].includes(response.status))throw Error('Unexpected HTTP '+response.status);return 'HTTP '+response.status}],
 ['OpenFreeMap public style',async()=>{const response=await request('https://tiles.openfreemap.org/styles/liberty');if(!response.ok)throw Error('HTTP '+response.status);const style=await response.json();if(style.version!==8||!style.sources||!Array.isArray(style.layers))throw Error('Unexpected style schema');return 'version 8 style, '+style.layers.length+' layers'}],
 ['Open Land Fabric G-NAF public council address',async()=>{const result=await searchAddress('125 High Street Heathcote',async(input,init)=>{const response=await fetch(input,{...init,headers:{Origin:'https://sheet-set-preview-git-feat-jobs-3bd92f-maddys-projects-e5868662.vercel.app'}});const cors=response.headers.get('access-control-allow-origin');if(cors!=='*'&&cors!=='https://sheet-set-preview-git-feat-jobs-3bd92f-maddys-projects-e5868662.vercel.app')throw Error('Provider does not allow browser CORS');return response});if(!result.candidates.some(c=>c.qualityCode==='exact'))throw Error('No exact match for published council address');return result.candidates.length+' candidate(s) in WGS84; browser CORS allowed'}]
]
const results=await Promise.allSettled(probes.map(async ([name,run])=>{const result=await run();return name+': '+result}))
let failed=false
results.forEach((result,i)=>{if(result.status==='fulfilled')console.log('PASS '+result.value);else{failed=true;console.error('FAIL '+probes[i][0]+': '+result.reason?.message)}})
if(failed)process.exitCode=1
