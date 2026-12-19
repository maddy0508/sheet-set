import {useSyncExternalStore} from 'react'

// A closed vocabulary keeps provider payloads, addresses and exception text out of support data.
const labels={
 application:'Application error',sync:'Sync interrupted',access:'Sync access denied',
 address:'Address lookup failed',map:'Map unavailable',image:'Image save failed',
 inference:'Outline request failed',document:'Document preview failed',backup:'Backup operation failed'
}
type Code=keyof typeof labels
type Event={code:Code;id:string;at:string;online:boolean}
let events:Event[]=[]
const listeners=new Set<()=>void>()
function subscribe(fn:()=>void){
 listeners.add(fn)
 return ()=>{listeners.delete(fn)}
}
function publish(next:Event[]){
 events=next
 listeners.forEach(fn=>fn())
}
export function reportFailure(code:Code){
 if(!Object.hasOwn(labels,code)||!globalThis.crypto?.randomUUID)return
 const at=new Date().toISOString()
 // Map providers may report each missing tile separately.
 if(code==='map'&&events[0]?.code===code&&Date.parse(at)-Date.parse(events[0].at)<10000)return
 publish([{id:crypto.randomUUID(),at,online:navigator.onLine,code},...events.slice(0,29)])
}
export function clearDiagnostics(){publish([])}
export function Diagnostics(){
 const rows=useSyncExternalStore(subscribe,()=>events)
 return <section className="panel detail">
  <h2>Device diagnostics</h2>
  <p>Up to 30 recent failures in this tab. Cleared on reload or sign-out. No customer data, images or error text is included. Nothing is sent.</p>
  {rows.length===0?<p>No failures recorded in this tab.</p>:<>
   <ol>{rows.map(row=><li key={row.id} style={{overflowWrap:'anywhere'}}>
    <strong>{labels[row.code]}</strong> · {row.online?'Online':'Offline'}
    <div><time dateTime={row.at}>{row.at}</time> · {row.id}</div>
   </li>)}</ol>
   <button type="button" onClick={clearDiagnostics}>Clear diagnostics</button>
  </>}
 </section>
}
