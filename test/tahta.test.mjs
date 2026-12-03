// Tahta Kilit paneli: ortak kripto ve kasa. Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { turetilmisAnahtar, ogretmenKodu, qrAdresi } from '../src/tahta/ogretmen.js'
import { anahtarUret } from '../src/tahta/imza.js'
import { komutYap, komutCoz } from '../src/tahta/protokol.js'

test('öğretmen kodu tahta ile aynı (sabit örnek, türetilmiş anahtar)', async () => {
  assert.equal(await ogretmenKodu(await turetilmisAnahtar(new Uint8Array(32).fill(1), 'pano', 3), 3, 'nnihoo-6a', '0123456789abcdef'), '03248344')
  assert.equal(qrAdresi('a-1', 'ff', 'p', 'o'), 'https://digitalpano-84947.web.app/ac#t=a-1&n=ff&p=p&o=o')
})
test('komut imzası gidip gelir', () => {
  const k = anahtarUret(), g = { komut: 'ac', hedef: 'x', meydanOkuma: 'm', sira: 1, veri: {} }
  assert.deepEqual(komutCoz(komutYap(g, k.gizli), k.acik), { t: 'komut', ...g })
})

import { kasaKilitle, kasaAc, gizliGecerli } from '../src/tahta/kasa.js'
test('kasa: parolayla gidip gelir, yanlış parola reddedilir', async () => {
  const k = anahtarUret()
  const j = await kasaKilitle(k.gizli, 'gizli-parola')
  assert.ok(!j.includes(k.gizli))
  assert.equal(await kasaAc(j, 'gizli-parola'), k.gizli)
  await assert.rejects(() => kasaAc(j, 'yanlis'), /parola/)
  await assert.rejects(() => kasaAc('{bozuk', 'x'))
})
test('gizliGecerli', () => {
  assert.equal(gizliGecerli(anahtarUret().gizli), true)
  assert.equal(gizliGecerli(anahtarUret().acik), false)
  assert.equal(gizliGecerli('???'), false)
})

import { KomutSayaci } from '../src/tahta/baglanti.js'
import { zarfYap, zarfCoz, yeniKutu } from '../src/tahta/role.js'
test('KomutSayaci: merhabadan meydan okuma alır, sıra artar, yeni merhaba sıfırlar', () => {
  const s = new KomutSayaci('okul-1')
  assert.throws(() => s.govde('ac'))
  s.merhabaAl({ t: 'merhaba', meydanOkuma: 'm1' })
  assert.deepEqual(s.govde('ac'), { komut: 'ac', hedef: 'okul-1', meydanOkuma: 'm1', sira: 1, veri: {} })
  assert.equal(s.govde('kilitle', { a: 1 }).sira, 2)
  s.merhabaAl({ t: 'merhaba', meydanOkuma: 'm2' })
  assert.equal(s.govde('ac').sira, 1)
})
test('role zarfı', () => {
  const k = yeniKutu()
  assert.match(k, /^panel-[0-9a-f]{16}$/)
  assert.deepEqual(zarfCoz(zarfYap('a', { t: 'x' })), { kimden: 'a', m: { t: 'x' } })
  assert.equal(zarfCoz('bozuk'), null)
  assert.equal(zarfCoz('{"m":1}'), null)
})

import { yanitYap, parcaTamamYap, durumYap, merhabaYap } from '../src/tahta/protokol.js'
import { gelenDogrula } from '../src/tahta/baglanti.js'
test('gelenDogrula: imza, nonce, meydan okuma, sıra', () => {
  const t = anahtarUret(), b = anahtarUret()
  const s = new KomutSayaci('x'); s.merhabaAl({ meydanOkuma: 'm' }); s.govde('ac')
  const mh = merhabaYap({ tahta: 'x', surum: '1', meydanOkuma: 'm2', panelNonce: 'n' }, t.gizli)
  assert.equal(gelenDogrula(mh, t.acik, s, 'n').tur, 'merhaba')
  assert.equal(gelenDogrula(mh, t.acik, s, 'baska'), null)
  assert.equal(gelenDogrula(mh, b.acik, s, 'n'), null)
  assert.equal(gelenDogrula(yanitYap({ meydanOkuma: 'm', sira: 1, ok: true }, t.gizli), t.acik, s, 'n').tur, 'yanit')
  assert.equal(gelenDogrula(yanitYap({ meydanOkuma: 'eski', sira: 1, ok: true }, t.gizli), t.acik, s, 'n'), null)
  assert.equal(gelenDogrula({ t: 'yanit', ok: true }, t.acik, s, 'n'), null)
  assert.equal(gelenDogrula(parcaTamamYap({ meydanOkuma: 'm', no: 0, ok: true }, t.gizli), t.acik, s, 'n').tur, 'parca-tamam')
  assert.equal(gelenDogrula(durumYap({ tahta: 'x', surum: '1', kilitli: true, ekran: true, calismaSuresi: 1, meydanOkuma: 'eski' }, t.gizli), t.acik, s, 'n'), null)
  assert.equal(gelenDogrula(durumYap({ tahta: 'x', surum: '1', kilitli: true, ekran: true, calismaSuresi: 1, meydanOkuma: 'm' }, t.gizli), t.acik, s, 'n').tur, 'durum')
})

