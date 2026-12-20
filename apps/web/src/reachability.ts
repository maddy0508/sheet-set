import {useSyncExternalStore} from 'react'

type Reachability='checking'|'online'|'offline'
const initial=():Reachability=>navigator.onLine?(import.meta.env.PROD?'checking':'online'):'offline'
const listeners=new Set<()=>void>()
let status=initial()
let current:AbortController|undefined
let retry:number|undefined

function publish(next:Reachability){
 if(next===status)return
 status=next
 for(const listener of listeners)listener()
}
function cancel(){
 current?.abort()
 current=undefined
 window.clearTimeout(retry)
 retry=undefined
}
function disconnected(){
 cancel()
 publish('offline')
}
function check(){
 if(!navigator.onLine){disconnected();return}
 if(!import.meta.env.PROD){publish('online');return}
 if(current)return
 window.clearTimeout(retry)
 retry=undefined
 const probe=new AbortController()
 current=probe
 const timeout=window.setTimeout(()=>probe.abort(),3000)
 // HEAD bypasses the offline GET cache and sends no credentials.
 // A login challenge still proves origin reachability, not backend health.
 void fetch(import.meta.env.BASE_URL+'index.html',{
  method:'HEAD',cache:'no-store',credentials:'omit',mode:'same-origin',
  redirect:'manual',referrerPolicy:'no-referrer',signal:probe.signal,
 }).then(()=>true,()=>false).then(reachable=>{
  if(current!==probe)return
  current=undefined
  publish(reachable&&navigator.onLine?'online':'offline')
  if(!reachable&&navigator.onLine&&document.visibilityState==='visible')
   retry=window.setTimeout(check,10000)
 }).finally(()=>window.clearTimeout(timeout))
}
function onVisible(){if(document.visibilityState==='visible')check()}
function subscribe(listener:()=>void){
 listeners.add(listener)
 if(listeners.size===1){
  window.addEventListener('offline',disconnected)
  window.addEventListener('online',check)
  document.addEventListener('visibilitychange',onVisible)
  check()
 }
 return()=>{
  listeners.delete(listener)
  if(!listeners.size){
   window.removeEventListener('offline',disconnected)
   window.removeEventListener('online',check)
   document.removeEventListener('visibilitychange',onVisible)
   cancel()
   status=initial()
  }
 }
}
export function useReachability(){return useSyncExternalStore(subscribe,()=>status)}
