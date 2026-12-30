// Tahta sağlığı yorumu (v2.64). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { aniUyarilari, kesintiler, takildiUyari, acilisYazi, isiKarsilastir, okulOzeti, pardusYazi, sogutmaYorum, sogutmaDestekli, olayYazi, saglikDestekli, saglikYorum, sureYazi } from '../src/tahta/saglik.js'
import { istekYap } from '../src/tahta/betikOkul.js'
import { KOMUTLAR } from '../src/tahta/protokol.js'
import { anahtarUret } from '../src/tahta/imza.js'

const iyi = { acikSn: 7200, cpu: 12, diskBekleme: 1, bellek: { toplam: 3900, yuzde: 45 }, isi: 55, disk: { bosMb: 60000, toplamMb: 110000, hata: 0 }, ag: { eba: 40, panel: 90 }, prog: [{ ad: 'Chrome', mb: 900, cpu: 6 }], oturum: 1, izleniyor: true, olaylar: [] }

test('sorunsuz tahta: hepsi yeşil', () => {
  const y = saglikYorum(iyi)
  assert.equal(y.tur, 'iyi'); assert.equal(y.baslik, 'Sorun görünmüyor'); assert.ok(y.satirlar.every((s) => s.tur === 'iyi'))
})
test('dolu bellek: neden ve ne yapılacağı en üstte', () => {
  const y = saglikYorum({ ...iyi, bellek: { toplam: 3900, yuzde: 94 }, prog: [{ ad: 'Chrome', mb: 2600, cpu: 5 }] })
  assert.equal(y.tur, 'kotu'); assert.equal(y.baslik, 'Bellek dolu: %94')
  assert.equal(y.satirlar[0].alt, 'En çok Chrome kullanıyor (2,5 GB). Açık sekmeleri kapatın. Toplam 3,8 GB.')
})
test('internet: tahtadan mı internetten mi ayrılır; sıcaklık ölçülemezse satır çıkmaz', () => {
  assert.equal(saglikYorum({ ...iyi, ag: { eba: null, panel: null } }).baslik, 'İnternet bağlantısı sorunlu')
  assert.equal(saglikYorum({ ...iyi, ag: { eba: null, panel: 50 } }).baslik, "EBA'ya bağlanamadı")
  assert.ok(!saglikYorum({ ...iyi, isi: null }).satirlar.some((s) => /Sıcaklık|ısın/.test(s.ad)))
})
test('takılma günlüğü sayılır ve düz yazıya çevrilir', () => {
  const o = { tur: 'bellek', bas: 1798704000, son: 1798704240, en: 97, prog: [{ ad: 'Chrome', mb: 2048, cpu: 3 }] }
  const y = saglikYorum({ ...iyi, olaylar: [o, { ...o, tur: 'donma', en: 25 }, { tur: 'bilinmez', bas: 1, son: 1 }] })
  assert.equal(y.tur, 'kotu'); assert.equal(y.baslik, 'Son 7 günde 1 kez dondu')
  assert.ok(y.satirlar.some((s) => s.ad === 'Son 7 günde 1 kez bellek doldu' && s.tur === 'uyari'))
  assert.equal(olayYazi(o).alt, '%97 · 4 dk sürdü · Chrome 2 GB'); assert.equal(olayYazi({ tur: 'bilinmez' }), null)
})
test('açılış ve kapanış yazısı', () => {
  const ac = Date.UTC(2026, 11, 30, 5, 30) / 1000
  assert.deepEqual(acilisYazi({ ac, kap: ac + 7 * 3600, duzgun: true }), { tur: 'iyi', zaman: 'Çarşamba 08:30', ad: 'Kapandı: 15:30', alt: '7 sa açık kaldı' })
  assert.equal(acilisYazi({ ac, kap: ac + 86400, duzgun: false }).ad, 'Düzgün kapanmadı: Perşembe 08:30 civarı')
  assert.equal(acilisYazi({ ac, kap: null }).ad, 'Açıldı, hâlâ açık'); assert.equal(acilisYazi(null), null)
})
test('1.0.68 ölçümleri: bozuk disk, kopuk ağ, yanlış saat, yavaş açılış', () => {
  const ek = { diskSaglik: { ad: 'x', donen: true, smart: { yenidenAyrilan: 8, bekleyen: 2, okunamayan: 0, kablo: 0, saat: 21000, omur: null } }, diskHiz: { mbSn: 22, gecikmeMs: 41.5 }, kisilma: 41, acilisSure: { sn: 95, yavas: [{ ad: 'lightdm', sn: 51 }] },
    agKalite: { kablosuz: false, hiz: 10, hata: 0, kayip: 25, ms: 1, adres: '10.0.0.5/24' }, coken: [{ ad: 'Chrome', adet: 2 }], ekranKarti: 1, dokunma: { var: true, kopma: 6 }, grafik: { surucu: 'i915', masaustu: true, tarayici: false }, saatFarki: -400, pardus: { ad: 'Pardus 23.4', bekleyen: 3, listeGun: 1, yarim: true }, sekme: 22 }
  const y = saglikYorum({ ...iyi, ...ek }), a = y.satirlar.filter((s) => s.tur !== 'iyi').map((s) => s.ad)
  for (const m of ['Disk bozuluyor', 'Ağda kopukluk var: %25 kayıp', 'Saat yanlış: 7 dk geri', 'Disk yavaş: 22 MB/sn', 'Isınınca 41 kez yavaşladı', 'Geç açılıyor: 1 dk 35 sn', 'Ağ kablosu yavaş: 10 Mbit', 'Son 7 günde 2 program çökmesi', 'Ekran kartı 1 kez kilitlendi', 'Dokunmatik 6 kez kopmuş', 'Ekran kartı kullanılmıyor: tarayıcı', 'Yarım kalmış Pardus paketi var', "Chrome'da yaklaşık 22 sekme açık"]) assert.ok(a.includes(m), m)
  const bos = Object.fromEntries(Object.keys(ek).map((k) => [k, null])); assert.equal(saglikYorum({ ...iyi, ...bos }).tur, 'iyi')
  assert.equal(saglikYorum({ ...iyi, diskSaglik: { donen: false, smart: { yenidenAyrilan: 0, bekleyen: 0, okunamayan: 0, kablo: 0, saat: 900, omur: 97 } }, diskHiz: { mbSn: 420, gecikmeMs: 0.2 }, kisilma: 0, agKalite: { hiz: 1000, kayip: 0 }, coken: [], saatFarki: 1 }).baslik, 'Sorun görünmüyor')
})
test('disk sayacı: artarsa uyarır, uzun süre artmazsa sakinleşir (v2.70)', () => {
  const d = (n) => ({ ...iyi, diskSaglik: { donen: false, smart: { yenidenAyrilan: n, bekleyen: 0, okunamayan: 0, kablo: 0, saat: 10, omur: null } } })
  assert.equal(saglikYorum({ ...d(14), diskGecmis: { ilkGun: '2026-12-30', ilk: 11, simdi: 14 } }).baslik, 'Diskteki bozuk bölümler artıyor: 11 → 14')
  assert.equal(saglikYorum({ ...d(20), diskGecmis: { ilkGun: '2026-12-30', ilk: 11, simdi: 20 } }).tur, 'kotu')
  assert.equal(saglikYorum({ ...d(11), diskGecmis: { ilkGun: new Date().toISOString().slice(0, 10), ilk: 11, simdi: 11 } }).tur, 'uyari')
  assert.equal(saglikYorum({ ...d(11), diskGecmis: { ilkGun: '2020-01-01', ilk: 11, simdi: 11 } }).tur, 'iyi')
})
test('soğutma testi yorumu', () => {
  const r = (ek) => sogutmaYorum({ durum: 'tamam', bas: 40, en: 62, ilk3: 14, dus3: 9, kisilma: 0, durdu: false, ...ek })
  assert.equal(r().tur, 'iyi'); assert.match(r({ en: 72, ilk3: 30, dus3: 28 }).baslik, /Macun/); assert.equal(r({ en: 91, ilk3: 40, dus3: 30, durdu: true }).tur, 'kotu')
  assert.match(r({ en: 84, ilk3: 16, dus3: 5 }).baslik, /toz ya da fan/); assert.match(sogutmaYorum({ durum: 'sicak', bas: 78 }).baslik, /78°/); assert.equal(sogutmaYorum(null).tur, 'uyari')
  assert.ok(!sogutmaDestekli({ betik: '2.23.0' })); assert.ok(sogutmaDestekli({ betik: '2.24.0', kilit: '1.0.69' }))
})
test('sıcaklık karşılaştırması: aynı işlemci, en az 3 tahta', () => {
  const v = (bos, model = 'i3') => ({ model, isiYuk: { bos, yuk: null } })
  assert.deepEqual(isiKarsilastir([{ id: 'a', v: v(40) }, { id: 'b', v: v(42) }, { id: 'c', v: v(58) }, { id: 'd', v: v(70, 'i5') }]), { c: { fark: 16, orta: 42, isi: 58 } })
  assert.deepEqual(isiKarsilastir([{ id: 'a', v: v(40) }, { id: 'c', v: v(70) }, { id: 'e', v: v(null) }]), {})
})
test('öğretmen bildirimi, gece, fan, bellek modülü (v2.71)', () => {
  const o = { tur: 'bildirim', bas: 1798704000, son: 1798704000, en: 0, olcu: { cpu: 40, bellek: 95, disk: 3, isi: 60, eba: 1200 }, prog: [{ ad: 'Chrome', mb: 3072, cpu: 5 }] }
  assert.equal(olayYazi(o).alt, 'son 5 dakikada bellek %95, işlemci %40, internet yavaş (1200 ms) · Chrome 3 GB')
  const a = saglikYorum({ ...iyi, isi: 66, olaylar: [o], geceAcik: 4, fan: [0], ram: { moduller: [4096], yuva: 2 } }).satirlar.map((s) => s.ad + '|' + s.alt).join('\n')
  for (const m of ['Öğretmen 1 kez takılma bildirdi', 'Son 7 gecenin 4 tanesinde', 'Fan dönmüyor görünüyor', 'Bellek: 4 GB, 1 modül|1 boş yuva var']) assert.ok(a.includes(m), m)
  assert.equal(saglikYorum({ ...iyi, geceAcik: 1, fan: [1400, 0], ram: { moduller: [4096, 4096], yuva: 2 } }).tur, 'iyi')
  assert.equal(pardusYazi(12), '12 güncelleme bekliyor'); assert.equal(pardusYazi(0), 'Pardus güncel'); assert.equal(pardusYazi(null), 'Pardus/ETAP sistem güncellemeleri')
})
test('okul özeti: en sorunlu 5 tahta nedeniyle', () => {
  const v = (...t) => ({ olaylar: t.map((tur) => ({ tur })) })
  const l = [{ id: 1, ad: 'A', v: v('ani') }, { id: 2, ad: 'B', v: v('donma', 'donma', 'bellek') }, { id: 3, ad: 'C', v: null }, { id: 4, ad: 'D', v: v() }, ...[5, 6, 7, 8].map((id) => ({ id, ad: 'E' + id, v: v('disk') }))]
  const y = okulOzeti(l); assert.equal(y.length, 5); assert.equal(y[0].ad, 'B'); assert.equal(y[0].neden, '2 kez dondu, 1 kez bellek doldu'); assert.ok(!y.some((x) => x.ad === 'C' || x.ad === 'D'))
})
test('eksik ölçüm hata vermez', () => { assert.ok(saglikYorum({}).satirlar.length); assert.equal(sureYazi(90000), '1 gün') })
test('sürüm kapısı ve komutlar', () => {
  assert.ok(saglikDestekli({ betik: '2.21.0' })); assert.ok(!saglikDestekli({ betik: '2.20.0' })); assert.ok(!saglikDestekli({ betik: '2.21.0', kilit: '1.0.65' })); assert.ok(!saglikDestekli({ betik: undefined, kilit: '1.0.66' }))
  assert.ok(KOMUTLAR.includes('saglik'))
  assert.ok(istekYap({ okul: 'o', tahta: 'etap-ab12cd', is: 'saglik' }, anahtarUret().gizli).yanit)
})
test('Tahta takıldı uyarısı: görülmüş, eski ya da bozuk bildirim çıkmaz (v2.72)', () => {
  const z = 1798704000, t = { z, cpu: 40, bellek: 95 }, s = (z + 60) * 1000
  assert.equal(takildiUyari(t, 0, s).alt, 'son 5 dakikada bellek %95, işlemci %40')
  assert.equal(takildiUyari(t, z, s), null); assert.ok(takildiUyari({ ...t, z: z + 30 }, z, s)); assert.equal(takildiUyari(t, 0, s + 4 * 86400000), null)
  for (const b of [null, undefined, {}, { ...t, cpu: '40' }]) assert.equal(takildiUyari(b, 0, s), null)
})
test('düzgün kapanmama: neden, son ölçüm, haftada 3 uyarısı ve elektrik kesintisi (v2.73)', () => {
  const z = 1798704000, o = { tur: 'ani', bas: z, son: z, olcu: { cpu: 40, bellek: 97, disk: 3, isi: 71 }, prog: [{ ad: 'Chrome', mb: 3072, cpu: 5 }] }, s = (z + 600) * 1000
  assert.equal(olayYazi({ ...o, neden: ['ekranKarti', 'guc'] }).alt, 'Nedeni: ekran kartı takılmış · hemen öncesinde bellek %97, işlemci %40, 71° · Chrome 3 GB')
  assert.match(olayYazi({ ...o, neden: ['guc'] }).alt, /^güç düğmesinden kapatılmış/); assert.equal(olayYazi({ tur: 'ani', bas: z, son: z }).alt, 'fişten çekilmiş ya da donup kapatılmış olabilir')
  assert.equal(saglikYorum({ ...iyi, olaylar: [{ ...o, neden: ['disk'] }] }).tur, 'kotu'); assert.equal(saglikYorum({ ...iyi, olaylar: [o] }).tur, 'uyari')
  const u = [z - 90000, z - 50000, z]
  assert.equal(aniUyarilari([{ id: 'a', ani: u }], s).a.alt, '7 günde 3 kez düzgün kapanmadı'); assert.deepEqual(aniUyarilari([{ id: 'a', ani: u, gorulen: z }, { id: 'b', ani: u.slice(1) }, { id: 'c' }], s), {})
  assert.deepEqual(aniUyarilari(['a', 'b', 'c'].map((id, i) => ({ id, ani: u.map((x) => x + i * 20) })), s), {})
  const v = (...l) => ({ olaylar: l.map((bas) => ({ tur: 'ani', bas })) }), k = kesintiler([v(z), v(z + 30, z - 5000), v(z - 40), null])
  assert.equal(k.length, 1); assert.equal(k[0].sayi, 3)
  assert.deepEqual(okulOzeti([{ id: 1, ad: 'A', v: v(z) }, { id: 2, ad: 'B', v: v(z + 30, z - 5000) }, { id: 3, ad: 'C', v: v(z - 40) }]).map((x) => x.neden), ['1 kez düzgün kapanmadı'])
})
