// Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { agAdresi, agFarki, baslatilabilir, baslatmaPlani } from '../src/tahta/uyandir.js'
import { KOMUTLAR } from '../src/tahta/protokol.js'

const M = (n) => '00:09:df:91:4a:4' + n
const ag = (n, ip, wol = 'acik') => ({ mac: M(n), ip, wol })
const L = [{ id: 'a', okul: 'o' }, { id: 'b', okul: 'o' }, { id: 'c', okul: 'o' }, { id: 'x', okul: 'diger' }]
const K = { a: { mac: M(1), ag: '10.42.46.192/26', wol: 'acik' }, b: { mac: M(2), ag: '10.42.46.192/26', wol: 'acik' }, c: { mac: M(3), ag: '10.42.46.128/26', wol: 'acik' } }

test('uyandir komutu protokolde', () => assert.ok(KOMUTLAR.includes('uyandir')))
test('agAdresi', () => {
  assert.equal(agAdresi('10.42.46.244/26'), '10.42.46.192/26'); assert.equal(agAdresi('10.42.46.130/26'), '10.42.46.128/26')
  assert.equal(agAdresi('192.168.1.7/24'), '192.168.1.0/24'); assert.equal(agAdresi('255.255.255.255/32'), '255.255.255.255/32')
  for (const x of [null, '', '10.0.0.1', '10.0.0.300/24', '10.0.0.1/33', '10.0.0.1/0']) assert.equal(agAdresi(x), null)
})
test('agFarki: yalnız değişince yazılır (Firestore kotası)', () => {
  const d = (g) => ({ a: { durum: 'bağlı', ag: g } })
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.244/26'))), { a: K.a })
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.200/26')), K), {})            // aynı ağ, başka IP
  assert.deepEqual(agFarki(L, d(ag(1, null, null)), K), {})                   // açılışta ağ yok: kayıt kalır
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.244/26', null))), {})         // sonuç gelmeden yazılmaz
  assert.deepEqual(agFarki(L, d(ag(1, '10.42.46.130/26')), K), { a: { ...K.a, ag: '10.42.46.128/26' } })
  assert.deepEqual(agFarki(L, d(null), K), {})                                 // eski sürüm tahta
  assert.deepEqual(agFarki(L, { a: { durum: 'ulaşılamıyor', ag: ag(5, '1.1.1.1/8') } }, K), {})
})
test('baslatilabilir: gönderen aynı okulda, aynı ağda ve bağlı olmalı', () => {
  const b = { durum: 'bağlı', ag: ag(2, '10.42.46.201/26') }
  assert.deepEqual(baslatilabilir(L[0], L, { b }, K), { gonderen: 'b', mac: M(1) })
  assert.deepEqual(baslatilabilir(L[0], L, { b: { ...b, durum: 'ulaşılamıyor' } }, K), { sebep: 'gonderen-yok' })
  assert.deepEqual(baslatilabilir(L[0], L, { x: b }, K), { sebep: 'gonderen-yok' })
  assert.deepEqual(baslatilabilir(L[0], L, { c: { durum: 'bağlı', ag: ag(3, '10.42.46.130/26') } }, K), { sebep: 'gonderen-yok' })
  assert.deepEqual(baslatilabilir(L[0], L, { b: { durum: 'bağlı', ag: null } }, K), { sebep: 'gonderen-yok' })
  assert.deepEqual(baslatilabilir(L[0], L, { b }, {}), { sebep: 'bilinmiyor' })
  assert.deepEqual(baslatilabilir(L[0], L, { b }, { a: { ...K.a, wol: 'destek-yok' } }), { sebep: 'desteksiz' })
})
test('baslatmaPlani: gönderen başına tek komut, olmayanlar sebebiyle', () => {
  const l = [...L, { id: 'e', okul: 'o' }], k = { ...K, e: { ...K.a, mac: M(5) } }
  assert.deepEqual(baslatmaPlani([l[0], l[2], l[4]], l, { b: { durum: 'bağlı', ag: ag(2, '10.42.46.201/26') } }, k),
    { isler: [{ gonderen: 'b', idler: ['a', 'e'], macler: [M(1), M(5)] }], olmayan: [{ id: 'c', sebep: 'gonderen-yok' }] })
})
