// Tahta Kilit paneli: ortak kripto ve kasa. Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { turetilmisAnahtar, ogretmenKodu, kisaOgretmenKodu, qrAdresi } from '../src/tahta/ogretmen.js'
import { anahtarUret } from '../src/tahta/imza.js'
import { komutYap, komutCoz } from '../src/tahta/protokol.js'

test('öğretmen kodu tahta ile aynı (sabit örnek, türetilmiş anahtar)', async () => {
  assert.equal(await ogretmenKodu(await turetilmisAnahtar(new Uint8Array(32).fill(1), 'pano', 3), 3, 'nnihoo-6a', '0123456789abcdef'), '038344')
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

import { KomutSayaci, agTuru } from '../src/tahta/baglanti.js'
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
import { kasaCoz, onayPaketi, sonrakiNo, esitlemeler, adlariDegistir, anaParmak } from '../src/tahta/onay.js'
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

import { jetonMetni, usbJetonYap, iptalBirlesik, manifestoYap, JETON_BASLIK, usbGorulmeIsle, usbSeriler } from '../src/tahta/usb.js'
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
  assert.deepEqual(iptalBirlesik(a, 'o'), { surum: 3, nolar: [4], usbNolar: [3, 9], usbSeriler: {} })
  assert.deepEqual(iptalBirlesik(a, 'baska'), { surum: 1, nolar: [], usbNolar: [3, 9], usbSeriler: {} })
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
test('esitlemeler: kapanma süresi varsa sure-ayar ile gider', () => {
  const sure = { surum: 3, varsayilan: 40, azami: 120, kapanma: 30 }
  assert.deepEqual(esitlemeler({ sureSurum: 2 }, { sure }, {}), [['sure-ayar', { surum: 3, varsayilan: 40, azami: 120, kapanma: 30 }]])
})
test('anaBirlestir: aynı panelin yedeğinden eksik okul anahtarları eklenir; kayıtlı ize uymayan ve başka panelin yedeği alınmaz', async () => {
  const { anaBirlestir, anaParmak } = await import('../src/tahta/onay.js')
  const gizli = Buffer.alloc(64, 1).toString('base64'), baska = Buffer.alloc(64, 2).toString('base64')
  const A = Buffer.alloc(32, 3).toString('base64'), B = Buffer.alloc(32, 4).toString('base64'), C = Buffer.alloc(32, 5).toString('base64')
  const izler = { okulA: await anaParmak(A), okulB: await anaParmak(B) }
  const kasa = { gizli, ana: { okulC: C } }
  const r = await anaBirlestir(kasa, { gizli, ana: { okulA: A, okulB: C, okulC: A } }, izler)
  assert.deepEqual(r.kasa.ana, { okulA: A, okulC: C })
  assert.deepEqual([r.eklenen, r.uyusmayan], [['okulA'], ['okulB']])
  assert.equal(kasa.ana.okulA, undefined)   // girdi değişmez
  assert.equal((await anaBirlestir(kasa, { gizli: baska, ana: { okulA: A } }, izler)).hata, 'Bu yedek bu panelin değil.')
  assert.equal((await anaBirlestir(kasa, 'bozuk', izler)).hata, 'Bu dosya anahtar yedeği değil.')
})
test('agTuru: seçili aday çiftinden yerel ağ / internet / aktarıcı', () => {
  const r = (y, u) => [{ type: 'candidate-pair', id: 'c', state: 'succeeded', nominated: true, localCandidateId: 'y', remoteCandidateId: 'u' },
    { type: 'transport', selectedCandidatePairId: 'c' }, { type: 'local-candidate', id: 'y', candidateType: y }, { type: 'remote-candidate', id: 'u', candidateType: u }]
  assert.equal(agTuru(r('host', 'host')), 'yerel')
  assert.equal(agTuru(r('prflx', 'host')), 'yerel')
  assert.equal(agTuru(r('srflx', 'srflx')), 'internet')
  assert.equal(agTuru(r('relay', 'host')), 'aktarici')
  assert.equal(agTuru([]), null)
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

import { davetOlustur, davetKimligi, davetAc, davetKoduCoz } from '../src/tahta/davet.js'
import { acIstegiYap, acIstegiDogrula } from '../src/tahta/ogretmen.js'
import { ekranAyari } from '../src/tahta/onay.js'
test('davet: oluştur → kodla aç; sertifika panel imzalı, imza anahtarı sertifikayla eşleşir, açma isteği geçer', async () => {
  const p = anahtarUret(), ana = btoa(String.fromCharCode(...new Uint8Array(32).fill(3)))
  const d = await davetOlustur({ ad: 'Ayşe Yılmaz', okul: 'nnihoo', no: 5, gizli: p.gizli, ana })
  assert.match(d.kod, /^[A-Za-z0-9_-]{22}$/)
  assert.equal(d.id, await davetKimligi(d.kod)); assert.match(d.id, /^[0-9a-f]{40}$/)
  assert.deepEqual(Object.keys(d.belge).sort(), ['nonce', 'sifreli', 'zaman'])
  assert.deepEqual([d.kayit.ad, d.kayit.okul, d.kayit.no, d.kayit.durum, d.kayit.davet, d.kayit.davetId], ['Ayşe Yılmaz', 'nnihoo', 5, 'onayli', true, d.id])
  assert.equal(d.adres, 'https://digitalpano-84947.web.app/ac#d=' + d.kod)
  const ic = await davetAc(d.belge, d.kod)
  assert.deepEqual([ic.ad, ic.okul, ic.no], ['Ayşe Yılmaz', 'nnihoo', 5])
  assert.equal(sertifikaDogrula(ic.sertifika, p.acik).imzaAcik, d.kayit.imzaAcik)
  const s = acIstegiDogrula(acIstegiYap(ic.sertifika, 'nnihoo-6a', 'ab12', ic.imzaGizli), p.acik, 'nnihoo', 'nnihoo-6a', 'ab12')
  assert.equal(s.no, 5)
  assert.equal(ic.turetilmis.length, 44)
  assert.equal(await davetAc(d.belge, (await davetOlustur({ ad: 'B', okul: 'nnihoo', no: 6, gizli: p.gizli, ana })).kod), null)
  assert.equal(await davetAc({ sifreli: 'bozuk', nonce: 'x' }, d.kod), null)
})
test('davet kodu adresten çözülür', () => {
  assert.equal(davetKoduCoz('#d=AbCdEfGhIjKlMnOpQrStUv'), 'AbCdEfGhIjKlMnOpQrStUv')
  for (const h of ['', '#d=kisa', '#t=x&n=y', '#d=AbCdEfGhIjKlMnOpQrSt$v']) assert.equal(davetKoduCoz(h), null)
})
test('ekranAyari: genel mod, tahtaya özel mod, başlık; esitlemeler sürüm eskiyse gönderir', () => {
  assert.equal(ekranAyari({}, 't1', 'Okul'), null)
  const a = { ekran: { surum: 3, varsayilan: 'pano', ozel: { t2: 'sade' } } }
  assert.deepEqual(ekranAyari(a, 't1', 'Okul'), { surum: 3, mod: 'pano', baslik: 'Okul' })
  assert.deepEqual(ekranAyari(a, 't2', 'x'.repeat(100)), { surum: 3, mod: 'sade', baslik: 'x'.repeat(80) })
  assert.deepEqual(esitlemeler({ ekranSurum: 2 }, { ekran: ekranAyari(a, 't1', 'Okul') }, {}), [['ekran-ayar', { surum: 3, mod: 'pano', baslik: 'Okul' }]])
  assert.deepEqual(esitlemeler({ ekranSurum: 3 }, { ekran: ekranAyari(a, 't1', 'Okul') }, {}), [])
})

import { kisaKod } from '../src/tahta/ogretmen.js'
test('kısa tahta kodu tahta ile aynı (sabit örnek)', async () => {
  assert.equal(await kisaKod('0123456789abcdef'), '913563')
})

import { kurulumBilgisiCoz } from '../src/tahta/onay.js'
test('kurulum bilgisi: QR/JSON metni çözülür, okul uyuşmazlığı ve eksik alan reddedilir', () => {
  const a = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)))
  const m = JSON.stringify({ t: 'tahta-kurulum', okul: 'pano', tahtaId: 'pano-6-a', ad: '6-A', peerId: 'abcd-pano-6-a', acikAnahtar: a, yardimciAcik: a, panoAdresi: 'https://x/' })
  assert.deepEqual(kurulumBilgisiCoz(m, 'pano'), { tahta: { id: 'pano-6-a', okul: 'pano', ad: '6-A', peerId: 'abcd-pano-6-a', acikAnahtar: a, yardimciAcik: a } })
  assert.match(kurulumBilgisiCoz(m, 'pano-karahuyuk').hata, /pano okuluna kurulmuş/)
  assert.match(kurulumBilgisiCoz('{bozuk', 'pano').hata, /metni/)
  assert.match(kurulumBilgisiCoz(JSON.stringify({ tahtaId: 'x' }), 'pano').hata, /Eksik/)
  // Eski biçim (okul alanı yok) seçili okula eklenir
  assert.equal(kurulumBilgisiCoz(JSON.stringify({ tahtaId: 'x', peerId: 'p', acikAnahtar: a, yardimciAcik: a }), 'pano').tahta.okul, 'pano')
})
test('kurulum QR kısa biçimi (TK1) çözülür', () => {
  const a = Buffer.alloc(32, 1).toString('base64'), b = Buffer.alloc(32, 250).toString('base64')
  const m = ['TK1', 'pano', '7-b-sube', 'ab12', a, b, '7-B%20%C5%9Eube'].join('.')
  assert.deepEqual(kurulumBilgisiCoz(m, 'pano').tahta, { id: 'pano-7-b-sube', okul: 'pano', ad: '7-B Şube', peerId: 'ab12-pano-7-b-sube', acikAnahtar: a, yardimciAcik: b })
  assert.match(kurulumBilgisiCoz(m, 'pano-x').hata, /pano okuluna/)
  assert.match(kurulumBilgisiCoz('TK1.pano.x', 'pano').hata, /Eksik/)
  assert.match(kurulumBilgisiCoz('TK1.pano.x.ab12.' + a + '.' + b + '.%E0%A4%A', 'pano').hata, /Eksik/)
})

test('esitlemeler: ad panelde değişmişse gider; adını bildirmeyen eski tahtaya gitmez', () => {
  const t = { ad: '7-A' }
  assert.deepEqual(esitlemeler({ ad: '6-A' }, {}, t), [['ad-ayar', { ad: '7-A' }]])
  for (const d of [{ ad: '7-A' }, { ad: null }, {}]) assert.deepEqual(esitlemeler(d, {}, t), [])
  assert.deepEqual(esitlemeler({ ad: '6-A' }, {}, { ad: '' }), [])
})
test('adlariDegistir: yer değiştirme olur, aynı okulda çift ad ve boş ad olmaz, kimlik değişmez', () => {
  const l = [{ id: 'a', okul: 'o', ad: '6-A', peerId: 'x' }, { id: 'b', okul: 'o', ad: '7-A', peerId: 'y' }, { id: 'c', okul: 'p', ad: '6-A', peerId: 'z' }]
  const r = adlariDegistir(l, { a: ' 7-A ', b: '6-A' })
  assert.deepEqual(r.liste, [{ ...l[0], ad: '7-A' }, { ...l[1], ad: '6-A' }, l[2]]); assert.deepEqual(r.degisen, ['a', 'b'])
  assert.match(adlariDegistir(l, { a: '7-a' }).hata, /iki tahtada/)
  assert.match(adlariDegistir(l, { a: ' - ' }).hata, /harf ya da rakam/)
  assert.deepEqual(adlariDegistir(l, { a: '6-A' }).degisen, [])
  const cift = l.concat({ id: 'd', okul: 'o', ad: '6-A', peerId: 'q' })   // önceden çift olan ad, başka adı değiştirmeyi engellemez
  assert.deepEqual(adlariDegistir(cift, { b: '8-A' }).degisen, ['b'])
})

import { ekranIletim } from '../src/tahta/onay.js'
test('ekranIletim: tahtadaki sürüm geriyse gidiyor / bekliyor, yetişince tamam', () => {
  const a = { ekran: { surum: 5 } }
  assert.equal(ekranIletim({}, 0, true), null)
  assert.equal(ekranIletim(a, 4, true), 'gidiyor')
  assert.equal(ekranIletim(a, undefined, false), 'bekliyor')
  assert.equal(ekranIletim(a, 5, false), 'tamam')
})

// 1.0.19 / v2.13: tahtanın bildirdiği bellek görülmesi ve seriye bağlama
test('usbGorulmeIsle: PC belleği ilk seriye bağlanır, sürüm artar; görülme güncellenir; değişiklik yoksa aynı nesne', () => {
  const a = { usbIptalSurum: 2, usbler: { 3: { ad: 'Ayşe', okul: 'o', seri: '', yol: 'pc', zaman: 1, iptal: false }, 4: { ad: 'Eski', okul: 'o', seri: '', yol: 'pc', iptal: true } } }
  const t = { id: 'o-6a', okul: 'o' }
  const r = { no: 3, seri: 'SN1', dosya: true, gizli: true, sektor: true, zaman: 100 }
  const b = usbGorulmeIsle(a, t, [r, { ...r, no: 4 }, { ...r, no: 77 }])
  assert.equal(b.usbIptalSurum, 3)
  assert.deepEqual(b.usbler[3].baglandi, { tahta: 'o-6a', zaman: 100 })
  assert.equal(b.usbler[3].seri, 'SN1')
  assert.deepEqual(b.usbler[3].gorulme, { tahta: 'o-6a', zaman: 100, dosya: true, gizli: true, sektor: true, seri: 'SN1' })
  assert.equal(b.usbler[4].gorulme, undefined)          // iptal edilmiş belleğe dokunulmaz
  assert.equal(usbGorulmeIsle(b, t, [r]), b)              // aynı bildirim ikinci kez yazılmaz
  const c = usbGorulmeIsle(b, { id: 'o-7b', okul: 'o' }, [{ ...r, zaman: 200, sektor: null }])
  assert.equal(c.usbIptalSurum, 3)                        // zaten bağlı: sürüm artmaz
  assert.deepEqual([c.usbler[3].gorulme.tahta, c.usbler[3].gorulme.sektor, c.usbler[3].baglandi.tahta], ['o-7b', null, 'o-6a'])
  assert.equal(usbGorulmeIsle(c, t, [{ ...r, zaman: 150 }]), c)   // eski bildirim yenisini ezmez
  assert.equal(usbGorulmeIsle(c, t, [{ ...r, zaman: 300, seri: 'BASKA' }]), c)   // bağlı seriden farklı bildirim yok sayılır
  assert.equal(usbGorulmeIsle(a, { id: 'x', okul: 'baska' }, [r]), a)   // başka okulun tahtası
  const d = usbGorulmeIsle(a, t, [{ ...r, seri: '' }])     // serisiz bellek bağlanmaz ama görülür
  assert.deepEqual([d.usbler[3].seri, d.usbler[3].baglandi, d.usbIptalSurum], ['', undefined, 2])
  assert.equal(usbGorulmeIsle(a, t, null), a)
})
test('usbSeriler ve iptal listesi: yalnız tahtada bağlanan ve iptal edilmemiş bellekler', () => {
  const u = { 3: { seri: 'SN1', baglandi: { tahta: 'x' } }, 4: { seri: 'SN2' }, 5: { seri: 'SN3', baglandi: {}, iptal: true } }
  assert.deepEqual(usbSeriler(u), { 3: 'SN1' })
  const ip = iptalBirlesik({ usbIptalSurum: 1, usbler: u }, 'o')
  assert.deepEqual(ip, { surum: 1, nolar: [], usbNolar: [5], usbSeriler: { 3: 'SN1' } })
  const l = esitlemeler({ iptalSurum: 0 }, { iptal: ip }, {})
  assert.deepEqual(l, [['iptal-listesi', { surum: 1, nolar: [], usbNolar: [5], usbSeriler: { 3: 'SN1' } }]])
  assert.equal('usbSeriler' in esitlemeler({ iptalSurum: 0 }, { iptal: { surum: 1, nolar: [], usbNolar: [], usbSeriler: {} } }, {})[0][1], false)
})

import { surumKarsilastir, topluHal, topluSiradaki, topluOzet, topluYenilenir } from '../src/tahta/toplu.js'
test('toplu güncelleme: sürüm karşılaştırma, hal, sıradaki, özet', () => {
  assert.equal(surumKarsilastir('1.0.10', '1.0.9'), 1)
  assert.equal(surumKarsilastir('1.0.9', '1.0.9'), 0)
  assert.equal(surumKarsilastir('0.9.99', '1.0.0'), -1)
  const is = { surum: '1.0.22', ids: ['a', 'b', 'c', 'd', 'e'], sonuc: {}, gonderen: null }
  const D = { a: { durum: 'bağlı', surum: '1.0.18', kilitli: false }, b: { durum: 'bağlı', surum: '1.0.18', kilitli: true }, c: { durum: 'bağlı', surum: '1.0.22', kilitli: true }, d: { durum: 'ulaşılamıyor' } }
  assert.deepEqual(is.ids.map((i) => topluHal(i, D[i], is)), ['acik', 'sirada', 'guncel', 'bagli-degil', 'bagli-degil'])
  assert.equal(topluSiradaki(is, D), 'b')
  assert.equal(topluSiradaki({ ...is, gonderen: 'b' }, D), null)
  const is2 = { ...is, sonuc: { b: 'kuruldu' } }
  assert.equal(topluSiradaki(is2, D), null)
  assert.equal(topluSiradaki(is2, { ...D, a: { ...D.a, kilitli: true } }), 'a')   // kilitlenince sıraya girer
  const o = topluOzet(is2, D)
  assert.deepEqual([o.kuruldu, o.guncel, o.acik, o.bagliDegil, o.bitti], [1, 1, 1, 2, false])
  assert.equal(topluOzet({ ...is, ids: ['b', 'c'], sonuc: { b: 'hata' } }, D).bitti, true)
})

import { yenidenKurulumTasi, tahtaAyarTasi } from '../src/tahta/onay.js'
test('yeniden kurulan tahta eski kaydın yerine geçer, ad ve sıra kalır', () => {
  const liste = [{ id: 'pano-6-a', okul: 'pano', ad: '7-A', peerId: 'ab12-pano-6-a', acikAnahtar: 'E1', yardimciAcik: 'E2', not: 'x' }, { id: 'pano-7-b', okul: 'pano', ad: '7-B', peerId: 'p' }]
  const yeni = { id: 'pano-k3f9q2', okul: 'pano', ad: 'Yeni tahta', peerId: 'zz99-pano-k3f9q2', acikAnahtar: 'Y1', yardimciAcik: 'Y2' }
  const r = yenidenKurulumTasi(liste, 'pano-6-a', yeni)
  assert.deepEqual(r.liste[0], { id: 'pano-k3f9q2', okul: 'pano', ad: '7-A', peerId: 'zz99-pano-k3f9q2', acikAnahtar: 'Y1', yardimciAcik: 'Y2', not: 'x' })
  assert.equal(r.liste[1], liste[1])
  assert.match(yenidenKurulumTasi(liste, 'yok', yeni).hata, /listede yok/)
  assert.match(yenidenKurulumTasi(liste, 'pano-6-a', { ...yeni, okul: 'pano-karahuyuk' }).hata, /başka okul/)
  assert.match(yenidenKurulumTasi(liste, 'pano-6-a', { ...yeni, id: 'pano-7-b' }).hata, /başka bir tahtaya/)
  assert.equal(yenidenKurulumTasi(liste, 'pano-6-a', { ...yeni, id: 'pano-6-a' }).liste[0].peerId, 'zz99-pano-k3f9q2')
})
test('tahtaya özel ayarlar yeni kimliğe taşınır', () => {
  const a = { ekran: { surum: 3, varsayilan: 'pano', ozel: { 'pano-6-a': 'sade', 'pano-7-b': 'pano' } },
    usbler: { 1: { ad: 'A', seri: 'S1', baglandi: { tahta: 'pano-6-a', zaman: 5 } }, 2: { ad: 'B', baglandi: { tahta: 'pano-7-b', zaman: 6 } }, 3: { ad: 'C' } }, diger: 1 }
  const y = tahtaAyarTasi(a, 'pano-6-a', 'pano-k3f9q2')
  assert.deepEqual(y.ekran, { surum: 3, varsayilan: 'pano', ozel: { 'pano-k3f9q2': 'sade', 'pano-7-b': 'pano' } })
  assert.deepEqual(y.usbler[1].baglandi, { tahta: 'pano-k3f9q2', zaman: 5 })
  assert.equal(y.usbler[2], a.usbler[2]); assert.equal(y.diger, 1)
  assert.equal(a.ekran.ozel['pano-6-a'], 'sade')
  const b = { ekran: { ozel: {} } }
  assert.equal(tahtaAyarTasi(b, 'pano-6-a', 'x'), b)
  assert.equal(tahtaAyarTasi(a, 'x', 'x'), a)
})

test('6 haneli koddan internetsiz öğretmen kodu tahta ile aynı (sabit örnek)', async () => {
  assert.equal(await kisaOgretmenKodu(await turetilmisAnahtar(new Uint8Array(32).fill(1), 'pano', 3), 3, 'pano', '836957'), '033100')
})

test('güncelleme dosyası: USB kurulum paketi reddedilir, 2 MB\'lık paket kabul edilir', async () => {
  const { guncellemeDosyasi } = await import('../src/tahta/toplu.js')
  assert.deepEqual(guncellemeDosyasi('tahta-kilit-1.0.38.tar.gz', 2225890), { surum: '1.0.38' })
  assert.match(guncellemeDosyasi('tahta-kilit-kurulum-1.0.38.tar.gz', 128344493).hata, /USB kurulum/)
  assert.match(guncellemeDosyasi('tahta-kilit-1.0.38.tar.gz', 128344493).hata, /USB kurulum/)
  assert.match(guncellemeDosyasi('baska.gz', 10).hata, /olmalı/)
})

test('toplu güncelleme okul başına ayrı: sonuç yazılır, sıradakine geçilir, durdurulan işe yazılmaz', async () => {
  const { topluSonraki, topluSonucYaz, topluGonderen } = await import('../src/tahta/toplu.js')
  const D = { a: { durum: 'bağlı', surum: '1.0.37', kilitli: true }, b: { durum: 'bağlı', surum: '1.0.37', kilitli: true }, k: { durum: 'bağlı', surum: '1.0.37', kilitli: true } }
  let is = { pano: { no: 1, surum: '1.0.38', ids: ['a', 'b'], sonuc: {}, gonderen: null }, kara: { no: 2, surum: '1.0.38', ids: ['k'], sonuc: {}, gonderen: null } }
  assert.deepEqual(topluSonraki(is, D), { okul: 'pano', id: 'a' })
  is = { ...is, pano: { ...is.pano, gonderen: 'a' } }
  assert.deepEqual(topluGonderen(is), { okul: 'pano', id: 'a' })
  assert.equal(topluSonraki(is, D), null)
  assert.equal(topluSonucYaz(is, 'pano', 99, 'a', 'kuruldu'), is)   // başka iş
  is = topluSonucYaz(is, 'pano', 1, 'a', 'kuruldu')
  assert.deepEqual([is.pano.gonderen, is.pano.sonuc], [null, { a: 'kuruldu' }])
  assert.deepEqual(topluSonraki(is, D), { okul: 'pano', id: 'b' })
  const { pano, ...kalan } = is
  assert.deepEqual(topluSonraki(kalan, D), { okul: 'kara', id: 'k' })
  assert.equal(topluSonucYaz(kalan, 'pano', 1, 'b', 'kuruldu'), kalan)
  // yanıt kaybolsa da tahta yeni sürümü bildiriyorsa güncel sayılır
  assert.equal(topluHal('a', { durum: 'bağlı', surum: '1.0.38', kilitli: true }, { ...pano, sonuc: { a: 'hata' } }), 'guncel')
})

test('son bilinen sürüm: kapalı tahta güncelse güncel sayılır, bağlanınca bildirdiği sürüm geçerlidir', async () => {
  const { surumFarki, sonSurumEkle } = await import('../src/tahta/toplu.js')
  const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], D = { a: { durum: 'ulaşılamıyor' }, b: { durum: 'bağlı', surum: '1.0.37', kilitli: true } }, K = { a: '1.0.38', b: '1.0.38' }
  assert.deepEqual(surumFarki(l, D, K), { b: '1.0.37' })
  assert.deepEqual(surumFarki(l, D, { ...K, b: '1.0.37' }), {})
  const s = sonSurumEkle(l, D, K), is = { surum: '1.0.38', ids: ['a', 'b', 'c'], sonuc: {}, gonderen: null }
  assert.deepEqual(is.ids.map((id) => topluHal(id, s[id], is)), ['guncel', 'sirada', 'bagli-degil'])
  assert.equal(topluHal('a', sonSurumEkle(l, D, { a: '1.0.37' }).a, is), 'bagli-degil')
})

