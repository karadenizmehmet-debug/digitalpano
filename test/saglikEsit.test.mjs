import test from 'node:test'
import assert from 'node:assert/strict'
import { KAYIT_SINIRI, saglikCoz, saglikFarki, saglikPaketle } from '../src/tahta/saglikEsit.js'
const S = 1800000000000, g = 86400000, o = (zaman, n = 1) => ({ v: { n }, zaman })
test('telefonda ölçülen bilgisayara gelir, yenisi kazanır', () => {
  const f = saglikFarki({ a: o(S - 50), b: o(S - 10), c: o(S - 5) }, { a: o(S - 20, 2), b: o(S - 40), d: o(S - 1) }, S)
  assert.deepEqual(Object.keys(f.al).sort(), ['a', 'd']); assert.equal(f.al.a.v.n, 2)
  assert.deepEqual(Object.keys(f.ver).sort(), ['b', 'c'])
})
test('aynı ölçüm yeniden yazılmaz, 7 günden eskisi ve bozuk kayıt taşınmaz', () => {
  assert.deepEqual(saglikFarki({ a: o(S), b: o(S - 8 * g), e: {} }, { a: o(S), c: o(S - 8 * g) }, S), { al: {}, ver: {} })
})
test('paketleme iç içe diziyi korur, bozuk ve çok büyük kaydı atar', () => {
  const l = { 'b:x': { v: { ani: [[1, 2], [3]] }, zaman: S } }
  assert.deepEqual(saglikCoz(saglikPaketle(l)), l)
  assert.deepEqual(saglikPaketle({ a: { v: 'x'.repeat(KAYIT_SINIRI + 1), zaman: S } }), {})
  assert.deepEqual(saglikCoz({ a: { v: '{', zaman: S } }), {}); assert.deepEqual(saglikCoz(undefined), {})
})
