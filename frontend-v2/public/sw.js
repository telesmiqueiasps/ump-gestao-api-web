const CACHE_NAME = 'siges-popb-v9'

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = request.url
  if (!url.startsWith('http')) return

  // Deixa HTML, JS, CSS, API, manifest e o próprio SW irem direto para a rede
  if (
    request.destination === 'document' ||
    url.includes('/api/') ||
    url.endsWith('/sw.js') ||
    url.endsWith('/manifest.webmanifest') ||
    url.endsWith('/manifest.json')
  ) {
    return
  }

  // Rede primeiro para manter tudo sempre atualizado
  event.respondWith(
    fetch(request).catch(() => caches.match(request).then((res) => res || Response.error())),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting()
  }
})
