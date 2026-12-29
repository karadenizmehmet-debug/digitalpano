// Mehmet Karadeniz, 2026-2027
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { yansitYazi } from '../src/tahta/yansit.js'

test('yansıtma yazısı: kurulu ya da bilinmeyende yok, ötekilerde var', () => {
  for (const x of ['kuruldu', null, undefined, 'toString', {}]) assert.equal(yansitYazi(x), null)
  for (const x of ['kuruluyor', 'internet', 'bagimlilik', 'cakisma', 'mimari', 'paket-yok']) assert.match(yansitYazi(x), /^Ekran yansıtma/)
})
