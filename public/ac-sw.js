// Öğretmen sayfası çevrimdışı önbelleği. Yalnızca kendi dosyalarına yanıt verir, panoya dokunmaz. Mehmet Karadeniz, 2026-2027
const ONBELLEK = 'ac-v1'
const kok = self.registration.scope.replace(/ac$/, '')
const DOSYALAR = ['ac', 'ac.html', 'ac-kod.js', 'ac.webmanifest'].map((f) => kok + f)
self.addEventListener('install', (e) => { e.waitUntil(caches.open(ONBELLEK).then((c) => c.addAll(DOSYALAR)).then(() => self.skipWaiting())) })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== ONBELLEK).map((x) => caches.delete(x)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', (e) => {
  const u = e.request.url.split('#')[0].split('?')[0]
  if (e.request.method !== 'GET' || DOSYALAR.indexOf(u) < 0) return
  // Önce ağ (güncel sürüm), olmazsa önbellek
  e.respondWith(fetch(e.request).then((r) => { const k = r.clone(); caches.open(ONBELLEK).then((c) => c.put(u, k)); return r }).catch(() => caches.match(u)))
})
