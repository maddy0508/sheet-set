import { useEffect, useRef, useState } from 'react'

export function useConnection() {
  const [online, setOnline] = useState(navigator.onLine)
  const [shell, setShell] = useState(import.meta.env.PROD ? 'Preparing offline startup' : 'Offline startup unavailable in dev')
  const [waiting, setWaiting] = useState<ServiceWorker|null>(null)
  const [restarting, setRestarting] = useState(false)
  const [updateMessage, setUpdateMessage] = useState('')
  const requested = useRef(false)
  const timer = useRef<number|undefined>(undefined)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    let active = true
    let registration:ServiceWorkerRegistration|undefined
    const watched = new Set<ServiceWorker>()
    const ready = () => { if (active && navigator.serviceWorker.controller) setShell('Offline startup ready') }
    const fail = () => { if (active) setShell('Offline startup unavailable') }
    const waitingChanged = () => {
      if(active)setWaiting(navigator.serviceWorker.controller ? registration?.waiting??null : null)
    }
    const watch = (worker:ServiceWorker|null) => {
      if(!worker||watched.has(worker))return
      watched.add(worker)
      worker.addEventListener('statechange', stateChanged)
    }
    function stateChanged(event:Event){
      const worker=event.currentTarget as ServiceWorker
      if(worker.state==='redundant'&&!navigator.serviceWorker.controller)fail()
      waitingChanged()
    }
    const found=()=>watch(registration?.installing??null)
    const check=()=>{if(active&&navigator.onLine&&registration)void registration.update().catch(()=>{})}
    const visibility=()=>{if(document.visibilityState==='visible')check()}
    const changed=()=>{
      ready();waitingChanged()
      // Only the tab that requested restart may reload. First installation or
      // an activation initiated elsewhere never reloads an editing tab.
      if(requested.current){requested.current=false;window.clearTimeout(timer.current);location.reload()}
    }
    let interval:number|undefined
    if(import.meta.env.PROD){
      if('serviceWorker' in navigator){
        navigator.serviceWorker.addEventListener('controllerchange',changed)
        ready()
        navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').then(reg=>{
          if(!active)return
          registration=reg
          reg.addEventListener('updatefound',found)
          watch(reg.installing);watch(reg.waiting)
          ready();waitingChanged();check()
        }).catch(fail)
        window.addEventListener('online',check)
        document.addEventListener('visibilitychange',visibility)
        interval=window.setInterval(check,30000)
      }else fail()
    }
    return ()=>{
      active=false
      window.removeEventListener('online',update)
      window.removeEventListener('offline',update)
      window.removeEventListener('online',check)
      document.removeEventListener('visibilitychange',visibility)
      window.clearInterval(interval)
      window.clearTimeout(timer.current)
      registration?.removeEventListener('updatefound',found)
      for(const worker of watched)worker.removeEventListener('statechange',stateChanged)
      if('serviceWorker' in navigator)navigator.serviceWorker.removeEventListener('controllerchange',changed)
    }
  },[])
  function restart(){
    if(!waiting||requested.current)return
    requested.current=true
    setRestarting(true);setUpdateMessage('')
    const channel=new MessageChannel()
    const cancel=(message:string)=>{
      requested.current=false;window.clearTimeout(timer.current);channel.port1.close()
      setRestarting(false);setUpdateMessage(message)
    }
    channel.port1.onmessage=event=>{
      if(event.data==='other-tabs')cancel('Close the other Sheet Set tabs after saving or discarding their edits, then try again.')
      else if(event.data==='accepted')channel.port1.close()
      else cancel('Update could not be started. Try again.')
    }
    timer.current=window.setTimeout(()=>cancel('Restart was not confirmed. Try again or close all Sheet Set tabs after saving.'),15000)
    try{waiting.postMessage({type:'restart-to-update'},[channel.port2])}
    catch{cancel('Update could not be started. Try again.')}
  }
  return {online,shell,updateReady:!!waiting,restarting,updateMessage,restart}
}
