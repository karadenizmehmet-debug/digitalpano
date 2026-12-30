import test from 'node:test'
import assert from 'node:assert/strict'
import { kareUyari, OLCUM_OMRU } from '../src/tahta/kareUyari.js'

const S = 1e12, D = (o) => kareUyari(o, S).map((x) => x.is + ':' + x.tur)
test('kareUyari: sorun yoksa boş', () => {
  assert.deepEqual(D({}), [])
  assert.deepEqual(D({ saglik: { tur: 'iyi', zaman: S }, uyg: { tur: 'tamam' }, pardus: 0 }), [])
  assert.deepEqual(D({ uyg: { tur: 'bekliyor' } }), [])
})
test('kareUyari: sağlık rengi, eski ölçüm sayılmaz, üstteki uyarı kırmızıdır', () => {
  assert.deepEqual(D({ saglik: { tur: 'uyari', zaman: S } }), ['saglik:uyari'])
  assert.deepEqual(D({ saglik: { tur: 'kotu', zaman: S } }), ['saglik:kotu'])
  assert.deepEqual(D({ saglik: { tur: 'kotu', zaman: S - OLCUM_OMRU } }), [])
  assert.deepEqual(D({ sorun: true, saglik: { tur: 'uyari', zaman: S } }), ['saglik:kotu'])
})
test('kareUyari: uygulama ve Pardus tek yuvarlakta', () => {
  assert.equal(kareUyari({ uyg: { tur: 'uyari' }, pardus: 12 }, S)[0].ad, 'uygulama ve Pardus güncellemesi var')
  assert.equal(kareUyari({ pardus: 3 }, S)[0].ad, 'Pardus güncellemesi var')
  assert.deepEqual(D({ sorun: true, pardus: 3 }), ['saglik:kotu', 'guncelleme:uyari'])
})
