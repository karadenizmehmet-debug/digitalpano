// Tahta Ayar betiği panel yardımcıları (v2.15). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { anahtarUret, dogrula } from '../src/tahta/imza.js'
import { KOMUTLAR, BETIK_ADIMLARI, yerImleriTemiz, AZAMI_YER_IMI } from '../src/tahta/protokol.js'
import { betikDestekli, betikSurumOku, betikManifestoYap, betikOzet, hataYazi, HATA_AD, ADIMLAR, kuyrukYazi, yerImiSatirlari, zamanCoz, AZAMI_BETIK } from '../src/tahta/betik.js'

test('protokol: ayar komutları ve beyaz liste tahtayla aynı', () => {
  for (const k of ['ayar-uygula', 'ayar-yer-imleri', 'ayar-durum', 'ayar-sifirla', 'ayar-guncelle']) assert.ok(KOMUTLAR.includes(k), k)
  assert.deepEqual(BETIK_ADIMLARI, ['chrome', 'firefox', 'varsayilan', 'klasor', 'temizlik', 'saat'])
  assert.deepEqual(ADIMLAR.map((x) => x[0]), BETIK_ADIMLARI)
  assert.ok(ADIMLAR.every(([a, ad]) => ad && ad !== a))
})

test('betikDestekli: kilit 1.0.24 ve sonrası', () => {
  assert.equal(betikDestekli('1.0.24'), true)
  assert.equal(betikDestekli('1.1.0'), true)
  assert.equal(betikDestekli('1.0.23'), false)
  assert.equal(betikDestekli('9'), false)
  assert.equal(betikDestekli(undefined), false)
})

test('betikSurumOku: yalnız bash betiği ve ilk 1024 baytta SURUM', () => {
  assert.equal(betikSurumOku('#!/bin/bash\n# x\nSURUM="2.2.1"\n'), '2.2.1')
  assert.equal(betikSurumOku('#!/bin/sh\nSURUM="2.2.1"\n'), null)
  assert.equal(betikSurumOku('#!/bin/bash\nSURUM=2.2.1\n'), null)
  assert.equal(betikSurumOku('#!/bin/bash\n' + '#'.repeat(1100) + '\nSURUM="2.2.1"\n'), null)
  assert.equal(betikSurumOku(null), null)
})

test('betikManifestoYap: tahtanın beklediği imzalı betik-paket', async () => {
  const k = anahtarUret(), veri = new TextEncoder().encode('#!/bin/bash\nSURUM="2.2.1"\n')
  const g = dogrula(await betikManifestoYap(veri, '2.2.1', k.gizli), k.acik)
  assert.equal(g.t, 'betik-paket')
  assert.equal(g.surum, '2.2.1')
  assert.equal(g.boyut, veri.length)
  assert.match(g.sha256, /^[0-9a-f]{64}$/)
  assert.equal(g.sha256, (await import('node:crypto')).createHash('sha256').update(veri).digest('hex'))
  await assert.rejects(() => betikManifestoYap(veri, '2.2', k.gizli), /X\.Y\.Z/)
  await assert.rejects(() => betikManifestoYap(new Uint8Array(0), '2.2.1', k.gizli), /boyut/)
  await assert.rejects(() => betikManifestoYap(new Uint8Array(AZAMI_BETIK + 1), '2.2.1', k.gizli), /boyut/)
})

test('betikOzet: eski kilit, betik yok, son sonuç ve bekleyen', () => {
  assert.equal(betikOzet(null, '1.0.23').tur, 'eski')
  assert.equal(betikOzet(null, '1.0.24').tur, 'yok')
  const o = betikOzet({ surum: '2.2.1', yol: 'panel', son: { islem: 'uygula', sonuc: 'uyari' }, bekleyen: ['yer-imleri'] }, '1.0.24')
  assert.equal(o.tur, 'uyari')
  assert.equal(o.yazi, 'Ayarları uygula: uyarıyla bitti · 1 iş bekliyor')
  assert.equal(betikOzet({ surum: '2.2.0', yol: 'usb', son: { islem: 'guncelle', sonuc: 'hata' }, bekleyen: [] }, '1.0.24').tur, 'hata')
  assert.equal(betikOzet({ surum: '2.2.0', yol: null, son: null, bekleyen: [] }, '1.0.24').yazi, 'Henüz ayar gönderilmedi')
})

