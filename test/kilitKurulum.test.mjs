import test from 'node:test'
import assert from 'node:assert/strict'
import { kilitKurulumDurumu } from '../src/tahta/betikOkul.js'

const T = 1e12, dk = 60000
const D = (gecen, ek = {}, k = {}) => { const v = kilitKurulumDurumu({ bas: T, ...k }, { simdi: T + gecen, ...ek }); return v && v.tur + ' ' + v.baslik }

test('panelden kilit kurma: geri sayım, kuruluyor, onay, kuruldu', () => {
  assert.equal(kilitKurulumDurumu(undefined, {}), null)
  assert.equal(D(5000), 'suruyor Kilit kurulacak')
  assert.equal(D(5000, { d: { durum: 'bağlı' } }), 'suruyor Kilit kurulacak', 'geri sayımda eski bağlantı kaydı bitti sayılmaz')
  assert.equal(D(3 * dk, { acik: true }), 'suruyor Kilit kuruluyor · 3 dk oldu')
  assert.equal(D(3 * dk, { d: { kimlik: {} } }), 'uyari Kilit kuruldu, onayınız bekleniyor')
  assert.equal(D(3 * dk, { d: { durum: 'bağlı' } }), 'tamam Kilit kuruldu ✓')
})
test('panelden kilit kurma: sonuç gelmezse ve süresi geçince', () => {
  assert.equal(D(11 * dk, { acik: true }), 'hata Kilit kurulmamış görünüyor')
  assert.equal(D(11 * dk, { acik: false }), 'uyari Kurulumun sonucu gelmedi')
  assert.equal(D(20 * dk, {}, { bitti: T + 3 * dk }), 'tamam Kilit kuruldu ✓')
  assert.equal(D(40 * dk, {}, { bitti: T + 3 * dk }), null)
  assert.equal(D(25 * 60 * dk, { acik: true }), null)
})
