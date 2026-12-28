// KAYNAK testi: tahta-kilit/test/dosya.test.js ve aktarim.test.js ile aynı. Mehmet Karadeniz, 2026-2027
// Mehmet Karadeniz, 2026-2027
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anahtarUret, imzala } from '../src/tahta/imza.js'
import { sertifikaYap, turetilmisAnahtar } from '../src/tahta/ogretmen.js'
import { tekUret, dosyaIstegiYap, dosyaIstegiDogrula, odaAnahtari, odaAdi, cerceveYap, cerceveCoz, dosyaQrAdresi, dosyaAdresCoz } from '../src/tahta/dosya.js'

const panel = anahtarUret(), ogr = anahtarUret(), yabanci = anahtarUret()
const sert = sertifikaYap({ okul: 'okul', no: 7, ad: 'Ayşe', imzaAcik: ogr.acik }, panel.gizli)

test('dosya isteği gidip gelir; başka okul, tahta, imza ve biçimsiz tek red', () => {
  const tek = tekUret()
  assert.match(tek, /^[0-9a-f]{32}$/); assert.notEqual(tek, tekUret())
  const i = dosyaIstegiYap(sert, 'okul-1', 'aa11', tek, ogr.gizli), d = (x, p = panel.acik, o = 'okul', t = 'okul-1') => dosyaIstegiDogrula(x, p, o, t)
  const g = d(i)
  assert.deepEqual([g.no, g.ad, g.nonce, g.tek], [7, 'Ayşe', 'aa11', tek])
  assert.equal(d(i, panel.acik, 'baska'), null); assert.equal(d(i, panel.acik, 'okul', 'okul-2'), null); assert.equal(d(i, yabanci.acik), null)
  assert.equal(d(dosyaIstegiYap(sert, 'okul-1', 'aa11', tek, yabanci.gizli)), null)
  for (const kotu of ['', 'abc', tek + '0', tek.toUpperCase().replace(/\d/g, 'A'), 5, null]) assert.equal(d(dosyaIstegiYap(sert, 'okul-1', 'aa11', kotu, ogr.gizli)), null)
  assert.equal(d({ sertifika: sert, istek: imzala({ t: 'ogretmen-islem', tahtaId: 'okul-1', nonce: 'aa11', tek }, ogr.gizli) }), null)
  for (const x of [null, 5, {}, { sertifika: sert }]) assert.equal(d(x), null)
})
test('iki taraf aynı anahtarı ve odayı bulur; tek, nonce, tahta ya da öğretmen değişince değişir', async () => {
  const ana = new Uint8Array(32).fill(7), t = await turetilmisAnahtar(ana, 'okul', 7), t2 = await turetilmisAnahtar(ana, 'okul', 8)
  const a = await odaAnahtari(t, 'okul-1', 'aa', 'b1'), hepsi = [a, await odaAnahtari(t, 'okul-1', 'aa', 'b2'), await odaAnahtari(t, 'okul-1', 'ab', 'b1'), await odaAnahtari(t, 'okul-2', 'aa', 'b1'), await odaAnahtari(t2, 'okul-1', 'aa', 'b1')]
  assert.equal(a.length, 32); assert.deepEqual(a, await odaAnahtari(t, 'okul-1', 'aa', 'b1'))
  const adlar = await Promise.all(hepsi.map(odaAdi))
  assert.equal(new Set(adlar).size, 5); assert.match(adlar[0], /^tkd-[0-9a-f]{32}$/)
  assert.ok(!adlar[0].includes(Buffer.from(a).toString('hex').slice(0, 16)))
})
test('çerçeve: yük bayt bayt aynı; yanlış anahtar, ek veri ve bozuk içerik açılmaz', async () => {
  const a = new Uint8Array(32).fill(1), v = new Uint8Array(1000).map((_, i) => i)
  const c = await cerceveYap({ t: 'p', id: 'x', yer: 3, v }, a, 't|1')
  assert.ok(c instanceof Uint8Array)
  const o = await cerceveCoz(c, a, 't|1')
  assert.deepEqual([o.t, o.id, o.yer], ['p', 'x', 3]); assert.deepEqual(o.v, v)
  assert.equal((await cerceveCoz(await cerceveYap({ t: 'son' }, a, 't|1'), a, 't|1')).v, undefined)
  assert.equal((await cerceveCoz(await cerceveYap({ t: 'p', v: new Uint8Array(0) }, a, 't'), a, 't')).v.length, 0)
  await assert.rejects(cerceveCoz(c, a, 'b|1')); await assert.rejects(cerceveCoz(c, new Uint8Array(32).fill(2), 't|1'))
  const b = c.slice(); b[40] ^= 1; await assert.rejects(cerceveCoz(b, a, 't|1')); await assert.rejects(cerceveCoz(new Uint8Array(5), a, 't|1'))
})
test('Dosya QR adresi gidip gelir, bozuk adres null', () => {
  const u = dosyaQrAdresi({ okul: 'pano-k', tahtaId: 'pano-k-t-1a2b', peerId: 'ab12-pano-k-t-1a2b', nonce: '0123456789abcdef' })
  assert.equal(u, 'https://digitalpano-84947.web.app/ac#f=pano-k.t-1a2b.ab12.0123456789abcdef')
  assert.deepEqual(dosyaAdresCoz(new URL(u).hash), { o: 'pano-k', t: 'pano-k-t-1a2b', p: 'ab12-pano-k-t-1a2b', n: '0123456789abcdef' })
  for (const h of ['', '#f=', '#f=a.b.c', '#f=a.b.c.zz', '#f=a.b.c.0123456789abcdef.x', '#q=a.b.c.0123456789abcdef', '#f=A b.b.c.0123456789abcdef']) assert.equal(dosyaAdresCoz(h), null, h)
})
