// Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { agAciklama, agAdresi, agFarki, baslatilabilir, baslatmaPlani } from '../src/tahta/uyandir.js'
import { betikEkle } from '../src/tahta/uyandir.js'
import { gucDestekli, gucGonder, gucIstegi, wolDestekli, wolGonder, wolIstegi } from '../src/tahta/betikOkul.js'
import { anahtarUret, dogrula } from '../src/tahta/imza.js'
import { KOMUTLAR } from '../src/tahta/protokol.js'

const M = (n) => '00:09:df:91:4a:4' + n
const ag = (n, ip, wol = 'acik') => ({ mac: M(n), ip, wol })
const L = [{ id: 'a', okul: 'o' }, { id: 'b', okul: 'o' }, { id: 'c', okul: 'o' }, { id: 'x', okul: 'diger' }]
const K = { a: { mac: M(1), ag: '10.42.46.192/26', wol: 'acik' }, b: { mac: M(2), ag: '10.42.46.192/26', wol: 'acik' }, c: { mac: M(3), ag: '10.42.46.128/26', wol: 'acik' } }

test('uyandir komutu protokolde', () => assert.ok(KOMUTLAR.includes('uyandir')))
test('agAdresi', () => {
  assert.equal(agAdresi('10.42.46.244/26'), '10.42.46.192/26'); assert.equal(agAdresi('10.42.46.130/26'), '10.42.46.128/26')
  assert.equal(agAdresi('192.168.1.7/24'), '192.168.1.0/24'); assert.equal(agAdresi('255.255.255.255/32'), '255.255.255.255/32')
  for (const x of [null, '', '10.0.0.1', '10.0.0.300/24', '10.0.0.1/33', '10.0.0.1/0']) assert.equal(agAdresi(x), null)
})
test('agFarki: yalnız değişince yazılır (Firestore kotası)', () => {
  const d = (g) => ({ a: { durum: 'bağlı', ag: g } })
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.244/26'))), { a: K.a })
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.200/26')), K), {})            // aynı ağ, başka IP
  assert.deepEqual(agFarki(L, d(ag(1, null, null)), K), {})                   // açılışta ağ yok: kayıt kalır
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.244/26', null))), {})         // sonuç gelmeden yazılmaz
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.130/26')), K), { a: { ...K.a, ag: '10.42.46.128/26' } })
  assert.deepEqual(agFarki(L, d(null), K), {})                                 // eski sürüm tahta
  assert.deepEqual(agFarki(L, { a: { durum: 'ulaşılamıyor', ag: ag(5, '1.1.1.1/8') } }, K), {})
})
test('baslatilabilir: gönderen aynı okulda, aynı ağda ve bağlı olmalı', () => {
  const b = { durum: 'bağlı', ag: ag(2, '10.42.46.201/26') }
  assert.deepEqual(baslatilabilir(L[0], L, { b }, K), { gonderen: 'b', mac: M(1) })
  assert.deepEqual(baslatilabilir(L[0], L, { b: { ...b, durum: 'ulaşılamıyor' } }, K), { sebep: 'gonderen-yok' })
  assert.deepEqual(baslatilabilir(L[0], L, { x: b }, K), { sebep: 'gonderen-yok' })
  assert.deepEqual(baslatilabilir(L[0], L, { c: { durum: 'bağlı', ag: ag(3, '10.42.46.130/26') } }, K), { gonderen: 'c', digerleri: [], mac: K.a.mac, deneme: true })   // başka ağ: yine de denenir (v2.78)
  assert.deepEqual(baslatilabilir(L[0], L, { b: { durum: 'bağlı', ag: null } }, K), { sebep: 'gonderen-yok' })
  assert.deepEqual(baslatilabilir(L[0], L, { b }, {}), { sebep: 'bilinmiyor' })
  assert.deepEqual(baslatilabilir(L[0], L, { b }, { a: { ...K.a, wol: 'destek-yok' } }), { sebep: 'desteksiz' })
})
test('baslatmaPlani: gönderen başına tek komut, olmayanlar sebebiyle', () => {
  const l = [...L, { id: 'e', okul: 'o' }], k = { ...K, e: { ...K.a, mac: M(5) } }
  assert.deepEqual(baslatmaPlani([l[0], l[2], l[4]], l, { b: { durum: 'bağlı', ag: ag(2, '10.42.46.201/26') } }, k),
    { isler: [{ gonderen: 'b', idler: ['a', 'c', 'e'], macler: [M(1), k.c.mac, M(5)] }], olmayan: [], deneme: ['c'] })
  assert.deepEqual(baslatmaPlani([l[0]], l, {}, k), { isler: [], olmayan: [{ id: 'a', sebep: 'gonderen-yok' }], deneme: [] })
})

