/* Telegraphic offline shell. Caches the app's own static files so saved phrase boards,
   My Words and Privacy Shield open without a connection. Never caches API traffic. */
const CACHE = 'telegraphic-shell-v4'

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(CACHE)
      const html = await (await fetch('/index.html', { cache: 'no-cache' })).text()
      const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (m) => m[1])
      // cache: 'reload' bypasses the HTTP cache, so a stale or rewritten response can't be stored.
      await c.addAll(['/index.html', '/favicon.svg', ...assets].map((u) => new Request(u, { cache: 'reload' })))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return // Firebase/Gemini calls go straight to network

  if (req.mode === 'navigate') {
    // Network first so updates arrive; fall back to the cached shell offline.
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/index.html', copy))
          return res
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }

  if (!url.pathname.startsWith('/assets/') && url.pathname !== '/favicon.svg') return
  // Hashed build assets: cache first.
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req.url, { cache: 'reload' }).then((res) => {
          const isHtml = (res.headers.get('content-type') || '').includes('text/html')
          if (res.ok && !isHtml) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
