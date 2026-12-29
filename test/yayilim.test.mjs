// Tahta ayarları yayılımı: deneme tahtası kapısı, sırayla gönderim, ilk hatada durma (v2.16). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { SISTEM_BEKLEME_MS, yeniYayilim, yayilimHal, yayilimSiradaki, yayilimGonderiyor, yayilimYanit, yayilimKoptu, yayilimDurum, yayilimOzet, hepsineGonder, kalanlarlaSurdur, denemeAdayi, SONUC_BEKLEME_MS, YAYILIM_KOMUT } from '../src/tahta/yayilim.js'

const tahta = (o = {}) => ({ durum: 'bağlı', surum: '1.0.24', kilitli: true, betik: { surum: '2.2.0', yol: 'panel', son: { islem: 'uygula', sonuc: 'tamam', zaman: '2026-12-10T08:00:00+0000' }, bekleyen: [] }, ...o })
const ids = ['a', 'b', 'c', 'd']
const durumlar = () => ({ a: tahta(), b: tahta(), c: tahta(), d: tahta() })
const bitir = (d, islem, sonuc, zaman) => ({ ...d, betik: { ...d.betik, son: { islem, sonuc, zaman }, bekleyen: [] } })

test('deneme tahtası başa alınır, listede olmayan deneme reddedilir', () => {
  const is = yeniYayilim({ tur: 'uygula', veri: {}, okul: 'o', deneme: 'c', ids })
  assert.deepEqual(is.ids, ['c', 'a', 'b', 'd'])
  assert.equal(is.asama, 'deneme')
  assert.throws(() => yeniYayilim({ tur: 'uygula', okul: 'o', deneme: 'x', ids }))
  assert.throws(() => yeniYayilim({ tur: 'sifirla', okul: 'o', deneme: 'a', ids }))
  assert.deepEqual(YAYILIM_KOMUT, { uygula: 'ayar-uygula', 'yer-imleri': 'ayar-yer-imleri', paket: 'ayar-guncelle', sistem: 'ayar-sistem-guncelle', masaustu: 'ayar-masaustu' })
})

test('deneme bitmeden öteki tahtalara gitmez; kuyruğa alınan iş durumdan sonuçlanır', () => {
  let D = durumlar()
  let is = yeniYayilim({ tur: 'uygula', veri: {}, okul: 'o', deneme: 'b', ids })
  assert.equal(yayilimSiradaki(is, D), 'b')
  const once = D.b
  is = yayilimGonderiyor(is, 'b')
  assert.equal(yayilimSiradaki(is, D), null, 'aynı anda tek iş')
  is = yayilimYanit(is, 'b', { ok: true, veri: { sonuc: 'bekliyor', bekleyen: ['uygula'] } }, once, 1000)
  assert.equal(yayilimHal('b', D.b, is), 'bekleniyor')
  assert.equal(yayilimSiradaki(is, D), null, 'sonuç gelmeden sıradaki yok')
  // Eski son iş hâlâ görünüyor: sonuç sayılmaz.
  assert.equal(yayilimDurum(is, D, 2000), is)
  // Çalışıyor.
  D = { ...D, b: bitir(D.b, 'uygula', 'calisiyor', '2026-12-11T10:00:00+0000') }
  assert.equal(yayilimHal('b', D.b, yayilimDurum(is, D, 3000)), 'bekleniyor')
  D = { ...D, b: bitir(D.b, 'uygula', 'tamam', '2026-12-11T10:00:40+0000') }
  is = yayilimDurum(is, D, 4000)
  assert.equal(is.sonuc.b, 'tamam')
  assert.equal(is.asama, 'hazir')
  assert.equal(yayilimSiradaki(is, D), null, 'Hepsine gönder basılmadan gitmez')
  is = hepsineGonder(is)
  assert.equal(is.asama, 'hepsi')
  assert.equal(yayilimSiradaki(is, D), 'a')
})

test('hepsi aşamasında ilk hata yayılımı durdurur; kalanlar gönderilmez', () => {
  const D = durumlar()
  let is = hepsineGonder(yayilimDurum(yayilimYanit(yayilimGonderiyor(yeniYayilim({ tur: 'uygula', veri: {}, okul: 'o', deneme: 'a', ids }), 'a'), 'a', { ok: true, veri: { sonuc: 'bekliyor' } }, D.a, 0), { ...D, a: bitir(D.a, 'uygula', 'tamam', 'yeni') }, 1))
  assert.equal(yayilimSiradaki(is, D), 'b')
  is = yayilimYanit(yayilimGonderiyor(is, 'b'), 'b', { ok: false, veri: { hata: 'mesgul' } }, D.b, 2)
  assert.equal(is.asama, 'durdu')
  assert.equal(is.hata.id, 'b')
  assert.match(is.hata.yazi, /başka bir ayar işi/)
  assert.equal(yayilimSiradaki(is, D), null, 'durunca c ve d gönderilmez')
  const o = yayilimOzet(is, D)
  assert.equal(o.hata, 1); assert.equal(o.gonderilmedi, 2); assert.equal(o.bitti, false)
  // Kullanıcı açıkça sürdürürse hatalı tahta atlanır, kalanlar sırayla.
  is = kalanlarlaSurdur(is)
  assert.equal(is.asama, 'hepsi')
  assert.equal(yayilimSiradaki(is, D), 'c')
})

