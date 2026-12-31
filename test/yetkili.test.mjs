// Sınırlı panel kullanıcısının tahta yetkisi (v2.86). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { anahtarUret } from '../src/tahta/imza.js'
import { komutYap } from '../src/tahta/protokol.js'
import { IZIN_KOMUT, panelKomutuCoz, yetkiliKomutZarfi } from '../src/tahta/yetkili.js'
import { tahtaYetkiYap, yetkiliIptalEt, yetkiliIptali, yetkiliListesi, yetkiliNoAl } from '../src/tahta/panelYetki.js'
import { esitlemeler } from '../src/tahta/onay.js'
import { acanYazi } from '../src/tahta/usb.js'
import { TAHTA_IZINLERI, hepsi, panoKapali, tahtaIzinDegis, tahtaIzinOzeti, tahtaIzinTemiz } from '../src/lib/yetki.js'

const p = anahtarUret()
test('panelin verdiği yetkiyle imzalanan komutu tahta kabul eder, izinsizi etmez', () => {
  const y = tahtaYetkiYap({ no: 3, ad: 'Ali', okullar: ['pano'], izinler: ['gor', 'ac'] }, p.gizli)
  const coz = (komut, okul = 'pano', iptal = []) => panelKomutuCoz(yetkiliKomutZarfi(komutYap({ komut, hedef: 't', meydanOkuma: 'm', sira: 1 }, y.gizli), y.belge), { panelAcik: p.acik, okul, iptal: new Set(iptal) })
  assert.equal(coz('ac').yetkili.ad, 'Ali'); assert.ok(coz('durum'))
  assert.equal(coz('kilitle'), null); assert.equal(coz('ac', 'okul2'), null); assert.equal(coz('ac', 'pano', [3]), null)
  assert.ok(!JSON.stringify(y.belge).includes(y.gizli))
})
test('ekrandaki her izin tahtada tanımlı', () => {
  assert.deepEqual(TAHTA_IZINLERI.map((x) => x[0]).filter((k) => k !== 'gor').sort(), Object.keys(IZIN_KOMUT).sort())
})
test('yeni belge eskisini iptal eder, numara hiç yinelenmez', () => {
  const a = yetkiliNoAl({ x: 1 }, undefined); assert.equal(a.no, 1); assert.equal(yetkiliIptali(a.ayar), null)
  const b = yetkiliNoAl(a.ayar, 1); assert.equal(b.no, 2); assert.deepEqual(yetkiliIptali(b.ayar), { surum: 1, nolar: [1] }); assert.equal(b.ayar.x, 1)
  assert.equal(yetkiliIptalEt(b.ayar, 1), b.ayar)
  assert.deepEqual(yetkiliIptali(yetkiliIptalEt(b.ayar, 2)), { surum: 2, nolar: [1, 2] })
})
test('iptal listesi yalnız bilen ve geride kalan tahtaya gider', () => {
  const yetkili = { surum: 2, nolar: [1, 2] }
  assert.deepEqual(esitlemeler({ yetkiliSurum: 1 }, { yetkili }, {}), [['yetkili-iptal', yetkili]])
  for (const d of [{ yetkiliSurum: 2 }, {}, { yetkiliSurum: null }]) assert.deepEqual(esitlemeler(d, { yetkili }, {}), [])
})
test('liste: yalnız kendi okulu, betiğe geçen tahta yok, ağ ve adlar izne bağlı, gizli alan yok', () => {
  const t = (id, okul) => ({ id, okul, ad: id, peerId: 'p-' + id, acikAnahtar: 'A', yardimciAcik: 'Y' })
  const ayar = { tahtaMod: { c: 'betik' }, aglar: { a: { mac: 'm' } }, katlar: { a: '1' }, usbler: { 1: { ad: 'U', okul: '*', seri: 'S' }, 2: { ad: 'V', okul: 'x' } }, yonetici: { ozet: 'gizli' } }
  const l = [t('a', 'pano'), t('b', 'x'), t('c', 'pano')], bas = [{ okul: 'pano', no: 1, ad: 'Ayşe' }, { okul: 'x', no: 2, ad: 'B' }]
  assert.deepEqual(yetkiliListesi(l, ayar, bas, ['pano'], ['gor']), { tahtalar: [{ id: 'a', okul: 'pano', ad: 'a', peerId: 'p-a', acikAnahtar: 'A', kat: '1. kat' }], adlar: {}, usbler: {} })
  const tam = yetkiliListesi(l, ayar, bas, ['pano'], ['gor', 'baslat', 'kayit'])
  assert.deepEqual(tam.tahtalar[0].ag, { mac: 'm' }); assert.deepEqual(tam.adlar, { 'pano:1': 'Ayşe' }); assert.deepEqual(tam.usbler, { 1: { ad: 'U' } })
})
test('izin seçimi', () => {
  assert.deepEqual(tahtaIzinTemiz(['ac', 'kilitle', 'uydurma']), ['gor', 'kilitle', 'ac'])
  assert.deepEqual(tahtaIzinDegis([], 'mesaj', true), ['gor', 'mesaj'])
  assert.deepEqual(tahtaIzinDegis(['gor', 'ac'], 'gor', false), [])
  assert.deepEqual(tahtaIzinDegis(['gor', 'ac'], 'ac', false), ['gor'])
  assert.equal(tahtaIzinOzeti([]), 'Tahtaları göremez'); assert.equal(tahtaIzinOzeti(['gor', 'ac']), 'Görür, 1 işlem yapar')
  assert.equal(panoKapali(null), false); assert.equal(panoKapali(hepsi('yok')), true); assert.equal(panoKapali({ ...hepsi('yok'), al: 'gor' }), false)
})
test('açan yazısı: idarecinin adı', () => {
  assert.equal(acanYazi({ yol: 'panel', kim: 'Ali' }, 'pano', {}), 'Ali (panel)'); assert.equal(acanYazi({ yol: 'panel', kim: null }, 'pano', {}), 'Panel')
})
