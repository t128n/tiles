// One-release migration: the pre-split app registered /tiles/sw.js with scope
// /tiles/. Returning visitors keep that worker until it is replaced. This file
// takes over that URL, drops the old caches and unregisters itself so the site
// root serves the landing page again.
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.registration.unregister()
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
      const clients = await self.clients.matchAll({ type: 'window' })
      for (const client of clients) client.navigate(client.url)
    })(),
  )
})