test('deneme hatası: Hepsine gönder açılmaz, sürdürülemez', () => {
  const D = durumlar()
  let is = yayilimGonderiyor(yeniYayilim({ tur: 'uygula', veri: {}, okul: 'o', deneme: 'a', ids }), 'a')
  is = yayilimYanit(is, 'a', { ok: true, veri: { sonuc: 'bekliyor' } }, D.a, 0)
  is = yayilimDurum(is, { ...D, a: bitir(D.a, 'uygula', 'hata', 'yeni') }, 1)
  assert.equal(is.asama, 'durdu')
  assert.equal(hepsineGonder(is), is)
  assert.equal(kalanlarlaSurdur(is), is)
  assert.equal(yayilimSiradaki(is, D), null)
})

test('betik uyarıyla biterse başarı sayılır ama not düşülür; sonuç gelmezse süre aşımı hata', () => {
  const D = durumlar()
  let is = yayilimYanit(yayilimGonderiyor(yeniYayilim({ tur: 'yer-imleri', veri: { liste: [] }, okul: 'o', deneme: 'a', ids }), 'a'), 'a', { ok: true, veri: { sonuc: 'bekliyor' } }, D.a, 0)
  const u = yayilimDurum(is, { ...D, a: bitir(D.a, 'yer-imleri', 'uyari', 'z1') }, 1)
  assert.equal(u.sonuc.a, 'uyari'); assert.equal(u.asama, 'hazir'); assert.ok(u.uyarilar.a)
  // Başka bir işin sonucu (uygula) bu işi bitirmez.
  assert.equal(yayilimDurum(is, { ...D, a: bitir(D.a, 'uygula', 'tamam', 'z2') }, 1), is)
  // Tahtanın kuyruğunda hâlâ duruyorsa bitmiş sayılmaz.
  const k = { ...D, a: { ...bitir(D.a, 'yer-imleri', 'tamam', 'z3'), betik: { ...bitir(D.a, 'yer-imleri', 'tamam', 'z3').betik, bekleyen: ['yer-imleri'] } } }
  assert.equal(yayilimDurum(is, k, 1), is)
  const s = yayilimDurum(is, D, SONUC_BEKLEME_MS + 1)
  assert.equal(s.asama, 'durdu'); assert.match(s.hata.yazi, /dakikada gelmedi/)
})

test('paket: kuruldu tamam, zaten-kurulu güncel, red ya da kopma hata', () => {
  const D = durumlar()
  const yeni = () => yayilimGonderiyor(yeniYayilim({ tur: 'paket', surum: '2.3.0', okul: 'o', deneme: 'a', ids }), 'a')
  assert.equal(yayilimYanit(yeni(), 'a', { ok: true, veri: { sonuc: 'kuruldu', surum: '2.3.0' } }, D.a, 0).sonuc.a, 'tamam')
  assert.equal(yayilimYanit(yeni(), 'a', { ok: true, veri: { sonuc: 'zaten-kurulu', surum: '2.3.0' } }, D.a, 0).asama, 'hazir')
  const r = yayilimYanit(yeni(), 'a', { ok: false, veri: { hata: 'saglik' } }, D.a, 0)
  assert.equal(r.asama, 'durdu'); assert.match(r.hata.yazi, /sağlık/)
  const k = yayilimKoptu(yeni(), 'a', 'süre doldu')
  assert.equal(k.asama, 'durdu'); assert.match(k.hata.yazi, /Yanıt gelmedi/)
  assert.equal(yayilimYanit(yeni(), 'a', { ok: true, veri: { sonuc: 'bekliyor' } }, D.a, 0).asama, 'durdu', 'pakette beklenmeyen yanıt')
})

test('hal: açık ve bağlı olmayan bekler; eski kilit ve betiksiz tahta atlanır; aynı/yeni betik güncel', () => {
  const is = yeniYayilim({ tur: 'uygula', veri: {}, okul: 'o', deneme: 'a', ids })
  assert.equal(yayilimHal('b', tahta({ kilitli: false }), is), 'acik')
  assert.equal(yayilimHal('b', { durum: 'ulaşılamıyor' }, is), 'bagli-degil')
  assert.equal(yayilimHal('b', undefined, is), 'bagli-degil')
  assert.equal(yayilimHal('b', tahta({ surum: '1.0.23' }), is), 'eski-kilit')
  assert.equal(yayilimHal('b', tahta({ betik: null }), is), 'betik-yok')
  const p = yeniYayilim({ tur: 'paket', surum: '2.2.0', okul: 'o', deneme: 'a', ids })
  assert.equal(yayilimHal('b', tahta(), p), 'guncel')
  assert.equal(yayilimHal('a', tahta(), p), 'sirada', 'deneme tahtası atlanmaz, gönderilir')
  assert.equal(yayilimHal('b', tahta({ betik: null }), p), 'sirada', 'paket betiksiz tahtaya ilk kurulum')
  assert.equal(yayilimHal('b', tahta({ betik: { surum: '2.1.0' } }), p), 'sirada')
})

