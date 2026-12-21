// Öğretmen sayfası çevrimdışı önbelleği. Mehmet Karadeniz, 2026-2027
// Kapsam /ac: yalnızca öğretmen sayfasının kendi isteklerine (aynı kaynak) bakar; panoya dokunmaz.
const ONBELLEK = 'ac-v11'
const kok = self.registration.scope.replace(/ac$/, '')
const SAYFALAR = ['ac', 'ac.html', 'ac.webmanifest', 'ac-192.png'].map((f) => kok + f)

async function onYukle() {
  const c = await caches.open(ONBELLEK)
  await c.addAll(SAYFALAR)
  // Sayfanın derlenmiş JS/CSS dosyaları da ilk kurulumda alınır (sonraki açılış internetsiz çalışsın).
  const html = await (await c.match(kok + 'ac.html')).text()
  const varliklar = (html.match(/(?:src|href)="([^"]+\.(?:js|css))"/g) || []).map((x) => new URL(x.replace(/^(?:src|href)="|"$/g, ''), kok).href)
  await c.addAll(varliklar)
}
self.addEventListener('install', (e) => { e.waitUntil(onYukle().then(() => self.skipWaiting())) })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.indexOf('ac-') === 0 && x !== ONBELLEK).map((x) => caches.delete(x)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const temiz = u.origin + u.pathname
  // Önce ağ (güncel sürüm), olmazsa önbellek
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const k = r.clone(); caches.open(ONBELLEK).then((c) => c.put(temiz, k)) }
    return r
  }).catch(() => caches.match(temiz)))
})