import nacl from 'tweetnacl'
import { kasaCoz, onayPaketi, sonrakiNo, esitlemeler, anaParmak } from '../src/tahta/onay.js'
import { kutudanAl } from '../src/tahta/ogretmen.js'
import { paketAc } from '../src/ac/mantik.js'
import { sertifikaDogrula } from '../src/tahta/ogretmen.js'
test('kasaCoz: eski düz anahtar ve yeni biçim', () => {
  const k = anahtarUret()
  assert.deepEqual(kasaCoz(k.gizli), { gizli: k.gizli, ana: {} })
  assert.deepEqual(kasaCoz(JSON.stringify({ gizli: k.gizli, ana: { pano: 'x' } })), { gizli: k.gizli, ana: { pano: 'x' } })
})
test('onay paketi öğretmenin kutusunda açılır, sertifika panelce doğrulanır', async () => {
  const p = anahtarUret(), kutu = nacl.box.keyPair(), b = (u) => Buffer.from(u).toString('base64')
  const ana = b(new Uint8Array(32).fill(9))
  const basvuru = { ad: 'Ayşe Yılmaz', imzaAcik: anahtarUret().acik, kutuAcik: b(kutu.publicKey) }
  const { paket } = await onayPaketi({ basvuru, okul: 'pano', no: 4, gizli: p.gizli, ana })
  const ic = paketAc(paket, b(kutu.secretKey))
  assert.equal(ic.no, 4); assert.equal(Buffer.from(ic.turetilmis, 'base64').length, 32)
  assert.equal(sertifikaDogrula(ic.sertifika, p.acik).ad, 'Ayşe Yılmaz')
})
test('sonrakiNo', () => {
  assert.equal(sonrakiNo({}, 'pano'), 1)
  assert.equal(sonrakiNo({ sonNo: { pano: 4 } }, 'pano'), 5)
  assert.throws(() => sonrakiNo({ sonNo: { pano: 99 } }, 'pano'))
})
test('esitlemeler: gizliler yardımcının kutusuna şifreli, kutu anahtarı yoksa gönderilmez', async () => {
  const yk = nacl.box.keyPair(), b = (u) => Buffer.from(u).toString('base64')
  const d = { anaVar: false, yoneticiSurum: 0, iptalSurum: 1 }
  const a = { ana: 'QUFB', yonetici: { surum: 2, tuz: 't', ozet: 'o' }, iptal: { surum: 3, nolar: [5] } }
  const l = esitlemeler(d, a, { yardimciAcik: b(yk.publicKey) })
  assert.deepEqual(l.map((x) => x[0]), ['ana-anahtar', 'yonetici-sifre', 'iptal-listesi'])
  assert.equal(JSON.stringify(l).includes('QUFB'), false)
  assert.deepEqual(kutudanAl(l[0][1].kutu, b(yk.secretKey)), { anahtar: 'QUFB' })
  assert.deepEqual(kutudanAl(l[1][1].kutu, b(yk.secretKey)), { tuz: 't', ozet: 'o' })
  assert.equal(l[1][1].surum, 2)
  assert.deepEqual(esitlemeler(d, a, {}).map((x) => x[0]), ['iptal-listesi'])
  assert.deepEqual(esitlemeler({ anaVar: true, yoneticiSurum: 2, iptalSurum: 3 }, a, { yardimciAcik: b(yk.publicKey) }), [])
})
test('anaParmak kararlı ve kısa', async () => {
  assert.match(await anaParmak('QUFB'), /^[0-9a-f]{16}$/)
  assert.equal(await anaParmak('QUFB'), await anaParmak('QUFB'))
})
import { acikAnahtar } from '../src/tahta/onay.js'
test('acikAnahtar: gizli anahtardan açık anahtar çıkar', () => {
  const k = anahtarUret()
  assert.equal(acikAnahtar(k.gizli), k.acik)
})

