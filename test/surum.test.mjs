// Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { anaBetik, yenilenmeli } from '../src/lib/surum.js'

test('anaBetik: yayındaki sayfanın derlenmiş ana betiği', () => {
  assert.equal(anaBetik('<script type="module" crossorigin src="/assets/main-cffkFJ4t.js"></script>', 'main'), '/assets/main-cffkFJ4t.js')
  assert.equal(anaBetik('<script src="/assets/ac-X1.js"></script>', 'main'), null)
  assert.equal(anaBetik('', 'main'), null)
})
test('yenilenmeli: yalnız ikisi de biliniyor, farklı ve bu sürüm için daha önce yenilenmemişse', () => {
  assert.equal(yenilenmeli('/assets/main-a.js', '/assets/main-b.js', null), true)
  assert.equal(yenilenmeli('/assets/main-a.js', '/assets/main-b.js', '/assets/main-b.js'), false)
  assert.equal(yenilenmeli('/assets/main-a.js', '/assets/main-a.js', null), false)
  assert.equal(yenilenmeli(null, '/assets/main-b.js', null), false)
  assert.equal(yenilenmeli('/assets/main-a.js', null, null), false)
})
