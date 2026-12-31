// Panel ↔ tahta bağlantısı (yedek hat yolu) uçtan uca: sahte Piping Server + sahte tahta. Mehmet Karadeniz, 2026-2027
// Tahta tarafı tahta-kilit/app/ekran/role.js ile aynı davranır: 'baglan' gönderici başına sınırlı, oturum düşerse komut yok sayılır.
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { anahtarUret } from '../src/tahta/imza.js'
import { merhabaYap, durumYap, yanitYap, komutCoz, parcaTamamYap } from '../src/tahta/protokol.js'
import { tahtaBaglan } from '../src/tahta/baglanti.js'
import { kimlikIsteDogrula, kimlikKartiYap } from '../src/tahta/kimlik.js'

// Tahta tarafı sınırsız bağlantı kullanır; panelin kullandığı fetch tarayıcı gibi sınırlanabilir (aşağıda).
const fetch = globalThis.fetch
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))

// Piping Server özeti: aynı yolda bir alıcı (GET) ile bir gönderici (POST) buluşur; ikinci gönderici/alıcı 400 alır.
function pipingSunucu() {
  const yollar = new Map()
  const sunucu = http.createServer((req, res) => {
    const y = yollar.get(req.url) || {}; yollar.set(req.url, y)
    const bulus = () => {
      if (!y.alici || !y.gonderici) return
      const { alici, gonderici } = y; y.alici = null; y.gonderici = null
      alici.writeHead(200, { 'content-type': 'text/plain' }); alici.end(gonderici.govde)
      gonderici.res.end('[INFO] Sent successfully!\n')
    }
    if (req.method === 'GET') {
      if (y.alici) { res.writeHead(400); return res.end('alıcı var') }
      y.alici = res
      res.on('close', () => { if (y.alici === res) y.alici = null })
      return bulus()
    }
    const parca = []
    req.on('data', (p) => parca.push(p))
    req.on('end', () => {
      if (y.gonderici) { res.writeHead(400); return res.end('gönderici var') }
      const g = { res, govde: Buffer.concat(parca) }; y.gonderici = g
      res.writeHead(200); res.write('[INFO] Waiting for 1 receiver(s)...\n')   // gerçek sunucu 200'ü alıcı gelmeden döner
      res.on('close', () => { if (y.gonderici === g) y.gonderici = null })
      bulus()
    })
  })
  return new Promise((coz) => sunucu.listen(0, '127.0.0.1', () => coz({ kok: 'http://127.0.0.1:' + sunucu.address().port + '/', kapat: () => { sunucu.closeAllConnections(); sunucu.close() } })))
}

function sahteTahta({ kok, ad, panelAcik, sinirMs = 1500, durumMs = 800 }) {
  const k = anahtarUret(), peerId = 'p-' + ad, tahtaId = 'okul-' + ad
  const t = { id: tahtaId, peerId, acikAnahtar: k.acik, kilitli: true, dusur: 0, calisiyor: false, oturumlar: new Map(), sinir: new Map(), komutlar: [], parcalar: 0 }
  let dur = null, zaman = null
  const gonder = async (kime, m) => {
    for (let d = 0; d < 5; d++) {
      try { const r = await fetch(kok + 'tahta-kilit/' + kime, { method: 'POST', body: JSON.stringify({ kimden: peerId, m }) }); if (r.ok) { await r.text(); return } } catch (e) {}
      await bekle(50 + Math.random() * 150 * (d + 1))
    }
  }
  const durum = (mo) => durumYap({ tahta: tahtaId, surum: '9', kilitli: t.kilitli, ekran: true, calismaSuresi: 1, meydanOkuma: mo }, k.gizli)
  async function isle(z) {
    if (!z || typeof z.kimden !== 'string' || !z.m) return
    const { kimden, m } = z
    if (m.t === 'baglan') {
      const simdi = Date.now()
      if (simdi - (t.sinir.get(kimden) ?? -Infinity) < sinirMs) return
      t.sinir.set(kimden, simdi)
      const mo = Math.random().toString(36).slice(2)
      t.oturumlar.set(kimden, { mo, sira: 0 })
      if (t.kayipMerhaba > 0) { t.kayipMerhaba--; return }   // yanıt yolda kayboldu
      await gonder(kimden, merhabaYap({ tahta: tahtaId, surum: '9', meydanOkuma: mo, panelNonce: m.nonce }, k.gizli))
      await gonder(kimden, durum(mo))
      return
    }
    const o = t.oturumlar.get(kimden)
    if (o && m.t === 'parca') { t.parcalar++; await gonder(kimden, parcaTamamYap({ meydanOkuma: o.mo, no: m.no, ok: true }, k.gizli)); return }
    const g = o && komutCoz(m, panelAcik)
    if (!g || g.meydanOkuma !== o.mo || g.sira <= o.sira) return
    o.sira = g.sira
    if (t.dusur > 0) { t.dusur--; return }
    t.komutlar.push(g.komut)
    if (g.komut === 'kilitle') t.kilitli = true
    if (g.komut === 'ac') t.kilitli = false
    await gonder(kimden, yanitYap({ meydanOkuma: o.mo, sira: g.sira, ok: true }, k.gizli))
  }
  t.baslat = () => {
    if (t.calisiyor) return
    t.calisiyor = true
    ;(async () => {
      while (t.calisiyor) {
        dur = new AbortController()
        try {
          const r = await fetch(kok + 'tahta-kilit/' + peerId, { signal: dur.signal })
          if (r.ok) isle(JSON.parse(await r.text()))
        } catch (e) { await bekle(100) }
      }
    })()
    zaman = setInterval(() => { for (const [kimden, o] of t.oturumlar) gonder(kimden, durum(o.mo)) }, durumMs)
  }
  // Yeniden başlama gibi: dinleme durur, bütün oturumlar unutulur.
  t.durdur = () => { t.calisiyor = false; clearInterval(zaman); if (dur) dur.abort(); t.oturumlar.clear() }
  return t
}

