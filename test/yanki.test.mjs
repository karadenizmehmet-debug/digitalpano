// Mehmet Karadeniz, 2026-2027
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { yankiKutusu } from '../src/lib/yanki.js'

test('yankiKutusu: yazılan değer, sunucu akışı takılıyken de dinleyiciye gider; kapatınca gitmez', () => {
  const k = yankiKutusu(), a = [], b = []
  let sunucu, kapandi = 0
  const kapatA = k.dinle((v) => a.push(v), (cb) => { sunucu = cb; return () => kapandi++ })
  k.dinle((v) => b.push(v), () => () => {})
  sunucu(1); k.yay(2)
  assert.deepEqual([a, b], [[1, 2], [2]])
  kapatA(); k.yay(3)
  assert.deepEqual([a, b, kapandi], [[1, 2], [2, 3], 1])
})
