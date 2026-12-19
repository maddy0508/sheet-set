// Only public GETs against the isolated trial. Never follow redirects or use local .env files.
const site='https://sheet-set-staging.vercel.app'
const backend='https://hrxvvuzssgyfvawtskjm.supabase.co'

export async function checkStaging(request=fetch){
 async function get(url,headers={}){
  const response=await request(url,{
   method:'GET',headers,credentials:'omit',redirect:'error',cache:'no-store',
   signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw Error(url+' returned HTTP '+response.status)
  return response
 }
 const html=await (await get(site+'/')).text()
 const entries=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)]
 const path=entries[0]?.[1]
 if(entries.length!==1||!/^\/assets\/index-[\w-]+\.js$/.test(path))throw Error('Unexpected staging entry script.')
 const source=await (await get(site+path)).text()
 const projects=new Set(source.match(/https:\/\/[\w-]+\.supabase\.co\b/gi))
 const keys=new Set(source.match(/sb_publishable_[\w-]+/g))
 if(projects.size!==1||!projects.has(backend)||keys.size!==1)throw Error('Unexpected staging project or key binding.')
 const settings=await (await get(backend+'/auth/v1/settings',{apikey:[...keys][0]})).json()
 if(settings.disable_signup!==true)throw Error(path+' targets staging but public signup is '+(settings.disable_signup===false?'enabled.':'unconfirmed.'))
 return path
}

if(import.meta.main){
 try{console.log(await checkStaging(),'targets staging and public signup is disabled.')}
 catch(error){console.error(error.message);process.exitCode=1}
}