const SURELER = { yanitMs: 1500, sessizlikMs: 3000, merhabaMs: 2500, gonderMs: 1500, baglanGonderMs: 1000, tekrar: [400, 800], bekciMs: 200, elSikisAraMs: 1700, canliTutMs: 60000 }

function izle(t, panel, kok, ek = {}) {
  const olaylar = []
  const b = tahtaBaglan(t, { gizli: panel.gizli, roleSunucu: kok, p2p: false, sureler: SURELER, olay: (o) => olaylar.push(o.tur + (o.neden ? ':' + o.neden : '')), ...ek })
  const bekleOlay = async (ad, ms = 8000, sonra = 0) => {
    const bas = Date.now()
    while (Date.now() - bas < ms) { if (olaylar.slice(sonra).includes(ad)) return true; await bekle(50) }
    throw new Error(ad + ' gelmedi: ' + olaylar.join(','))
  }
  return { b, olaylar, bekleOlay }
}

test('bağlantı (yedek hat)', async (t) => {
  const s = await pipingSunucu(), panel = anahtarUret()
  t.after(() => s.kapat())

  await t.test('tahta panelden sonra açılırsa kendiliğinden bağlanır', async () => {
    const tahta = sahteTahta({ kok: s.kok, ad: 'gec', panelAcik: panel.acik })
    const { b, bekleOlay } = izle(tahta, panel, s.kok)
    try {
      await bekleOlay('hata:ulasilamadi')
      tahta.baslat()
      await bekleOlay('baglandi')
      assert.equal((await b.komut('ac')).ok, true)
      assert.equal(tahta.kilitli, false)
    } finally { b.kapat(); tahta.durdur() }
  })

  await t.test('tahta yeniden başlarsa (oturum düşer) panel kendiliğinden yeniden bağlanır', async () => {
    const tahta = sahteTahta({ kok: s.kok, ad: 'yeniden', panelAcik: panel.acik })
    tahta.baslat()
    const { b, olaylar, bekleOlay } = izle(tahta, panel, s.kok)
    try {
      await bekleOlay('baglandi')
      tahta.durdur(); await bekle(300); tahta.baslat()
      const n = olaylar.length
      await bekleOlay('koptu', 8000, n)
      await bekleOlay('baglandi', 8000, n)
      assert.equal((await b.komut('kilitle')).ok, true)
    } finally { b.kapat(); tahta.durdur() }
  })

  await t.test('yanıtlar kaybolsa ve yeni el sıkışma tahtanın sınırına takılsa da bağlantı ölmez', async () => {
    const tahta = sahteTahta({ kok: s.kok, ad: 'kayip', panelAcik: panel.acik })
    tahta.baslat()
    const { b, bekleOlay } = izle(tahta, panel, s.kok)
    try {
      await bekleOlay('baglandi')
      tahta.dusur = 2
      const r = await Promise.allSettled([b.komut('ac'), b.komut('kilitle')])
      assert.ok(r.every((x) => x.status === 'rejected'))
      assert.equal((await b.komut('ac')).ok, true)
    } finally { b.kapat(); tahta.durdur() }
  })

  // v2.15: Tahta Ayar betiği aynı parça yolundan 'ayar-guncelle' ile gider; kilit yeniden başlamadığı için bağlantı kalır.
  await t.test('betik paketi ayar-guncelle ile gider, bağlantı baştan kurulmaz', async () => {
    const tahta = sahteTahta({ kok: s.kok, ad: 'betik', panelAcik: panel.acik })
    tahta.baslat()
    const { b, olaylar, bekleOlay } = izle(tahta, panel, s.kok)
    try {
      await bekleOlay('baglandi')
      const n = olaylar.length, ilerleme = []
      const r = await b.guncellemeGonder(new Uint8Array(300 * 1024), { govde: {}, imza: 'x' }, (x) => ilerleme.push(x), 'ayar-guncelle')
      assert.equal(r.ok, true)
      assert.deepEqual(tahta.komutlar.slice(-2), ['guncelle-basla', 'ayar-guncelle'])
      assert.equal(tahta.parcalar, 2)
      assert.equal(ilerleme.at(-1), 1)
      await bekle(300)
      assert.ok(!olaylar.slice(n).includes('koptu'))
      // Durdur: süren gönderim bir sonraki parçada biter, kurulum komutu gitmez; ardından yenisi sorunsuz gider.
      const once = tahta.komutlar.length
      await assert.rejects(b.guncellemeGonder(new Uint8Array(1300 * 1024), { govde: {}, imza: 'x' }, () => b.guncellemeDurdur()), /durduruldu/)
      assert.deepEqual(tahta.komutlar.slice(once), ['guncelle-basla'])
      const r2 = await b.guncellemeGonder(new Uint8Array(10), { govde: {}, imza: 'x' })
      assert.equal(r2.ok, true)
      assert.equal(tahta.komutlar.at(-1), 'guncelle')
      await bekleOlay('koptu', 4000, n)
    } finally { b.kapat(); tahta.durdur() }
  })

  await t.test('8 tahta aynı panel kutusuna yazarken hepsi bağlanır', async () => {
    const tahtalar = Array.from({ length: 8 }, (_, i) => sahteTahta({ kok: s.kok, ad: 'cok' + i, panelAcik: panel.acik }))
    tahtalar.forEach((x) => x.baslat())
    const izler = tahtalar.map((x, i) => izle(x, panel, s.kok, { gecikmeMs: i * 150 }))
    try {
      await Promise.all(izler.map((x) => x.bekleOlay('baglandi', 15000)))
      const r = await Promise.all(izler.map((x) => x.b.komut('ac')))
      assert.ok(r.every((x) => x.ok))
    } finally { izler.forEach((x) => x.b.kapat()); tahtalar.forEach((x) => x.durdur()) }
  })
})

