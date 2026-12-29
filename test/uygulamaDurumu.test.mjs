import test from 'node:test'
import assert from 'node:assert/strict'
import { yeniBetikBekler, uygulamaDurumu } from '../src/tahta/surumler.js'
const L = [{ surum: '1.0.64', betik: '2.20.0' }, { surum: '1.0.63', betik: '2.19.0' }], D = (o) => { const u = uygulamaDurumu(L, o); return u && [u.tur, u.kisa] }
test('uygulama güncel mi: kilitli ve kilitsiz tahta', () => {
  assert.deepEqual(D({ kilit: '1.0.64' }), ['tamam', 'güncel ✓'])
  assert.deepEqual(D({ kilit: '1.0.63' }), ['uyari', 'güncelleme var'])
  assert.deepEqual(D({ kilit: '1.0.63', bekleyen: '1.0.64' }), ['bekliyor', 'kilitlenince güncellenecek'])
  assert.deepEqual(D({ betik: '2.20.0' }), ['tamam', 'güncel ✓'])
  assert.deepEqual(D({ betik: '2.19.0', gonderildi: true }), ['bekliyor', 'güncelleme bekliyor'])
  assert.match(uygulamaDurumu(L, { betik: '2.19.0' }).alt, /v1\.0\.63 \(betik v2\.19\.0\)/)
  assert.match(uygulamaDurumu(L, { betik: '2.10.0' }).alt, /Tahtada betik v2\.10\.0/)
  for (const o of [{}, { betik: '?' }, { kilit: undefined }]) assert.equal(D(o), null)
  assert.equal(uygulamaDurumu([], { kilit: '1.0.64' }), null)
  assert.deepEqual([{ tur: 'suruyor', alt: 'betik v2.20.0' }, { tur: 'suruyor', alt: '3 yer imi' }, { tur: 'tamam', alt: 'betik v2.20.0' }, null].map(yeniBetikBekler), [true, false, false, false])
})