test('betikli tahta: kilitli tahtayı başlatır, kilitli de onu', () => {
  const k = { ...K, 'o--t-111': { mac: M(6), ag: K.a.ag, wol: 'acik' }, 'o--t-222': { mac: M(7), ag: K.a.ag, wol: 'acik' } }
  const e = betikEkle([{ tahta: 't-111', kimlik: 'o--t-111', okul: 'o', ad: 'B1', destekli: true, acik: true }, { tahta: 't-222', kimlik: 'o--t-222', okul: 'o', ad: 'B2', destekli: true, acik: false }], k)
  const l = [...L, ...e.liste]
  assert.equal(baslatilabilir(L[0], l, e.durumlar, k).gonderen, 'o--t-111')
  assert.equal(baslatilabilir(e.liste[1], l, e.durumlar, k).gonderen, 'o--t-111')
  assert.equal(baslatilabilir(e.liste[1], l, { ...e.durumlar, b: { durum: 'bağlı', ag: ag(2, '10.42.46.201/26') } }, k).gonderen, 'b')
  assert.deepEqual(betikEkle([{ tahta: 't-111', kimlik: 'o--t-111', okul: 'o', ad: 'B1', destekli: false, acik: true }], k).durumlar, {})
})
test('wol isteği imzalı, tek kullanımlık yanıt kutulu; yanıt denetlenir', async () => {
  assert.equal(wolDestekli('2.8.6'), false); assert.equal(wolDestekli('2.9.0'), true); assert.equal(wolDestekli('?'), false)
  const k = anahtarUret(), a = wolIstegi({ okul: 'o', tahta: 't-111', macler: [M(1)], zaman: 5 }, k.gizli)
  const g = dogrula(JSON.parse(a.govde.slice(4)), k.acik)
  assert.deepEqual(g, { t: 'betik-wol', okul: 'o', tahta: 't-111', macler: [M(1)], yanit: a.yanit, zaman: 5 }); assert.match(a.yanit, /^[0-9a-f]{32}$/)
  assert.throws(() => wolIstegi({ okul: 'o', tahta: 't-111', macler: ['x'] }, k.gizli), /MAC/)
  const getir = (cevap, posta = true) => (u, o) => o.method === 'POST' ? Promise.resolve({ ok: posta, text: async () => '' })
    : posta ? Promise.resolve({ ok: true, text: async () => JSON.stringify(cevap) }) : new Promise((r, red) => o.signal.addEventListener('abort', () => red(new Error('x'))))
  const w = (c, p) => wolGonder({ okul: 'o', tahta: 't-111', gizli: k.gizli, getir: getir(c, p) })
  assert.deepEqual(await w({ mac: M(1), ip: '10.42.46.244/26', wol: 'acik', sayi: 0 }), { teslim: true, bilgi: { mac: M(1), ip: '10.42.46.244/26', wol: 'acik', sayi: 0, depo: null }, is: null })
  assert.deepEqual(await w({ mac: 'kötü' }), { teslim: true, bilgi: null, is: null })
  assert.deepEqual(await w(null, false), { teslim: false, bilgi: null, is: null })
})

test('betikli tahtayı kapatma: imzalı istek ve sonuç', async () => {
  const k = anahtarUret(), a = gucIstegi({ okul: 'o', tahta: 't-111', islem: 'kapat', zaman: 5 }, k.gizli)
  assert.match(a.yanit, /^[0-9a-f]{32}$/)
  const g = JSON.parse(a.govde.replace(/^guc /, '')).govde
  assert.deepEqual([g.t, g.okul, g.tahta, g.islem, g.zaman, g.yanit], ['betik-guc', 'o', 't-111', 'kapat', 5, a.yanit])
  assert.throws(() => gucIstegi({ okul: 'o', tahta: 't-111', islem: 'sil' }, k.gizli), /İşlem/)
  assert.deepEqual(['2.9.2', '2.10.0', '3.0.0', '?'].map(gucDestekli), [false, true, true, false])
  const gonder = (cevap, zil = true) => gucGonder({ okul: 'o', tahta: 't-111', islem: 'kapat', gizli: k.gizli,
    getir: async (adres) => adres.includes('-yanit/') ? { ok: true, text: async () => cevap } : { ok: zil, text: async () => '' } })
  assert.equal(await gonder('{"guc":"tamam"}'), 'tamam')
  assert.equal(await gonder('{"guc":"mesgul"}'), 'mesgul')
  assert.equal(await gonder('{"guc":"baska"}'), 'yanit-yok')
  assert.equal(await gonder('bozuk'), 'yanit-yok')
  assert.equal(await gonder('{"guc":"tamam"}', false), 'ulasilamadi')
})

test('agAciklama (v2.67): açık tahta yok mu, başka ağda mı', () => {
  const l = L.map((x) => ({ ...x, ad: x.id.toUpperCase() })), k = { a: { mac: M(1), ag: '10.0.1.0/24', wol: 'acik' } }, d = (ip) => ({ durum: 'bağlı', ag: { ip } })
  assert.equal(agAciklama(l[0], l, { x: d('10.0.1.9/24') }, k), 'Bu tahtanın ağı: 10.0.1.0/24')
  assert.equal(agAciklama(l[0], l, { b: d('10.0.2.9/24'), c: d(null) }, k), 'Bu tahtanın ağı: 10.0.1.0/24. Açık tahtalar başka ağda: B (10.0.2.0/24), C (ağı bilinmiyor)')
  assert.equal(agAciklama(l[0], l, { b: d('10.0.1.9/24') }, k), null); assert.equal(agAciklama(l[1], l, {}, k), null)
})
test('başka ağdan deneme: her ağdan bir gönderen (v2.78)', () => {
  const l = ['a', 'b', 'c', 'd'].map((id) => ({ id, okul: 'o', ad: id })), d = (ip) => ({ durum: 'bağlı', ag: { ip } }), k = { a: { mac: '00:09:df:91:4a:41', ag: '192.168.0.0/21', wol: 'acik' } }
  const p = baslatmaPlani([l[0]], l, { b: d('10.0.1.5/24'), c: d('10.0.1.6/24'), d: d('10.0.2.6/24') }, k)
  assert.deepEqual(p.isler.map((x) => x.gonderen), ['b', 'd']); assert.deepEqual(p.deneme, ['a'])
  assert.deepEqual(baslatilabilir(l[0], l, { b: d('10.0.1.5/24'), d: d('192.168.1.6/21') }, k), { gonderen: 'd', mac: k.a.mac })
})