// Tarayıcı aynı sunucuya en çok 6 bağlantı açar; bağlantı ancak yanıt gövdesi bitince ya da istek iptal edilince boşalır.
function tarayiciSiniri(azami = 6) {
  let acik = 0; const sira = []
  const birak = () => { acik--; const f = sira.shift(); if (f) f() }
  globalThis.fetch = async (adres, o = {}) => {
    const s = o.signal, iptal = () => Object.assign(new Error('iptal'), { name: 'AbortError' })
    if (acik >= azami) await new Promise((coz, red) => { sira.push(coz); if (s) s.addEventListener('abort', () => { const i = sira.indexOf(coz); if (i >= 0) { sira.splice(i, 1); red(iptal()) } }) })
    acik++
    let bitti = false; const bir = () => { if (!bitti) { bitti = true; birak() } }
    if (s) s.addEventListener('abort', bir)
    try { const r = await fetch(adres, o); return new Response(r.body.pipeThrough(new TransformStream({ flush: bir })), { status: r.status }) } catch (e) { bir(); throw e }
  }
  return () => { globalThis.fetch = fetch }
}
test('kapalı tahtalar bağlantıları tüketip açık tahtayı engellemez', async (t) => {
  const s = await pipingSunucu(), panel = anahtarUret(), geri = tarayiciSiniri()
  const kapali = Array.from({ length: 8 }, (_, i) => sahteTahta({ kok: s.kok, ad: 'kapali' + i, panelAcik: panel.acik }))
  const acik = sahteTahta({ kok: s.kok, ad: 'acik', panelAcik: panel.acik })
  const izler = kapali.map((x) => izle(x, panel, s.kok))
  await bekle(4000)
  acik.baslat()
  const a = izle(acik, panel, s.kok)
  t.after(() => { izler.concat(a).forEach((x) => x.b.kapat()); acik.durdur(); geri(); s.kapat() })
  await a.bekleOlay('baglandi', 15000)
  for (let i = 0; i < 5; i++) { assert.equal((await a.b.komut(i % 2 ? 'ac' : 'kilitle')).ok, true); await bekle(500) }
})

