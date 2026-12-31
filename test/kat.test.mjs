import test from 'node:test'
import assert from 'node:assert/strict'
import { binaKatlari, katGrupla, katYaz, katYazi } from '../src/tahta/kat.js'

test('tahtanın katı: yazılır, silinir, değişmezse aynı nesne döner', () => {
  const a = { x: 1 }, b = katYaz(a, { 'o-1': '2', 'o-2': 'zemin', 'o-3': '99' })
  assert.deepEqual(b, { x: 1, katlar: { 'o-1': '2', 'o-2': 'zemin' } })
  assert.deepEqual(['o-1', 'o-2', 'o-3'].map((i) => katYazi(b, i)), ['2. kat', 'Zemin kat', ''])
  assert.equal(katYaz(b, { 'o-1': '2', 'o-9': '' }), b)
  assert.deepEqual(katYaz(b, { 'o-1': '' }).katlar, { 'o-2': 'zemin' })
  assert.equal(katYazi({}, 'o-1'), '')
})

test('katlara ayırma: bodrumdan yukarı, katsız sonda, aynı katta sıra değişmez', () => {
  const ayar = { katlar: { a: '2', c: 'zemin', d: 'bodrum', e: '1', f: '2' } }
  assert.deepEqual(katGrupla(['a', 'b', 'c', 'd', 'e', 'f'], ayar, (x) => x),
    [['Bodrum kat', ['d']], ['Zemin kat', ['c']], ['1. kat', ['e']], ['2. kat', ['a', 'f']], ['Katı belirtilmemiş', ['b']]])
  assert.deepEqual(katGrupla(['b', 'a'], {}, (x) => x), [['', ['b', 'a']]])
  assert.deepEqual(katGrupla([], ayar, (x) => x), [])
})

test('binaKatlari: üst kat başta, bodrum altta, katsızlar en sonda', () => {
  const ayar = { katlar: { a: 'bodrum', b: '2', c: 'zemin', d: '1' } }, l = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })), k = (x) => x.id
  assert.deepEqual(binaKatlari(l, ayar, k).map(([ad, t]) => [ad, t.map(k).join()]), [['2. kat', 'b'], ['1. kat', 'd'], ['Zemin kat', 'c'], ['Bodrum kat', 'a'], ['', 'e']])
  assert.deepEqual(binaKatlari(l, {}, k).map(([ad, t]) => [ad, t.length]), [['', 5]])
  assert.deepEqual(binaKatlari([], {}, k), [])
})
