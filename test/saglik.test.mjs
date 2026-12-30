// Tahta sağlığı yorumu (v2.64). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { acilisYazi, olayYazi, saglikDestekli, saglikYorum, sureYazi } from '../src/tahta/saglik.js'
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
test('eksik ölçüm hata vermez', () => { assert.ok(saglikYorum({}).satirlar.length); assert.equal(sureYazi(90000), '1 gün') })
test('sürüm kapısı ve komutlar', () => {
  assert.ok(saglikDestekli({ betik: '2.21.0' })); assert.ok(!saglikDestekli({ betik: '2.20.0' })); assert.ok(!saglikDestekli({ betik: '2.21.0', kilit: '1.0.65' })); assert.ok(!saglikDestekli({ betik: undefined, kilit: '1.0.66' }))
  assert.ok(KOMUTLAR.includes('saglik'))
  assert.ok(istekYap({ okul: 'o', tahta: 'etap-ab12cd', is: 'saglik' }, anahtarUret().gizli).yanit)
})