// Telefonda PeerJS sunucusu hiç yanıt vermeyebilir ya da doğrudan yol kurulamayabilir: ikisi de yedek hattı geciktirmemeli.
test('doğrudan yol takılırsa yedek hatta geçilir; sonraki bağlantı onu beklemez', async (t) => {
  const s = await pipingSunucu(), panel = anahtarUret()
  const tahta = sahteTahta({ kok: s.kok, ad: 'takili', panelAcik: panel.acik }); tahta.baslat()
  t.after(() => { tahta.durdur(); s.kapat() })
  // Sunucu isteği sonsuza kadar asılı
  const a = izle(tahta, panel, s.kok, { p2p: true, peerIste: () => new Promise(() => {}), sureler: { ...SURELER, p2pMs: 600 } })
  try { await a.bekleOlay('baglandi:sunucu', 5000) } finally { a.b.kapat() }
  // Sunucu var, doğrudan kanal açılmıyor
  let deneme = 0
  const peer = { on() {}, off() {}, connect() { deneme++; return { on() {}, close() {} } } }
  const b = izle(tahta, panel, s.kok, { p2p: true, peerIste: async () => peer, sureler: { ...SURELER, p2pMs: 600 } })
  try {
    await b.bekleOlay('baglandi:dogrudan', 8000)
    tahta.durdur(); await bekle(300); tahta.baslat()
    const n = b.olaylar.length
    await b.bekleOlay('koptu', 8000, n); await b.bekleOlay('baglandi:dogrudan', 8000, n)
    assert.equal(deneme, 1)
  } finally { b.b.kapat() }
})

// Tahta yeniden kuruldu: yeni anahtar ve bağlantı adı, aynı tahta adı. Kimlik kutusunu tahta-kilit/app/ekran/role.js gibi dinler.
function kimlikDinle({ kok, tahtaId, panelAcik, kart, gizli }) {
  const dur = new AbortController(), say = { istek: 0 }
  ;(async () => {
    while (!dur.signal.aborted) {
      try {
        const r = await fetch(kok + 'tahta-kilit/kimlik-' + tahtaId, { signal: dur.signal })
        const z = JSON.parse(await r.text()), g = z.m && z.m.t === 'kimlik-iste' && kimlikIsteDogrula(z.m.zarf, panelAcik, tahtaId)
        say.istek++
        if (g) await fetch(kok + 'tahta-kilit/' + g.kutu, { method: 'POST', body: JSON.stringify({ kimden: 'kimlik-' + tahtaId, m: { t: 'kimlik', zarf: kimlikKartiYap({ ...kart, kutu: g.kutu }, gizli) } }) })
      } catch (e) { await bekle(50) }
    }
  })()
  return { say, kapat: () => dur.abort() }
}
test('kimliği değişen tahta', async (t) => {
  const s = await pipingSunucu(), panel = anahtarUret(), y = Buffer.alloc(32, 3).toString('base64')
  t.after(() => s.kapat())
  const sur = { ...SURELER, kimlikMs: 1000 }

  await t.test('eski kayıtla ulaşılamayınca panel yeni kimlik kartını bulur', async () => {
    const yeni = sahteTahta({ kok: s.kok, ad: 'yk', panelAcik: panel.acik }), eski = { ...yeni, peerId: 'eski-okul-yk', acikAnahtar: anahtarUret().acik, yardimciAcik: y, okul: 'okul' }
    const k2 = anahtarUret()
    const d = kimlikDinle({ kok: s.kok, tahtaId: yeni.id, panelAcik: panel.acik, gizli: k2.gizli, kart: { tahtaId: yeni.id, okul: 'okul', ad: 'YK', peerId: yeni.peerId, yardimciAcik: y } })
    const kartlar = []
    const b = tahtaBaglan(eski, { gizli: panel.gizli, roleSunucu: s.kok, p2p: false, sureler: sur, olay: (o) => { if (o.tur === 'kimlik') kartlar.push(o.kart) } })
    try {
      for (let i = 0; i < 160 && !kartlar.length; i++) await bekle(50)
      assert.deepEqual([kartlar[0].peerId, kartlar[0].acikAnahtar, kartlar[0].yardimciAcik], [yeni.peerId, k2.acik, y])
    } finally { b.kapat(); d.kapat() }
  })
  await t.test('kart kayıtla aynıysa ya da başka okula aitse bildirilmez', async () => {
    const k = anahtarUret()
    for (const [id, okul] of [['okul-ayni', 'okul'], ['okul-farkli', 'baska']]) {
      const kayit = { id, okul: 'okul', peerId: 'p-' + id, acikAnahtar: id === 'okul-ayni' ? k.acik : y, yardimciAcik: y }
      const d = kimlikDinle({ kok: s.kok, tahtaId: id, panelAcik: panel.acik, gizli: k.gizli, kart: { tahtaId: id, okul, ad: 'X', peerId: 'p-' + id, yardimciAcik: y } })
      let kart = null
      const b = tahtaBaglan(kayit, { gizli: panel.gizli, roleSunucu: s.kok, p2p: false, sureler: sur, olay: (o) => { if (o.tur === 'kimlik') kart = o.kart } })
      try { for (let i = 0; i < 160 && !d.say.istek; i++) await bekle(50); await bekle(400); assert.ok(d.say.istek > 0); assert.equal(kart, null, id) } finally { b.kapat(); d.kapat() }
    }
  })
})

