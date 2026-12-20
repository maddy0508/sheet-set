import {createServer} from 'node:http'
import {cp,mkdtemp,readFile,rm,writeFile,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,extname,resolve,relative} from 'node:path'
import {execFileSync} from 'node:child_process'

// Two distinct, real production shell generations. Only the HTML marker changes;
// both generations use the production service worker generator and application JS.
export async function updateServer(){
 const temp=await mkdtemp(join(tmpdir(),'sheet-set-update-'))
 const roots=[join(temp,'first'),join(temp,'second')]
 const mime:Record<string,string>={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}
 let generation=0
 try{
  for(let i=0;i<2;i++){
   const dir=roots[i]!
   await cp(resolve('apps/web/dist'),dir,{recursive:true})
   const index=join(dir,'index.html')
   await writeFile(index,(await readFile(index,'utf8')).replace('</head>',`<meta name="fixture-build" content="${i+1}"></head>`))
   execFileSync(process.execPath,['scripts/generate-offline-shell.mjs',dir])
  }
  const server=createServer(async(req,res)=>{
   try{
    const root=roots[generation]!,path=new URL(req.url!,'http://localhost').pathname
    const file=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)))
    if(relative(root,file).startsWith('..')){res.writeHead(403).end();return}
    const bytes=await readFile(file)
    res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes)
   }catch{res.writeHead(404).end()}
  })
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
  const address=server.address()
  if(!address||typeof address==='string')throw Error('Test server unavailable')
  const assets=(await readdir(roots[1]!,{recursive:true,withFileTypes:true})).filter(entry=>entry.isFile()&&entry.name!=='sw.js').map(entry=>'/'+relative(roots[1]!,join(entry.parentPath,entry.name))).sort()
  return {url:`http://127.0.0.1:${address.port}/`,assets,publish:()=>{generation=1},close:async()=>{await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));await rm(temp,{recursive:true,force:true})}}
 }catch(e){await rm(temp,{recursive:true,force:true});throw e}
}
