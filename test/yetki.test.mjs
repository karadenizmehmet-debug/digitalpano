import test from 'node:test'
import assert from 'node:assert/strict'
import { MENULER, hepsi, izinliBirlestir, sadelestir, seviye, yazilirAlanlar, yetkiOzeti } from '../src/lib/yetki.js'

test('yetki yoksa her şey açık, sınırlıda bilinmeyen menü gizli', () => {
  assert.equal(seviye(null, 'news'), 'yaz')
  assert.equal(seviye({ news: 'gor' }, 'news'), 'gor')
  assert.equal(seviye({ news: 'gor' }, 'duy'), 'yok')
  assert.equal(sadelestir(hepsi('yaz')), null)
  assert.equal(Object.keys(sadelestir({ news: 'yaz' })).length, MENULER.length)
})
test('yazılır alanlar yalnız değiştirebildiği menülerden gelir', () => {
  assert.equal(yazilirAlanlar(null), null)
  assert.deepEqual(yazilirAlanlar({ duy: 'yaz', al: 'gor' }), ['rev', 'anns'])
  assert.deepEqual(yazilirAlanlar({ news: 'yaz', fsa: 'yaz' }), ['rev', 'mods', 'fsa'])
  assert.deepEqual(yazilirAlanlar(hepsi('gor')), [])
  assert.equal(yazilirAlanlar({ bak: 'yaz' }), null)
})
test('izinsiz alan sunucudaki gibi kalır', () => {
  const s = { name: 'A', anns: [1], al: { on: true }, rev: 1 }
  assert.deepEqual(izinliBirlestir(s, { name: 'X', anns: [2], al: { on: false }, rev: 2 }, ['rev', 'anns']), { name: 'A', anns: [2], al: { on: true }, rev: 2 })
  assert.equal(s.rev, 1)
})
test('özet', () => {
  assert.equal(yetkiOzeti(null), 'Her şeyi değiştirir')
  assert.equal(yetkiOzeti({ news: 'yaz', duy: 'yaz', al: 'gor' }), '2 menüyü değiştirir, 1 menüyü görür')
})
