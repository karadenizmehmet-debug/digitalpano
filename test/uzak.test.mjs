// Mehmet Karadeniz, 2026-2027
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ciftDokunma } from '../src/tahta/uzakGoruntu.js'
import { gecDestekli, uzakSebep } from '../src/tahta/uzakPanel.js'

test('çift dokunma: parmak kaysa da sayılır, geç ya da uzak dokunma sayılmaz', () => {
  const a = { t: 1000, x: 100, y: 100 }
  assert.equal(ciftDokunma(a, { t: 1400, x: 118, y: 90 }), true); assert.equal(ciftDokunma(a, { t: 1501, x: 100, y: 100 }), false)
  assert.equal(ciftDokunma(a, { t: 1200, x: 140, y: 100 }), false); assert.equal(ciftDokunma(null, a), false)
})
test('beklemeden bağlan 1.0.80 ister', () => { assert.deepEqual(['1.0.79', '1.0.80', '1.1.0', '', null].map(gecDestekli), [false, true, true, false, false]) })
test('uzaktan bağlanma 1.0.73 ve bağlı tahta ister', () => {
  const t = { yardimciAcik: 'x' }, d = { durum: 'bağlı', surum: '1.0.73', kilitli: true }
  assert.equal(uzakSebep(d, t), null); assert.match(uzakSebep({ ...d, surum: '1.0.72' }, t), /güncelleyin/); assert.match(uzakSebep({ ...d, durum: 'kopuk' }, t), /bağlı/); assert.match(uzakSebep(d, {}), /kutu/)
})