test('panelin yedek hat kutusu sessizce ölürse yeniden dinlenir (bilgisayar uyuyup uyandı)', async (t) => {
  const s = await pipingSunucu(), panel = anahtarUret(), tahta = sahteTahta({ kok: s.kok, ad: 'uyku', panelAcik: panel.acik })
  t.after(() => s.kapat())
  // İlk kutu dinlemesi ölü bağlantı gibi davranır: ne yanıt ne hata; yalnız iptal edilirse biter.
  const asil = globalThis.fetch
  let olu = 0
  globalThis.fetch = (u, o) => (String(u).indexOf('/panel-') >= 0 && !(o && o.method) && String(u).startsWith(s.kok) && !olu++
    ? new Promise((_, red) => { if (o && o.signal) o.signal.addEventListener('abort', () => red(new DOMException('iptal', 'AbortError'))) }) : asil(u, o))
  tahta.baslat()
  // Kapalı ikinci tahta uzun beklerken ortak kutuyu açık tutar: kutu ancak süre sınırıyla yenilenir.
  const kapali = izle(sahteTahta({ kok: s.kok, ad: 'kapali', panelAcik: panel.acik }), panel, s.kok, { sureler: { ...SURELER, gonderMs: 30000, merhabaMs: 30000, kutuMs: 1200 } })
  await bekle(100)
  const { b, bekleOlay } = izle(tahta, panel, s.kok, { sureler: { ...SURELER, kutuMs: 1200 } })
  try { await bekleOlay('baglandi', 12000); assert.ok(olu > 1) } finally { b.kapat(); kapali.b.kapat(); tahta.durdur(); globalThis.fetch = asil }
})

test('v2.87: bağlantı doğruluğu', async (t) => {
  const s = await pipingSunucu(), panel = anahtarUret()
  t.after(() => s.kapat())
  await t.test('ilk merhaba yolda kaybolursa tahta "ulaşılamıyor" yazılmaz, yeniden sorulur', async () => {
    const tahta = sahteTahta({ kok: s.kok, ad: 'kayipm', panelAcik: panel.acik })
    tahta.kayipMerhaba = 1
    tahta.baslat()
    const { b, olaylar, bekleOlay } = izle(tahta, panel, s.kok)
    try { await bekleOlay('baglandi', 9000); assert.ok(!olaylar.includes('hata:ulasilamadi')) } finally { b.kapat(); tahta.durdur() }
  })
  await t.test('sessiz kalan tahta yoklanır: kapalıysa kopar, açıksa bağlantı sürer', async () => {
    const tahta = sahteTahta({ kok: s.kok, ad: 'sessiz', panelAcik: panel.acik, durumMs: 600000 }); tahta.baslat()
    const { b, olaylar, bekleOlay } = izle(tahta, panel, s.kok, { sureler: { ...SURELER, sessizlikMs: 60000, yoklaSonraMs: { p2p: 800, role: 800 }, yoklaMs: { p2p: 700, role: 700 } } })
    try {
      await bekleOlay('baglandi'); await bekle(3500)
      assert.ok(!olaylar.includes('koptu')); assert.ok(tahta.komutlar.includes('durum'))
      const bas = Date.now(); tahta.durdur()
      await bekleOlay('koptu', 5000); assert.ok(Date.now() - bas < 3000)
    } finally { b.kapat(); tahta.durdur() }
  })
})