test('hata yazıları: tahtanın bütün kodları Türkçe', () => {
  for (const h of ['gecersiz', 'betik-yok', 'onay', 'mesgul', 'imza', 'surum', 'manifesto', 'dosya', 'boyut', 'sha256', 'icerik', 'saglik', 'durum']) assert.ok(HATA_AD[h], h)
  assert.equal(hataYazi({ hata: 'bilinmeyen' }), 'olmadı')
  assert.equal(hataYazi(null), 'olmadı')
  assert.match(kuyrukYazi(true), /hemen/)
  assert.match(kuyrukYazi(false), /kilitlenince/)
})

test('yer imleri: boş satırlar atlanır, denetim tahtayla aynı', () => {
  const s = yerImiSatirlari([{ ad: ' EBA ', url: ' https://www.eba.gov.tr ' }, { ad: '', url: '' }, null])
  assert.deepEqual(s, [{ ad: 'EBA', url: 'https://www.eba.gov.tr' }])
  assert.deepEqual(yerImleriTemiz(s), s)
  assert.equal(yerImleriTemiz([{ ad: 'X', url: 'http://a.b' }]), null)
  assert.equal(yerImleriTemiz([{ ad: 'X', url: 'https://localhost' }]), null)
  assert.equal(yerImleriTemiz([{ ad: 'a|b', url: 'https://a.b' }]), null)
  assert.equal(yerImleriTemiz(Array.from({ length: AZAMI_YER_IMI + 1 }, () => ({ ad: 'a', url: 'https://a.b' }))), null)
})

test('zamanCoz: betiğin +0000 biçimi ve ISO', () => {
  assert.equal(zamanCoz('2026-12-11T09:38:42+0000'), Date.UTC(2026, 11, 11, 9, 38, 42))
  assert.equal(zamanCoz('2026-12-11T12:38:42+0300'), Date.UTC(2026, 11, 11, 9, 38, 42))
  assert.equal(zamanCoz('2026-12-11T09:38:42.490Z'), Date.UTC(2026, 11, 11, 9, 38, 42, 490))
  assert.equal(zamanCoz('bozuk'), null)
  assert.equal(zamanCoz(null), null)
})

test('sistemEngel: kilit 1.0.29 ve betik 2.4.0 gerekir (v2.18)', async () => {
  const { sistemEngel, betikOzet, hataYazi } = await import('../src/tahta/betik.js')
  assert.equal(sistemEngel('1.0.29', '2.4.0'), null)
  assert.equal(sistemEngel('1.0.30', '2.5.1'), null)
  assert.match(sistemEngel('1.0.28', '2.4.0'), /güncelleyin \(en az 1\.0\.29\)/)
  assert.match(sistemEngel('1.0.29', null), /kurulu değil/)
  assert.match(sistemEngel('1.0.29', '2.3.0'), /uygulamayı güncelleyin/)
  const oz = betikOzet({ surum: '2.4.0', yol: 'panel', son: { islem: 'sistem-guncelle', sonuc: 'tamam', zaman: 'z', paket: 12, yenidenBaslat: true }, bekleyen: [] }, '1.0.29')
  assert.match(oz.yazi, /Pardus güncellemesi: tamam \(12 paket\)/)
  assert.match(oz.yazi, /yeniden başlatma bekliyor/)
  assert.match(hataYazi({ hata: 'betik-eski' }), /uygulamayı güncelleyin/)
})
