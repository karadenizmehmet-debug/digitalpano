// Yedek hatta dinleyen yoksa süre beklenmez (v2.88). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { teslimEdildi } from '../src/tahta/teslim.js'
import { zilCal, wolGonder } from '../src/tahta/betikOkul.js'
import { tahtaBaglan } from '../src/tahta/baglanti.js'
import { anahtarUret } from '../src/tahta/imza.js'

// parcalar: [ms, metin]; metin null ise yanıt biter
const akis = (ac, parcalar) => new Response(new ReadableStream({ start(c) {
  ac.signal.addEventListener('abort', () => { try { c.error(new Error('iptal')) } catch (e) {} })
  for (const [ms, m] of parcalar) setTimeout(() => { try { m === null ? c.close() : c.enqueue(new TextEncoder().encode(m)) } catch (e) {} }, ms)
} }))
const W = '[INFO] Waiting for 1 receiver(s)...\n', C = '[INFO] 1 receiver(s) has/have been connected.\n'

test('dinleyen yoksa bosMs sonra false', async () => {
  const ac = new AbortController(), bas = Date.now()
  assert.equal(await teslimEdildi(akis(ac, [[0, W]]), ac, 100), false); assert.ok(Date.now() - bas < 400)
})
test('dinleyen varsa ya da süre içinde gelirse teslim beklenir', async () => {
  let ac = new AbortController(); assert.equal(await teslimEdildi(akis(ac, [[0, W + C], [250, null]]), ac, 100), true)
  ac = new AbortController(); assert.equal(await teslimEdildi(akis(ac, [[0, W], [50, '[INFO] A receiver was connected.\n'], [250, null]]), ac, 100), true)
})
test('satırlar akmıyorsa eski davranış: isteğin kendi süresi geçerli', async () => {
  const ac = new AbortController(); setTimeout(() => ac.abort(), 300)
  await assert.rejects(teslimEdildi(akis(ac, []), ac, 50))
})

function bosSunucu() {
  const istek = []
  const s = http.createServer((q, r) => { istek.push(q.method + ' ' + q.url); if (q.method === 'POST') { q.resume(); r.writeHead(200); r.write(W) } })
  return new Promise((c) => s.listen(0, '127.0.0.1', () => c({ istek, kok: 'http://127.0.0.1:' + s.address().port + '/', kapat: () => { s.closeAllConnections(); s.close() } })))
}
test('zilCal: kapalı tahta süre dolmadan false; bosMs verilmezse komut tam süresini bekler', async () => {
  const s = await bosSunucu()
  try {
    let bas = Date.now(); assert.deepEqual(await zilCal('o', ['a-111'], { kok: s.kok, sureMs: 3000, bosMs: 100 }), { 'a-111': false }); assert.ok(Date.now() - bas < 1000)
    bas = Date.now(); await zilCal('o', ['a-111'], { kok: s.kok, sureMs: 700 }); assert.ok(Date.now() - bas >= 650)
  } finally { s.kapat() }
})
test('kapalı tahta doğrudan yolun süresi ve başlama sırası beklenmeden bildirilir', async () => {
  const s = await bosSunucu(), k = anahtarUret(), bas = Date.now()
  let b
  try {
    const ms = await new Promise((c) => { b = tahtaBaglan({ id: 'o-a', peerId: 'p-a', acikAnahtar: k.acik }, { gizli: k.gizli, roleSunucu: s.kok, gecikmeMs: 3000, peerIste: () => new Promise(() => {}), olay: (o) => { if (o.tur === 'hata') c(Date.now() - bas) } }) })
    assert.ok(ms < 1500, ms + ' ms')
  } finally { b.kapat(); s.kapat() }
})
test('arka plan soruları birer birer gider, kesilince bağlantı hemen boşalır', async () => {
  const k = anahtarUret(), dur = new AbortController(); let kutu = 0, azami = 0
  const getir = (u, o) => {
    if (!u.includes('yanit')) return Promise.resolve(new Response(''))
    kutu++; azami = Math.max(azami, kutu)
    return new Promise((_, red) => o.signal.addEventListener('abort', () => { kutu--; red(new Error('iptal')) }))
  }
  const l = ['a-111', 'b-111', 'c-111'].map((tahta) => wolGonder({ okul: 'o', tahta, gizli: k.gizli, getir, sureMs: 5000, arka: dur.signal }))
  await new Promise((r) => setTimeout(r, 100)); assert.equal(azami, 1)
  const bas = Date.now(); dur.abort(); const r = await Promise.all(l)
  assert.ok(Date.now() - bas < 500); assert.equal(kutu, 0); assert.equal(azami, 1); assert.ok(r.every((x) => x.bilgi === null))
})