test('toplu güncelleme (v2.30.1): kapalı tahtayı bekleyen iş yeni sürümü engellemez, süren gönderim engeller', () => {
  const is = { surum: '1.0.39', ids: ['a', 'b'], sonuc: { a: 'kuruldu' }, gonderen: null }
  assert.equal(topluOzet(is, { b: { durum: 'bağlanıyor' } }).bitti, false)
  assert.equal(topluYenilenir(is), true)
  assert.equal(topluYenilenir(null), true)
  assert.equal(topluYenilenir({ ...is, gonderen: 'b' }), false)
})

test('toplu güncelleme: açık tahta 1.0.51+ ise paketi hemen alır, kilitlenince kurar', () => {
  const is = { surum: '1.0.52', ids: ['a', 'b'], sonuc: {}, gonderen: null }, d = (o) => ({ durum: 'bağlı', surum: '1.0.51', kilitli: false, bekleyenSurum: null, ...o })
  assert.equal(topluSiradaki(is, { a: d({ surum: '1.0.50' }), b: d() }), 'b')                    // eski açık tahta kilidi bekler
  const al = { ...is, ids: ['b'], sonuc: { b: 'alindi' } }
  assert.equal(topluHal('b', d({ bekleyenSurum: '1.0.52' }), is), 'alindi')
  assert.equal(topluHal('b', d({ bekleyenSurum: '1.0.51' }), { ...is, surum: '1.0.53' }), 'sirada')   // daha yeni paket yeniden gider
  assert.equal(topluHal('b', { durum: 'ulaşılamıyor' }, al), 'alindi')
  assert.equal(topluHal('b', d({ surum: '1.0.52', kilitli: true }), al), 'guncel')
  assert.equal(topluHal('b', d({ kilitli: true }), al), 'hata')                                    // yeni sürüm açılmadı, geri dönüldü
  assert.deepEqual([topluOzet(al, { b: d({ bekleyenSurum: '1.0.52' }) }).alindi, topluOzet(al, { b: d({ bekleyenSurum: '1.0.52' }) }).bitti], [1, true])
})

test('toplu güncelleme sayısı: kilit sürümünde betikli tahta sayılmaz (v2.46.1)', async () => {
  const { topluSayi } = await import('../src/tahta/toplu.js')
  assert.equal(topluSayi({ kuruldu: 1, guncel: 0 }, 1, 1, 1), '1 / 1')
  assert.equal(topluSayi({ kuruldu: 0, guncel: 1 }, 3, 2, 2), '1 / 3')
  assert.equal(topluSayi({ kuruldu: 0, guncel: 0 }, 0, 1, 2), '1 / 2')
})
test('redNedeni: tahtanın bildirdiği neden düz yazı, eski tahtada öneri', async () => {
  const { redNedeni } = await import('../src/tahta/toplu.js')
  assert.match(redNedeni({ hata: 'eski-surum' }), /zaten kurulu/); assert.equal(redNedeni({ hata: 'ENOSPC' }), 'ENOSPC'); assert.match(redNedeni(null), /yeniden başlatıp/)
})
