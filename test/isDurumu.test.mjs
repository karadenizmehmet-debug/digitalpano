import test from 'node:test'
import assert from 'node:assert/strict'
import { bekleyenGonderim, betikIsDurumu, mesajGonder, mesajIstegi, wolGonder } from '../src/tahta/betikOkul.js'
import { kilitIsDurumu } from '../src/tahta/betik.js'
import { anahtarUret } from '../src/tahta/imza.js'

const x = { tahta: 't-1', paket: 4, tahtaPaket: 2, sonuc: 'tamam', ozet: 'ayarlar', zaman: 5 }
const g = { o: { surum: 5, zaman: 10, yazi: 'yer imi' }, 'o--t-1': { surum: 2, zaman: 9, yazi: 'eski' }, 'o--t-2': { surum: 9, zaman: 99, yazi: 'başka' } }
const D = (ek) => { const d = betikIsDurumu(x, { gonderim: g, okul: 'o', ...ek }); return d && [d.tur, d.yuzde] }

test('kilitsiz: gönderilen iş bekliyor, uygulanıyor, bitti', () => {
  assert.deepEqual(bekleyenGonderim(g, 'o', x), { yazi: 'yer imi', zaman: 10 })
  assert.deepEqual(D({ acik: false }), ['bekliyor', null])
  assert.deepEqual(D({ acik: true }), ['suruyor', null])
  assert.deepEqual(D({ acik: true, canli: { suruyor: true, yuzde: 45, paket: 4, tahtaPaket: 2 } }), ['suruyor', 45])
  assert.deepEqual(D({ acik: true, canli: { suruyor: false, yuzde: null, paket: 5, tahtaPaket: 2 } }), ['tamam', null])
  assert.equal(betikIsDurumu({ ...x, paket: 5, sonuc: 'hata' }, { gonderim: g, okul: 'o', acik: true }).tur, 'hata')
  assert.equal(betikIsDurumu({ ...x, zaman: null }, { gonderim: {}, okul: 'o', acik: true }), null)
})
test('kilitli: çalışan iş yüzdesiyle, sıradaki ve biten', () => {
  const son = (sonuc, ek) => ({ son: { islem: 'sistem-guncelle', sonuc, zaman: '2026-12-29T10:00:00Z' }, bekleyen: [], ...ek })
  assert.equal(kilitIsDurumu(son('calisiyor', { yuzde: 45 }), true).baslik, 'Sistem güncellemesi uygulanıyor · %45')
  assert.match(kilitIsDurumu(son('tamam', { bekleyen: ['yer-imleri'] }), false).baslik, /kilitlenince/)
  assert.equal(kilitIsDurumu(son('tamam'), true).tur, 'tamam')
  assert.equal(kilitIsDurumu(null, true), null)
})
test('wolGonder iş durumunu okur, bozuğu atar', async () => {
  const k = anahtarUret(), dene = async (is) => (await wolGonder({ okul: 'o', tahta: 't-1', gizli: k.gizli, getir: async (u, o) => new Response(o && o.method === 'POST' ? '' : JSON.stringify({ is })) })).is
  assert.deepEqual(await dene({ suruyor: true, yuzde: 45, paket: 3, tahtaPaket: null }), { suruyor: true, yuzde: 45, paket: 3, tahtaPaket: null })
  assert.deepEqual(await dene({ suruyor: 1, yuzde: 900, paket: 'x' }), { suruyor: false, yuzde: null, paket: null, tahtaPaket: null })
  assert.equal(await dene('x'), null)
})
test('betikli tahtaya mesaj: temizlenir, imzalanır, sonuç okunur', async () => {
  const k = anahtarUret(), g = JSON.parse(mesajIstegi({ okul: 'o', tahta: 't-1', metin: ' Merhaba\r\nçocuklar 👋\u0007 ' }, k.gizli).govde.replace(/^mesaj /, '')).govde
  assert.deepEqual([g.t, g.metin], ['betik-mesaj', 'Merhaba\nçocuklar 👋'])
  assert.throws(() => mesajIstegi({ okul: 'o', tahta: 't-1', metin: ' \n ' }, k.gizli), /boş/)
  const dene = (mesaj, ok = true) => mesajGonder({ okul: 'o', tahta: 't-1', metin: 'x', gizli: k.gizli, getir: async (u) => (u.includes('-yanit/') ? new Response(JSON.stringify({ mesaj })) : new Response('', { status: ok ? 200 : 500 })) })
  assert.equal(await dene('tamam'), 'tamam'); assert.equal(await dene('oturum-yok'), 'oturum-yok'); assert.equal(await dene('x'), 'yanit-yok'); assert.equal(await dene('tamam', false), 'ulasilamadi')
})
