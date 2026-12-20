import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../apps/web/dist/', import.meta.url))
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = await Promise.all(entries.map(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]))
  return files.flat()
}
const files = (await walk(dist)).filter(path => !path.endsWith('/sw.js')).sort()
const hash = createHash('sha256')
for (const file of files) { hash.update(relative(dist, file)); hash.update(await readFile(file)) }
const version = hash.digest('hex').slice(0, 24)
const paths = files.map(file => relative(dist, file).split('/').map(encodeURIComponent).join('/'))
if (!paths.includes('index.html')) throw new Error('Missing built index.html')
const worker = `
const prefix = 'sheet-set-shell:' + self.registration.scope + ':'
const cacheName = prefix + ${JSON.stringify(version)}
const shell = new URL('index.html', self.registration.scope).href
const urls = new Set(${JSON.stringify(paths)}.map(path => new URL(path, self.registration.scope).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...urls])))
})
// Do not activate over a second app tab: it may contain unsaved work.
self.addEventListener('message', event => {
  if (event.data?.type !== 'restart-to-update' || !event.ports[0] || !event.source?.id) return
  const reply = event.ports[0]
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const scope = self.registration.scope
    if (clients.some(client => client.id !== event.source.id && client.url.startsWith(scope))) {
      reply.postMessage('other-tabs')
      return
    }
    reply.postMessage('accepted')
    await self.skipWaiting()
  })().catch(() => reply.postMessage('failed')))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  const root = new URL(self.registration.scope)
  const navigation = event.request.mode === 'navigate' && url.origin === root.origin &&
    (url.pathname === root.pathname || url.pathname === new URL(shell).pathname)
  if (!navigation && !urls.has(url.href)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const response = await cache.match(navigation ? shell : url.href)
    return response || fetch(event.request)
  })())
})
`
await writeFile(join(dist, 'sw.js'), worker)
console.log('Offline shell generated:', paths.length, 'static build assets')
