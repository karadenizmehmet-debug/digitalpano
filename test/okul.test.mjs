import test from 'node:test'
import assert from 'node:assert/strict'
import { slugify, validSlug, cfgIdOf, okulFromPath, imageRefs, replaceRefs, userSchools, okulBul, adresSahibi, bosKimlik, ayarKopyala } from '../src/lib/okul.js'

test('slugify Türkçe', () => {
  assert.equal(slugify('Karahüyük Ali Akkanat Ortaokulu'), 'karahuyuk-ali-akkanat-ortaokulu')
  assert.equal(slugify('İSTİKLAL Ortaokulu'), 'istiklal-ortaokulu')
  assert.equal(slugify('  Şehit Çoşkun -- IŞIK  '), 'sehit-coskun-isik')
  assert.equal(slugify(''), '')
})
test('validSlug', () => {
  assert.ok(validSlug('okul2'))
  assert.ok(!validSlug('assets'))
  assert.ok(!validSlug('Okul'))
  assert.ok(!validSlug('a--b'))
  assert.ok(!validSlug(''))
})
test('okulFromPath', () => {
  assert.equal(okulFromPath('/', '/'), '')
  assert.equal(okulFromPath('/okul2', '/'), 'okul2')
  assert.equal(okulFromPath('/okul2/', '/'), 'okul2')
  assert.equal(okulFromPath('/digitalpano/okul2', '/digitalpano/'), 'okul2')
  assert.equal(okulFromPath('/digitalpano/', '/digitalpano/'), '')
  assert.equal(okulFromPath('/assets/x.js', '/'), '')
  assert.equal(okulFromPath('/index.html', '/'), '')
  assert.equal(cfgIdOf(''), 'pano')
  assert.equal(cfgIdOf('okul2'), 'pano-okul2')
})
test('görsel kimlikleri bul ve değiştir', () => {
  const c = { logoId: 'logo1', mods: [{ data: { items: [{ img: 'i1' }, { img: 'data:image/png;base64,xx' }] } }], sd: [{ imgId: 'i2', img: '' }, { imgId: 'i1' }] }
  assert.deepEqual(imageRefs(c), ['logo1', 'i1', 'i2'])
  const r = replaceRefs(c, { logo1: 'L', i1: 'A' })
  assert.equal(r.logoId, 'L')
  assert.equal(r.mods[0].data.items[0].img, 'A')
  assert.equal(r.mods[0].data.items[1].img, 'data:image/png;base64,xx')
  assert.equal(r.sd[0].imgId, 'i2')
  assert.equal(r.sd[1].imgId, 'A')
  assert.equal(c.logoId, 'logo1')
})
test('userSchools', () => {
  assert.deepEqual(userSchools({ durum: 'onayli' }), ['pano'])
  assert.deepEqual(userSchools({ okullar: ['pano-okul2'] }), ['pano-okul2'])
})

test('okul adresi değişince kimlik aynı kalır, eski adres kapanır', () => {
  const l = [{ id: 'pano', yol: '' }, { id: 'pano-uzun-ad', yol: 'kisa', eski: ['orta'] }, { id: 'pano-b', yol: 'b' }]
  assert.equal(okulBul(l, ''), 'pano')
  assert.equal(okulBul(l, 'kisa'), 'pano-uzun-ad')
  for (const y of ['uzun-ad', 'orta', 'yok']) assert.equal(okulBul(l, y), '')
  assert.equal(adresSahibi(l, 'kisa', 'pano-b').id, 'pano-uzun-ad')
  assert.equal(adresSahibi(l, 'kisa', 'pano-uzun-ad'), null)
  assert.equal(adresSahibi(l, 'uzun-ad'), null)
})
test('boşalan adrese yeni okul eklenince eski okulun belgesi ezilmez', () => {
  assert.equal(bosKimlik(['pano', 'pano-a'], 'b'), 'pano-b')
  assert.equal(bosKimlik(['pano', 'pano-a'], 'a'), 'pano-a-2')
  assert.equal(bosKimlik(['pano-a', 'pano-a-2'], 'a'), 'pano-a-3')
  assert.ok(bosKimlik(['pano-' + 'x'.repeat(40)], 'x'.repeat(40)).length <= 45)
})
test('başka okulun ayarı kopyalanınca okula özel alanlar hedefte kalır', () => {
  const hedef = { name: 'N', rev: 5, al: { on: false }, mods: [], sd: [] }
  const kaynak = { name: 'K', rev: 9, logoId: 'L', slogan: 's', al: { on: true }, design: 14, offered: ['word'], mods: [{ id: 'a', data: { x: 1 } }], sd: [{ t: 1 }] }
  const y = ayarKopyala(hedef, kaynak)
  assert.deepEqual(y, { name: 'N', rev: 5, al: { on: false }, design: 14, offered: ['word'], mods: [{ id: 'a', data: { x: 1 } }], sd: [{ t: 1 }] })
  y.mods[0].data.x = 2
  assert.equal(kaynak.mods[0].data.x, 1)
  assert.equal(hedef.mods.length, 0)
})
