// Panelden tahtaya dosya (v2.46). Mehmet Karadeniz, 2026-2027
import { test } from 'node:test'
import assert from 'node:assert/strict'
import nacl from 'tweetnacl'
import { azYerYazi, dosyaSebep, dosyaHataYazi, panelDosyaGonder } from '../src/tahta/panelDosya.js'
import { kutudanAl } from '../src/tahta/ogretmen.js'
import { odaAdi } from '../src/tahta/dosya.js'
import { Aktarim } from '../src/tahta/aktarim.js'
import { KOMUTLAR } from '../src/tahta/protokol.js'

const k = nacl.box.keyPair(), b64 = (u) => Buffer.from(u).toString('base64'), T = { ad: 'Bt', yardimciAcik: b64(k.publicKey) }
test('az yer uyarısı 2 GB altında; bildirmeyen tahtada yok', () => {
  assert.equal(azYerYazi(1434), 'Tahtada 1,4 GB yer kaldı. Gelen klasörünü temizleyin.')
  for (const x of [2048, 50000, null, undefined]) assert.equal(azYerYazi(x), null)
})
test('gönderme koşulları', () => {
  const d = { durum: 'bağlı', surum: '1.0.53', kilitli: false }
  assert.equal(dosyaSebep(d, T), null); assert.match(dosyaSebep({ ...d, kilitli: true }, T), /açın/); assert.match(dosyaSebep({ ...d, surum: '1.0.52' }, T), /uygulamayı güncelleyin/); assert.match(dosyaSebep({ ...d, durum: 'ulaşılamıyor' }, T), /bağlı/); assert.match(dosyaSebep(d, { ad: 'x' }), /kutu/)
  assert.ok(KOMUTLAR.includes('dosya-ac'))
})
function ortam({ kilitli, sessiz, kapan } = {}) {
  const s = { gelen: {}, kapandi: false }
  s.b = { komut: async (ad, veri) => { s.komut = [ad, veri]; return kilitli ? { ok: false, veri: { hata: 'kilitli' } } : { ok: true } } }
  s.hatKur = (o) => {
    s.hat = o; const tahta = new Aktarim({ olay: () => {}, depoAc: async ({ ad }) => { const p = []; return { var: 0, yaz: async (v) => { p.push(Buffer.from(v)); if (kapan) o.olay({ tur: 'veri', m: { t: 'kapandi', neden: 'kilit' } }) }, bitir: async () => { s.gelen[ad] = Buffer.concat(p).toString() }, birak: async () => {}, sil: async () => {} } } })
    if (!sessiz) setTimeout(() => { tahta.baglantiDegisti(async (m) => o.olay({ tur: 'veri', m })); o.olay({ tur: 'bagli', yol: 'p2p' }) })
    return { gonder: async (m) => { tahta.veriGeldi(m) }, kapat: () => { s.kapandi = true } }
  }
  return s
}
const gonder = (s, l, ek) => panelDosyaGonder({ b: s.b, t: T, dosyalar: l, hatKur: s.hatKur, peerAl: async () => null, ...ek })
test('dosyalar sırayla gider; anahtar yalnız tahtanın kutusunda, oda ondan türer', async () => {
  const s = ortam(); assert.equal(await gonder(s, [new File(['bir'], 'a.txt'), new File(['iki'], 'b.txt')]), 2)
  assert.deepEqual(s.gelen, { 'a.txt': 'bir', 'b.txt': 'iki' }); assert.equal(s.kapandi, true); assert.equal(s.komut[0], 'dosya-ac'); assert.deepEqual(Object.keys(s.komut[1]), ['kutu'])
  const a = kutudanAl(s.komut[1].kutu, b64(k.secretKey)).anahtar; assert.equal(a, b64(s.hat.anahtar)); assert.equal(s.hat.oda, await odaAdi(s.hat.anahtar)); assert.ok(!JSON.stringify(s.komut).includes(a))
})
test('kilitli tahta, kurulamayan hat ve aktarımda kilitlenme anlaşılır hata verir', async () => {
  await assert.rejects(gonder(ortam({ kilitli: true }), [new File(['x'], 'a')]), { kod: 'kilitli' })
  const s = ortam({ sessiz: true }); await assert.rejects(gonder(s, [new File(['x'], 'a')], { baglanMs: 50 }), { kod: 'baglanamadi' }); assert.equal(s.kapandi, true)
  await assert.rejects(gonder(ortam({ kapan: true }), [new File(['x'], 'a')]), { kod: 'kapandi' }); assert.equal(dosyaHataYazi({ kod: 'kapandi' }), 'tahta kilitlendi')
})