import { jetonMetni, usbJetonYap, iptalBirlesik, manifestoYap, JETON_BASLIK } from '../src/tahta/usb.js'
import { dogrula } from '../src/tahta/imza.js'
test('USB jetonu tahtanın beklediği biçimde (başlık + satır JSON), panel imzalı', () => {
  const k = anahtarUret(), z = usbJetonYap({ okul: '*', seri: '', belgeNo: 7 }, k.gizli)
  assert.deepEqual(dogrula(z, k.acik), { t: 'usb', okul: '*', seri: '', belgeNo: 7 })
  assert.equal(JETON_BASLIK, 'TAHTA-KILIT-USB-1')
  assert.equal(jetonMetni(z), 'TAHTA-KILIT-USB-1\n' + JSON.stringify(z) + '\n')
  assert.throws(() => usbJetonYap({ okul: 'o', seri: '', belgeNo: 0 }, k.gizli))
})
test('iptalBirlesik: öğretmen ve USB iptalleri tek sürümde, ikisi de artınca sürüm artar', () => {
  assert.equal(iptalBirlesik({}, 'o'), null)
  const a = { iptal: { o: { surum: 2, nolar: [4] } }, usbIptalSurum: 1, usbler: { 3: { iptal: true }, 5: { iptal: false }, 9: { iptal: true } } }
  assert.deepEqual(iptalBirlesik(a, 'o'), { surum: 3, nolar: [4], usbNolar: [3, 9] })
  assert.deepEqual(iptalBirlesik(a, 'baska'), { surum: 1, nolar: [], usbNolar: [3, 9] })
  assert.deepEqual(esitlemeler({ iptalSurum: 2 }, { iptal: iptalBirlesik(a, 'o') }, {}), [['iptal-listesi', { surum: 3, nolar: [4], usbNolar: [3, 9] }]])
})
test('güncelleme manifestosu panelde imzalanır (sha256, boyut, sürüm)', async () => {
  const k = anahtarUret(), veri = new TextEncoder().encode('abc')
  const m = await manifestoYap(veri, '1.2.3', k.gizli)
  assert.deepEqual(dogrula(m, k.acik), { t: 'paket', surum: '1.2.3', sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', boyut: 3 })
  await assert.rejects(() => manifestoYap(veri, '1.2', k.gizli))
})

import { kalanYazi, acanYazi } from '../src/tahta/usb.js'
test('esitlemeler: süre ayarı sürümü eskiyse gönderilir', () => {
  const sure = { surum: 2, varsayilan: 30, azami: 90 }
  assert.deepEqual(esitlemeler({ sureSurum: 1 }, { sure }, {}), [['sure-ayar', { surum: 2, varsayilan: 30, azami: 90 }]])
  assert.deepEqual(esitlemeler({ sureSurum: 2 }, { sure }, {}), [])
  assert.deepEqual(esitlemeler({}, {}, {}), [])
})
test('kalan ve açan yazısı', () => {
  assert.equal(kalanYazi(null), 'süresiz')
  assert.equal(kalanYazi(0), 'süre doldu')
  assert.equal(kalanYazi(59), '1 dk kaldı')
  assert.equal(kalanYazi(32 * 60), '32 dk kaldı')
  assert.equal(kalanYazi(95 * 60), '1 sa 35 dk kaldı')
  const adlar = { 'o:3': 'Ayşe Yılmaz' }, usbler = { 7: { ad: 'Ali Kaya' } }
  assert.equal(acanYazi({ yol: 'qr-internet', kim: 'Ayşe Yılmaz' }, 'o', adlar, usbler), 'Ayşe Yılmaz (QR)')
  assert.equal(acanYazi({ yol: 'qr-kod', kim: 'no:3' }, 'o', adlar, usbler), 'Ayşe Yılmaz (kod)')
  assert.equal(acanYazi({ yol: 'usb', kim: 'USB #7' }, 'o', adlar, usbler), 'Ali Kaya (USB)')
  assert.equal(acanYazi({ yol: 'usb', kim: 'USB #9' }, 'o', adlar, usbler), 'USB #9 (USB)')
  assert.equal(acanYazi({ yol: 'panel', kim: null }, 'o', adlar, usbler), 'Panel')
  assert.equal(acanYazi({ yol: 'yonetici', kim: 'yönetici' }, 'o', adlar, usbler), 'Yönetici şifresi')
  assert.equal(acanYazi(null, 'o', adlar, usbler), '')
})