test('özet: hepsi bitince bitti; atlanan ve bekleyen sayılır', () => {
  const D = { a: tahta(), b: tahta({ surum: '1.0.23' }), c: tahta({ kilitli: false }), d: tahta() }
  let is = hepsineGonder({ ...yeniYayilim({ tur: 'paket', surum: '2.3.0', okul: 'o', deneme: 'a', ids }), asama: 'hazir', sonuc: { a: 'tamam' } })
  assert.equal(yayilimSiradaki(is, D), 'd', 'açık c atlanmadan beklenir, kilitli d alır')
  is = yayilimYanit(yayilimGonderiyor(is, 'd'), 'd', { ok: true, veri: { sonuc: 'kuruldu' } }, D.d, 0)
  let o = yayilimOzet(is, D)
  assert.deepEqual([o.tamam, o.atlanan, o.bekleyen, o.bitti], [2, 1, 1, false])
  const D2 = { ...D, c: tahta() }
  is = yayilimYanit(yayilimGonderiyor(is, 'c'), 'c', { ok: true, veri: { sonuc: 'zaten-kurulu' } }, D2.c, 0)
  o = yayilimOzet(is, D2)
  assert.equal(o.bitti, true); assert.equal(o.guncel, 1)
})

test('deneme adayı: bağlı, kilit 1.0.24+, paket dışında betik kurulu', () => {
  assert.equal(denemeAdayi('uygula', tahta()), true)
  assert.equal(denemeAdayi('uygula', tahta({ betik: null })), false)
  assert.equal(denemeAdayi('paket', tahta({ betik: null }), '2.3.0'), true)
  assert.equal(denemeAdayi('paket', tahta(), '2.3.0'), true)
  assert.equal(denemeAdayi('paket', tahta(), '2.2.0'), false, 'aynı sürümdeki tahtada deneme bir şey denemez')
  assert.equal(denemeAdayi('paket', tahta({ surum: '1.0.23' }), '2.3.0'), false)
  assert.equal(denemeAdayi('paket', { durum: 'ulaşılamıyor', surum: '1.0.24' }, '2.3.0'), false)
  assert.equal(denemeAdayi('paket', tahta({ kilitli: false }), '2.3.0'), true, 'açık tahta seçilebilir, kilitlenince alır')
})

// v2.18: Pardus/ETAP sistem güncellemesi
test('sistem: kilit 1.0.29 ve betik 2.4.0 öncesi tahtalar atlanır, deneme adayı olmaz', () => {
  const D = { a: tahta({ surum: '1.0.29', betik: { surum: '2.4.0', bekleyen: [] } }), b: tahta({ surum: '1.0.28', betik: { surum: '2.4.0', bekleyen: [] } }), c: tahta({ surum: '1.0.29', betik: { surum: '2.3.0', bekleyen: [] } }), d: tahta({ surum: '1.0.29', betik: null }) }
  const is = yeniYayilim({ tur: 'sistem', veri: {}, okul: 'o', deneme: 'a', ids })
  assert.equal(yayilimHal('a', D.a, is), 'sirada')
  for (const x of ['b', 'c', 'd']) assert.equal(yayilimHal(x, D[x], is), 'sistem-yok', x)
  assert.equal(denemeAdayi('sistem', D.a), true)
  assert.equal(denemeAdayi('sistem', D.b), false); assert.equal(denemeAdayi('sistem', D.c), false)
  assert.equal(yayilimOzet(is, D).atlanan, 3)
})

test('sistem: sonuç sistem-guncelle işinden okunur, 95 dk beklenir', () => {
  const d0 = tahta({ surum: '1.0.29', betik: { surum: '2.4.0', son: { islem: 'uygula', sonuc: 'tamam', zaman: 'z0' }, bekleyen: [] } })
  let is = yeniYayilim({ tur: 'sistem', veri: {}, okul: 'o', deneme: 'a', ids: ['a'] })
  is = yayilimYanit(yayilimGonderiyor(is, 'a'), 'a', { ok: true, veri: { sonuc: 'bekliyor', bekleyen: ['sistem-guncelle'] } }, d0, 0)
  assert.equal(is.bekleyen.a.islem, 'sistem-guncelle')
  assert.equal(yayilimDurum(is, { a: d0 }, SONUC_BEKLEME_MS + 1).sonuc.a, undefined, '12 dk sonra hâlâ beklenir')
  assert.equal(yayilimDurum(is, { a: d0 }, SISTEM_BEKLEME_MS + 1).sonuc.a, 'hata')
  const bitti = bitir(d0, 'sistem-guncelle', 'tamam', 'z1')
  assert.equal(yayilimDurum(is, { a: bitti }, 1000).sonuc.a, 'tamam')
})
