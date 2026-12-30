import test from 'node:test'
import assert from 'node:assert/strict'
import { zilBitti, yenidenZil, bekleyenGonderim, betikIsDurumu, seciliSifirDestekli, betikPaketYap, istekGonder, istekYap, mesajGonder, mesajIstegi, wolGonder } from '../src/tahta/betikOkul.js'
import { kilitIsDurumu } from '../src/tahta/betik.js'
import { anahtarUret } from '../src/tahta/imza.js'

const x = { tahta: 't-1', paket: 4, tahtaPaket: 2, sonuc: 'tamam', ozet: 'ayarlar', zaman: 5 }
const g = { o: { surum: 5, zaman: 10, yazi: 'yer imi' }, 'o--t-1': { surum: 2, zaman: 9, yazi: 'eski' }, 'o--t-2': { surum: 9, zaman: 99, yazi: 'başka' } }
const D = (ek) => { const d = betikIsDurumu(x, { gonderim: g, okul: 'o', simdi: 1000, ...ek }); return d && [d.tur, d.yuzde] }

test('kilitsiz: gönderilen iş bekliyor, uygulanıyor, bitti', () => {
  assert.deepEqual(bekleyenGonderim(g, 'o', x), { yazi: 'yer imi', zaman: 10 })
  assert.deepEqual(D({ acik: false }), ['bekliyor', null])
  assert.deepEqual(D({ acik: true }), ['suruyor', null])
  assert.deepEqual(D({ acik: true, canli: { suruyor: true, yuzde: 45, paket: 4, tahtaPaket: 2 } }), ['suruyor', 45])
  assert.deepEqual(D({ acik: true, canli: { suruyor: false, yuzde: null, paket: 5, tahtaPaket: 2 } }), ['tamam', null])
  assert.equal(betikIsDurumu({ ...x, paket: 5, sonuc: 'hata' }, { gonderim: g, okul: 'o', acik: true }).tur, 'hata')
  assert.equal(betikIsDurumu({ ...x, zaman: null }, { gonderim: {}, okul: 'o', acik: true }), null)
})
test('kilitsiz: zaten kurulu sürüm beklenmez, başka işi de varsa beklenir (v2.68.1)', () => {
  const b = (betik, yazi) => !!bekleyenGonderim({ o: { surum: 9, zaman: 1, yazi } }, 'o', { ...x, betik })
  assert.equal(b('2.22.0', 'betik v2.22.0'), false); assert.equal(b('2.21.0', 'betik v2.22.0'), true)
  assert.equal(b('2.22.0', 'betik v2.22.0 · yer imleri'), true); assert.equal(b('?', 'betik v2.22.0'), true)
})
test('kaybolan zil yeniden çalınır: açık ve boştaki tahtada, en çok 5 kez (v2.70)', () => {
  const b = { zaman: 1000, yazi: 'x' }, is = { suruyor: false }, t = 1000 + 30000
  assert.ok(yenidenZil(undefined, b, is, t)); assert.ok(!yenidenZil(undefined, b, is, 5000)); assert.ok(!yenidenZil(undefined, b, { suruyor: true }, t)); assert.ok(!yenidenZil(undefined, null, is, t))
  assert.ok(!yenidenZil({ zaman: 1000, son: t - 10000, adet: 1 }, b, is, t)); assert.ok(yenidenZil({ zaman: 1000, son: t - 60000, adet: 4 }, b, is, t)); assert.ok(!yenidenZil({ zaman: 1000, son: 0, adet: 5 }, b, is, t + 1e6)); assert.ok(yenidenZil({ zaman: 500, son: t, adet: 5 }, b, is, t))
  assert.ok(zilBitti({ zaman: 1000, son: 0, adet: 5 }, b, 70000)); assert.ok(!zilBitti({ zaman: 1000, son: 0, adet: 4 }, b, 70000)); assert.ok(!zilBitti(undefined, b))
})
test('kilitsiz: yarıda kalan iş sonsuza kadar "uygulanıyor" görünmez (v2.68)', () => {
  const bos = { suruyor: false, yuzde: null, paket: 4, tahtaPaket: 2 }, gec = { simdi: 10 + 600001 }
  assert.deepEqual(D({ acik: true, canli: bos }), ['suruyor', null])
  assert.deepEqual(D({ acik: true, canli: bos, ...gec }), ['suruyor', null])
  assert.deepEqual(D({ acik: true, canli: { ...bos, zilBitti: true }, ...gec }), ['uyari', null])
  assert.deepEqual(D({ acik: true, canli: { ...bos, suruyor: true }, ...gec }), ['suruyor', null])
  assert.deepEqual(D({ acik: false, canli: bos, ...gec }), ['bekliyor', null]); assert.deepEqual(D({ acik: true, ...gec }), ['suruyor', null])
})
test('kilitli: çalışan iş yüzdesiyle, sıradaki ve biten', () => {
  const son = (sonuc, ek) => ({ son: { islem: 'sistem-guncelle', sonuc, zaman: '2026-12-29T10:00:00Z' }, bekleyen: [], ...ek })
  assert.equal(kilitIsDurumu(son('calisiyor', { yuzde: 45 }), true).baslik, 'Pardus güncellemesi uygulanıyor · %45')
  assert.match(kilitIsDurumu(son('tamam', { bekleyen: ['yer-imleri'] }), false).baslik, /kilitlenince/)
  assert.equal(kilitIsDurumu(son('tamam'), true).tur, 'tamam')
  assert.equal(kilitIsDurumu(null, true), null)
})
test('wolGonder iş durumunu okur, bozuğu atar', async () => {
  const k = anahtarUret(), dene = async (is) => (await wolGonder({ okul: 'o', tahta: 't-1', gizli: k.gizli, getir: async (u, o) => new Response(o && o.method === 'POST' ? '' : JSON.stringify({ is })) })).is
  assert.deepEqual(await dene({ suruyor: true, yuzde: 45, paket: 3, tahtaPaket: null }), { suruyor: true, yuzde: 45, paket: 3, tahtaPaket: null })
  assert.deepEqual(await dene({ suruyor: 1, yuzde: 900, paket: 'x' }), { suruyor: false, yuzde: null, paket: null, tahtaPaket: null })
  assert.equal((await dene({ suruyor: false, karanlik: true })).karanlik, true)
  assert.equal(await dene('x'), null)
})
test('betikli tahtaya mesaj: temizlenir, imzalanır, sonuç okunur', async () => {
  const k = anahtarUret(), g = JSON.parse(mesajIstegi({ okul: 'o', tahta: 't-1', metin: ' Merhaba\r\nçocuklar 👋\u0007 ' }, k.gizli).govde.replace(/^mesaj /, '')).govde
  assert.deepEqual([g.t, g.metin], ['betik-mesaj', 'Merhaba\nçocuklar 👋'])
  assert.throws(() => mesajIstegi({ okul: 'o', tahta: 't-1', metin: ' \n ' }, k.gizli), /boş/)
  const dene = (mesaj, ok = true) => mesajGonder({ okul: 'o', tahta: 't-1', metin: 'x', gizli: k.gizli, getir: async (u) => (u.includes('-yanit/') ? new Response(JSON.stringify({ mesaj })) : new Response('', { status: ok ? 200 : 500 })) })
  assert.equal(await dene('tamam'), 'tamam'); assert.equal(await dene('oturum-yok'), 'oturum-yok'); assert.equal(await dene('x'), 'yanit-yok'); assert.equal(await dene('tamam', false), 'ulasilamadi')
})
test('istek zili: karart, uyandır, durum', async () => {
  const k = anahtarUret()
  assert.throws(() => istekYap({ okul: 'o', tahta: 't-1', is: 'sil' }, k.gizli), /İstek/)
  const dene = (b, is = 'durum') => istekGonder({ okul: 'o', tahta: 't-1', is, gizli: k.gizli, getir: async (u) => new Response(u.includes('-yanit/') ? JSON.stringify(b) : '') })
  assert.deepEqual(await dene({ istek: 'tamam' }, 'karart'), { sonuc: 'tamam', durum: null })
  assert.deepEqual(await dene({ istek: 'oturum-yok' }, 'karart'), { sonuc: 'oturum-yok', durum: null })
  const uzun = 'a'.repeat(5000)   // düzenli durum yanıtı 1000 karakteri aşar
  assert.deepEqual(await dene({ istek: 'tamam', durum: { surum: uzun } }), { sonuc: 'tamam', durum: { surum: uzun, kurulu: true } })
  assert.equal((await dene('x')).sonuc, 'yanit-yok')
})
test('sıfırlama paketi yalnız tek tahtaya', async () => {
  const k = anahtarUret(), yap = (o) => betikPaketYap({ okul: 'o', surum: 1, ...o }, k.gizli)
  assert.equal(JSON.parse((await yap({ tahta: 't-1', sifirla: 'betik' })).zarf).govde.sifirla, 'betik')
  await assert.rejects(yap({ sifirla: 'betik' }), /tek tahtaya/)
  await assert.rejects(yap({ tahta: 't-1', sifirla: 'hepsi' }), /tek tahtaya/)
  assert.deepEqual(JSON.parse((await yap({ tahta: 't-1', sifirla: ['chrome', 'duzen'] })).zarf).govde.sifirla, ['chrome', 'duzen'])
  for (const s of [[], ['saat'], ['chrome', 'x']]) await assert.rejects(yap({ tahta: 't-1', sifirla: s }), /tek tahtaya/)
  assert.deepEqual(['2.19.0', '2.20.0', '?'].map(seciliSifirDestekli), [false, true, false])
})
test('meşgul tahtaya istek yeniden denenir, süre dolunca ulaşılamadı (v2.70.2)', async () => {
  const k = anahtarUret(); let n = 0
  const getir = (kac) => async (u, o) => { if (u.includes('-yanit/')) return new Response(JSON.stringify({ istek: 'tamam', durum: { durum: 'tamam' } })); n++; return new Response('', { status: n < kac ? 400 : 200 }) }
  const r = await istekGonder({ okul: 'o', tahta: 't-1', is: 'sogutma', gizli: k.gizli, getir: getir(3), araMs: 5 })
  assert.equal(r.sonuc, 'tamam'); assert.equal(n, 3)
  assert.equal((await istekGonder({ okul: 'o', tahta: 't-1', is: 'sogutma', gizli: k.gizli, getir: getir(1e9), israrMs: 40, araMs: 5 })).sonuc, 'ulasilamadi')
})
