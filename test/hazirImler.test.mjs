import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { HAZIR_IMLER, okulImleri } from '../src/tahta/betik.js'
import { yerImleriTemiz } from '../src/tahta/protokol.js'

test('hazır yer imleri okul kendi listesini kaydedene dek görünür', () => {
  assert.deepEqual(HAZIR_IMLER.map((x) => x.ad), ['EBA', 'YouTube', 'MEBİ'])
  assert.deepEqual(yerImleriTemiz(HAZIR_IMLER), HAZIR_IMLER)
  const l = [{ ad: 'A', url: 'https://a.tr' }]
  assert.equal(okulImleri({ yerImleri: { o: l } }, 'o'), l)
  assert.equal(okulImleri({ yerImleri: { o: l } }, 'p'), HAZIR_IMLER)
  assert.deepEqual(okulImleri({ yerImleri: { o: [] } }, 'o'), [])
})
const betik = new URL('../../tahta-ayar-betik/tahta-kurulum.sh', import.meta.url)
test('betiğin ilk kurulum listesiyle aynı', { skip: !existsSync(betik) }, () => {
  const m = /^YER_IMLERI='([^']*)'/m.exec(readFileSync(betik, 'utf8'))
  assert.equal(m[1], HAZIR_IMLER.map((x) => x.ad + '|' + x.url).join('\n'))
})
