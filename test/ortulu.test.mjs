// Mehmet Karadeniz, 2026-2027
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ortulu } from '../src/lib/util.js'

test('ortulu: gece saati yalnız kendi sahnesindeki listeleri durdurur', () => {
  const el = (gece) => ({ closest: (s) => s === '.stage' ? { querySelector: (q) => q === ':scope > .nmo' && gece ? {} : null } : null })
  assert.equal(ortulu(el(true)), true)
  assert.equal(ortulu(el(false)), false)
  assert.equal(ortulu({ closest: () => null }), false)
})
