import test from 'node:test'
import assert from 'node:assert/strict'
import { katYaz, katYazi } from '../src/tahta/kat.js'

test('tahtanın katı: yazılır, silinir, değişmezse aynı nesne döner', () => {
  const a = { x: 1 }, b = katYaz(a, { 'o-1': '2', 'o-2': 'zemin', 'o-3': '99' })
  assert.deepEqual(b, { x: 1, katlar: { 'o-1': '2', 'o-2': 'zemin' } })
  assert.deepEqual(['o-1', 'o-2', 'o-3'].map((i) => katYazi(b, i)), ['2. kat', 'Zemin kat', ''])
  assert.equal(katYaz(b, { 'o-1': '2', 'o-9': '' }), b)
  assert.deepEqual(katYaz(b, { 'o-1': '' }).katlar, { 'o-2': 'zemin' })
  assert.equal(katYazi({}, 'o-1'), '')
})
