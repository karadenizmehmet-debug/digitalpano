// Kilitsiz tahta yoklaması ve ortak gönderim sırası (v2.87). Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { selamTara, selamSonucu, sessizSay } from '../src/tahta/betikOkul.js'
import { yerAl, yerBirak } from '../src/tahta/hatSirasi.js'

const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const yanit = () => new Response('', { status: 200 })
const asili = (o) => new Promise((_, red) => o.signal.addEventListener('abort', () => red(new Error('iptal'))))

test('selamTara: açık tahtanın sonucu kapalıları beklemez', async () => {
  const bas = Date.now(), gelen = {}
  await selamTara('o', ['a-111', 'b-111', 'c-111'], { sureMs: 300, getir: (u, o) => (u.endsWith('c-111') ? Promise.resolve(yanit()) : asili(o)), biri: (t, ok) => { gelen[t] = [ok, Date.now() - bas] } })
  assert.equal(gelen['c-111'][0], true); assert.ok(gelen['c-111'][1] < 150)
  assert.equal(gelen['a-111'][0], false); assert.equal(gelen['b-111'][0], false)
})
test('selamTara: ölü dinlemenin yuttuğu tek selam tahtayı açık göstermez', async () => {
  let n = 0; const l = []
  const r = await selamTara('o', ['d-111'], { sureMs: 100, getir: (u, o) => (n++ ? asili(o) : Promise.resolve(yanit())), biri: (t, ok) => l.push(ok) })
  assert.deepEqual(r, { 'd-111': false }); assert.deepEqual(l, [true, false])
})
test('selamSonucu: hiç bilinmeyen tahta ilk yanıtsız yoklamada kapalı yazılmaz, ikincide yazılır', () => {
  const b = [{ tahta: 'a', zaman: 1 }]
  let s = sessizSay({}, { a: false }); assert.equal(selamSonucu({ a: false }, b, 5e6, {}, s).a, undefined)
  assert.equal(selamSonucu({ a: false }, b, 5e6, { a: 4990000 }, s).a, false)   // panelden kapatıldı
  s = sessizSay(s, { a: false }); assert.equal(selamSonucu({ a: false }, b, 5e6, {}, s).a, false)
})
test('ortak sıra: yoklamalar 3 yer kullanır, komut beklemez, öncelikli olan önce geçer', async () => {
  const gecen = []
  for (let i = 0; i < 3; i++) await yerAl(0.5)
  const al = (ad, o) => yerAl(o).then(() => gecen.push(ad))
  al('seyrek', 0); al('yoklama', 1); al('bilinen', 1.5)
  await bekle(5); assert.deepEqual(gecen, [])
  await yerAl(2); yerBirak(); await bekle(5); assert.deepEqual(gecen, [])   // dördüncü yer komutun
  for (const ad of ['bilinen', 'yoklama', 'seyrek']) { yerBirak(); await bekle(5); assert.equal(gecen.at(-1), ad) }
  yerBirak(); yerBirak(); yerBirak()
})
