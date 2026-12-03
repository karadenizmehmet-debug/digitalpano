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

import { kasaKilitle, kasaAc, gizliGecerli } from '../src/tahta/kasa.js'
test('kasa: parolayla gidip gelir, yanlış parola reddedilir', async () => {
  const k = anahtarUret()
  const j = await kasaKilitle(k.gizli, 'gizli-parola')
  assert.ok(!j.includes(k.gizli))
  assert.equal(await kasaAc(j, 'gizli-parola'), k.gizli)
  await assert.rejects(() => kasaAc(j, 'yanlis'), /parola/)
  await assert.rejects(() => kasaAc('{bozuk', 'x'))
})
test('gizliGecerli', () => {
  assert.equal(gizliGecerli(anahtarUret().gizli), true)
  assert.equal(gizliGecerli(anahtarUret().acik), false)
  assert.equal(gizliGecerli('???'), false)
})

import { KomutSayaci } from '../src/tahta/baglanti.js'
import { zarfYap, zarfCoz, yeniKutu } from '../src/tahta/role.js'
test('KomutSayaci: merhabadan meydan okuma alır, sıra artar, yeni merhaba sıfırlar', () => {
  const s = new KomutSayaci('okul-1')
  assert.throws(() => s.govde('ac'))
  s.merhabaAl({ t: 'merhaba', meydanOkuma: 'm1' })
  assert.deepEqual(s.govde('ac'), { komut: 'ac', hedef: 'okul-1', meydanOkuma: 'm1', sira: 1, veri: {} })
  assert.equal(s.govde('kilitle', { a: 1 }).sira, 2)
  s.merhabaAl({ t: 'merhaba', meydanOkuma: 'm2' })
  assert.equal(s.govde('ac').sira, 1)
})
test('role zarfı', () => {
  const k = yeniKutu()
  assert.match(k, /^panel-[0-9a-f]{16}$/)
  assert.deepEqual(zarfCoz(zarfYap('a', { t: 'x' })), { kimden: 'a', m: { t: 'x' } })
  assert.equal(zarfCoz('bozuk'), null)
  assert.equal(zarfCoz('{"m":1}'), null)
})

import { yanitYap, parcaTamamYap, durumYap, merhabaYap } from '../src/tahta/protokol.js'
import { gelenDogrula } from '../src/tahta/baglanti.js'
test('gelenDogrula: imza, nonce, meydan okuma, sıra', () => {
  const t = anahtarUret(), b = anahtarUret()
  const s = new KomutSayaci('x'); s.merhabaAl({ meydanOkuma: 'm' }); s.govde('ac')
  const mh = merhabaYap({ tahta: 'x', surum: '1', meydanOkuma: 'm2', panelNonce: 'n' }, t.gizli)
  assert.equal(gelenDogrula(mh, t.acik, s, 'n').tur, 'merhaba')
  assert.equal(gelenDogrula(mh, t.acik, s, 'baska'), null)
  assert.equal(gelenDogrula(mh, b.acik, s, 'n'), null)
  assert.equal(gelenDogrula(yanitYap({ meydanOkuma: 'm', sira: 1, ok: true }, t.gizli), t.acik, s, 'n').tur, 'yanit')
  assert.equal(gelenDogrula(yanitYap({ meydanOkuma: 'eski', sira: 1, ok: true }, t.gizli), t.acik, s, 'n'), null)
  assert.equal(gelenDogrula({ t: 'yanit', ok: true }, t.acik, s, 'n'), null)
  assert.equal(gelenDogrula(parcaTamamYap({ meydanOkuma: 'm', no: 0, ok: true }, t.gizli), t.acik, s, 'n').tur, 'parca-tamam')
  assert.equal(gelenDogrula(durumYap({ tahta: 'x', surum: '1', kilitli: true, ekran: true, calismaSuresi: 1, meydanOkuma: 'eski' }, t.gizli), t.acik, s, 'n'), null)
  assert.equal(gelenDogrula(durumYap({ tahta: 'x', surum: '1', kilitli: true, ekran: true, calismaSuresi: 1, meydanOkuma: 'm' }, t.gizli), t.acik, s, 'n').tur, 'durum')
})
