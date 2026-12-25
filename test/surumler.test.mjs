// Yayındaki tahta sürümleri. Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { eskiSayisi, paketAdi, paketIndir, surumListesi, surumListesiCoz, usbPaketAdresi } from '../src/tahta/surumler.js'
import { betikDosyaSurum, betikDosyasiAyikla } from '../src/tahta/betikOkul.js'

const ozet = (b) => createHash('sha256').update(b).digest('hex')
const s = (surum, betik = '2.8.4', ek = {}) => ({ surum, betik, boyut: 3, sha256: ozet('abc'), tarih: '', not: '', ...ek })

test('liste: en yeni başta, bozuk satır atılır, liste yoksa boş', async () => {
  assert.deepEqual(surumListesiCoz({ surumler: [s('1.0.9'), s('1.0.43'), s('../x'), { surum: '1.0.50' }, null] }).map((x) => x.surum), ['1.0.43', '1.0.9'])
  assert.deepEqual(surumListesiCoz(null), [])
  // Site bilinmeyen yolda ana sayfayı (HTML) 200 ile döndürür
  assert.deepEqual(await surumListesi(async () => new Response('<!doctype html>')), [])
  assert.deepEqual(await surumListesi(async () => { throw new Error('ağ yok') }), [])
})
test('eski tahta sayısı: kilitli kilit sürümüyle, kilitsiz betikle; bilinmeyen sayılmaz', () => {
  const d = { a: { surum: '1.0.41' }, b: { surum: '1.0.43' }, c: {} }
  assert.equal(eskiSayisi(s('1.0.43'), [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], d, [{ betik: '2.8.2' }, { betik: '2.8.4' }, { betik: '?' }]), 2)
  assert.equal(eskiSayisi(undefined, [{ id: 'a' }], d, []), 0)
})
test('USB paketi adresi iş akışının ürettiği adla aynı', () => {
  assert.equal(usbPaketAdresi('1.0.43'), 'https://github.com/karadenizmehmet-debug/tahta-kilit/releases/download/v1.0.43/Kilit-Pano-USB-1.0.43.zip')
})
test('paket indirme: özet tutmazsa reddedilir', async () => {
  const p = await paketIndir(s('1.0.43'), async () => new Response('abc'))
  assert.equal(p.name, 'tahta-kilit-1.0.43.tar.gz'); assert.equal(p.size, 3); assert.equal(Buffer.from(await p.arrayBuffer()).toString(), 'abc')
  await assert.rejects(paketIndir(s('1.0.43'), async () => new Response('abd')), /bozuk/)
  await assert.rejects(paketIndir(s('1.0.43'), async () => new Response('', { status: 404 })), /404/)
})
test('yayındaki liste ile dosyalar birebir tutar', async () => {
  const dizin = new URL('../public/tahta-surum/', import.meta.url)
  if (!existsSync(dizin)) return
  const ham = JSON.parse(readFileSync(new URL('liste.json', dizin), 'utf8')), l = surumListesiCoz(ham)
  assert.equal(l.length, ham.surumler.length); assert.ok(l.length >= 1 && l.length <= 3)
  assert.deepEqual(readdirSync(dizin).sort(), ['liste.json', ...l.map((x) => paketAdi(x.surum))].sort())
  for (const x of l) {
    const b = readFileSync(new URL(paketAdi(x.surum), dizin))
    assert.equal(b.length, x.boyut); assert.equal(ozet(b), x.sha256)
    assert.equal(betikDosyaSurum(new TextDecoder().decode((await betikDosyasiAyikla(new Uint8Array(b))).subarray(0, 1024))), x.betik)
  }
})
