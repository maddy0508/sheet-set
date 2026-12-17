import { useEffect, useState } from 'react'
export function useConnection() {
  const [online, setOnline] = useState(navigator.onLine)
  const [shell, setShell] = useState(import.meta.env.PROD ? 'Preparing offline startup' : 'Offline startup unavailable in dev')
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    let active = true
    const ready = () => { if (active && navigator.serviceWorker.controller) setShell('Offline startup ready') }
    const fail = () => { if (active) setShell('Offline startup unavailable') }
    if (import.meta.env.PROD) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', ready)
        ready()
        if (!navigator.serviceWorker.controller) {
          navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').then(reg => {
            const watch = (worker: ServiceWorker | null) => {
              if (!worker) return
              const check = () => { if (worker.state === 'redundant' && !navigator.serviceWorker.controller) fail() }
              worker.addEventListener('statechange', check)
              check()
            }
            watch(reg.installing)
            reg.addEventListener('updatefound', () => watch(reg.installing))
            ready()
          }).catch(fail)
        } else if (navigator.onLine) {
          navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(() => {})
        }
      } else fail()
    }
    return () => {
      active = false
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', ready)
    }
  }, [])
  return { online, shell }
}
