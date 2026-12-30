import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sadeYazi, surumYazi, yeniBetikBekler, uygulamaDurumu } from '../src/tahta/surumler.js'
const L = [{ surum: '1.0.64', betik: '2.20.0' }, { surum: '1.0.63', betik: '2.19.0' }], D = (o) => { const u = uygulamaDurumu(L, o); return u && [u.tur, u.kisa] }
test('uygulama güncel mi: kilitli ve kilitsiz tahta', () => {
  assert.deepEqual(D({ kilit: '1.0.64' }), ['tamam', 'güncel ✓'])
  assert.deepEqual(D({ kilit: '1.0.63' }), ['uyari', 'güncelleme var'])
  assert.deepEqual(D({ kilit: '1.0.63', bekleyen: '1.0.64' }), ['bekliyor', 'kilitlenince güncellenecek'])
  assert.deepEqual(D({ betik: '2.20.0' }), ['tamam', 'güncel ✓'])
  assert.deepEqual(D({ betik: '2.19.0', gonderildi: true }), ['bekliyor', 'güncelleme bekliyor'])
  assert.match(uygulamaDurumu(L, { betik: '2.19.0' }).alt, /sürüm: 1\.0\.63$/)
  assert.match(uygulamaDurumu(L, { betik: '2.10.0' }).alt, /sürüm: 1\.0\.51$/)
  for (const o of [{}, { betik: '?' }, { kilit: undefined }]) assert.equal(D(o), null)
  assert.equal(uygulamaDurumu([], { kilit: '1.0.64' }), null)
  assert.deepEqual([{ tur: 'suruyor', alt: 'betik v2.20.0' }, { tur: 'suruyor', alt: '3 yer imi' }, { tur: 'tamam', alt: 'betik v2.20.0' }, null].map(yeniBetikBekler), [true, false, false, false])
})
test('panelde tek numara: betik sürümü uygulama sürümüne çevrilir', () => {
  assert.deepEqual(['2.20.0', '2.8.6', '2.15.3', '2.5.1', '?', null].map(surumYazi), ['1.0.65', '1.0.46', '1.0.59', '1.0.43 öncesi', 'bilinmiyor', 'bilinmiyor'])
  assert.equal(sadeYazi('betik zaten v2.8.6, Chrome ✓, betik v2.20.0'), 'uygulama zaten 1.0.46, Chrome ✓, uygulama 1.0.65')
  assert.equal(sadeYazi(null), '')
})
test('yayındaki her sürüm betik tablosunda', () => {
  // Betiği değişmeyen sürümler aynı betiği taşır (1.0.64 ve 1.0.65): tablo en yenisini gösterir
  const l = JSON.parse(readFileSync(new URL('../public/tahta-surum/liste.json', import.meta.url))).surumler
  for (const s of l) assert.equal(surumYazi(s.betik), l.find((x) => x.betik === s.betik).surum)
})
