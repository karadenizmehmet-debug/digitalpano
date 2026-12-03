// Öğretmen QR sayfası (/ac). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { adresCoz, kodHesapla } from '../public/ac-kod.js'
import { validSlug, okulFromPath } from '../src/lib/okul.js'

test('adresCoz', () => {
  assert.deepEqual(adresCoz('#t=nnihoo-6a&n=0123456789abcdef'), { t: 'nnihoo-6a', n: '0123456789abcdef' })
  assert.equal(adresCoz(''), null)
  assert.equal(adresCoz('#t=a'), null)
  assert.equal(adresCoz('#t=a&n=zz'), null)
  assert.equal(adresCoz('#t=' + 'a'.repeat(200) + '&n=00'), null)
})
test('kod tahta ile aynı', async () => {
  assert.equal(await kodHesapla('2468', 'nnihoo-6a', '0123456789abcdef'), '330175')
})
test('ac okul adresi olamaz', () => {
  assert.equal(validSlug('ac'), false)
  assert.equal(okulFromPath('/ac', '/'), '')
})
