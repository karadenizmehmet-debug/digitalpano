// Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { dersIletim, dersSaatiKoy, esitlemeler } from '../src/tahta/onay.js'

const pano = (rows) => ({ mods: [{ type: 'cd', data: { rows: 'x' } }, { type: 'bell', data: { rows } }] })
const Z = '08:40-09:20 1. Ders\n09:35-10:15 2. Ders'
test('dersSaatiKoy: okul başına sürüm artar, aynı saat yeni sürüm açmaz, öbür ayarlar ve okullar korunur', () => {
  const a = { sure: { surum: 3 }, ders: { b: { surum: 7, satirlar: 'q' } } }, r = dersSaatiKoy(a, 'pano', pano(Z + '\nbozuk satır\n'))
  assert.deepEqual(r.ayar, { sure: { surum: 3 }, ders: { b: { surum: 7, satirlar: 'q' }, pano: { surum: 1, satirlar: Z } } })
  assert.equal(a.ders.pano, undefined)
  assert.equal(dersSaatiKoy(r.ayar, 'pano', pano(Z)).ayni, true)
  assert.equal(dersSaatiKoy(r.ayar, 'pano', pano('09:00-09:40 1. Ders')).ayar.ders.pano.surum, 2)
  assert.equal(dersSaatiKoy({}, 'pano', pano(Z)).ayar.ders.pano.surum, 1)
})
test('dersSaatiKoy: zil yoksa, belge yoksa ya da çok uzunsa hata', () => {
  for (const p of [null, {}, { mods: [] }, pano(''), pano('yok'), pano(Array(31).fill('08:40-09:20 x').join('\n'))]) assert.ok(dersSaatiKoy({}, 'pano', p).hata)
})
test('esitlemeler: ders saatleri yalnız sürümü geride kalan ve komutu tanıyan tahtaya bir kez gider', () => {
  const ders = { surum: 2, satirlar: Z }
  assert.deepEqual(esitlemeler({ dersSurum: 0 }, { ders }, {}), [['ders-ayar', ders]])
  for (const d of [{ dersSurum: 2 }, {}, { dersSurum: null }]) assert.deepEqual(esitlemeler(d, { ders }, {}), [])
  assert.deepEqual(esitlemeler({ dersSurum: 0 }, {}, {}), [])
})
test('dersIletim: alan, bekleyen ve eski sürümlü tahtalar', () => {
  assert.deepEqual(dersIletim({ surum: 2 }, [2, 3, 1, undefined, null]), { alan: 2, eski: 1, bekleyen: 2 })
})
