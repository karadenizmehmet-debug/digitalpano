// Tahta Kilit paneli: ortak kripto ve kasa. Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { pinAnahtari, kodHesapla, qrAdresi } from '../src/tahta/ogretmen.js'
import { anahtarUret } from '../src/tahta/imza.js'
import { komutYap, komutCoz } from '../src/tahta/protokol.js'

test('öğretmen kodu tahta ile aynı (sabit örnek)', async () => {
  assert.equal(await kodHesapla(await pinAnahtari('2468'), 'nnihoo-6a', '0123456789abcdef'), '330175')
  assert.equal(qrAdresi('a-1', 'ff'), 'https://digitalpano-84947.web.app/ac#t=a-1&n=ff')
})
test('komut imzası gidip gelir', () => {
  const k = anahtarUret(), g = { komut: 'ac', hedef: 'x', meydanOkuma: 'm', sira: 1, veri: {} }
  assert.deepEqual(komutCoz(komutYap(g, k.gizli), k.acik), { t: 'komut', ...g })
})
