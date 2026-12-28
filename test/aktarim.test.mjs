// Mehmet Karadeniz, 2026-2027
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { Aktarim, aktarimKimligi } from '../src/tahta/aktarim.js'

const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
// Bellekte depo: raf, süreç kapanıp açılsa da kalan "disk"tir.
function depoYap(raf, { hata } = {}) {
  return async ({ id, ad }) => {
    const k = raf.get(id) || { ad, v: [], n: 0 }; raf.set(id, k)
    return {
      var: k.n,
      async yaz(b) { if (hata && k.n + b.length > hata.sinir) throw Object.assign(new Error('dolu'), { kod: 'yer-yok' }); k.v.push(Uint8Array.from(b)); k.n += b.length },
      async bitir() { k.bitti = Buffer.concat(k.v); return { yol: ad } },
      async birak() { k.birakildi = true }, async sil() { raf.delete(id); k.silindi = true },
    }
  }
}
const dosya = (v, id = 'd1') => ({ id, ad: 'deneme.pdf', boyut: v.length, tur: '', dilim: async (a, b) => v.subarray(a, b) })
function ikili({ raf = new Map(), parca = 64 * 1024, hata, azami, ara } = {}) {
  const olay = [], a = new Aktarim({ parca, olay: (o) => olay.push(['a', o]), depoAc: depoYap(new Map()) }), b = new Aktarim({ parca, azami, olay: (o) => olay.push(['b', o]), depoAc: depoYap(raf, { hata }) })
  const bagla = () => {
    let acik = true
    const yol = (h, y) => async (m) => { if (!acik) throw new Error('koptu'); if (ara && (await ara(m, y)) === 'kes') { kes(); throw new Error('koptu') } if (!acik) throw new Error('koptu'); h.veriGeldi(m.v ? { ...m, v: Uint8Array.from(m.v) } : { ...m }) }
    const kes = () => { if (!acik) return; acik = false; a.baglantiDegisti(null); b.baglantiDegisti(null) }
    a.baglantiDegisti(yol(b, 'ab')); b.baglantiDegisti(yol(a, 'ba')); return kes
  }
  return { a, b, raf, olay, bagla }
}
test('0 bayt, 1 bayt, tam parça katı ve 3 MB dosya bayt bayt aynı gelir', async () => {
  for (const n of [0, 1, 128 * 1024, 3 * 1024 * 1024 + 7]) {
    const s = ikili(), v = randomBytes(n); s.bagla()
    assert.equal(await s.a.dosyaGonder(dosya(v)), 'tamam')
    assert.deepEqual(s.raf.get('d1').bitti, v)
    assert.ok(s.olay.some(([k, o]) => k === 'b' && o.tur === 'bitti' && o.yon === 'gelen'))
  }
})
test('sıra: iki dosya art arda, ikisi de doğru; iki yön aynı anda', async () => {
  const s = ikili(), x = randomBytes(300000), y = randomBytes(200000); s.bagla()
  const t = randomBytes(100000)
  assert.deepEqual(await Promise.all([s.a.dosyaGonder(dosya(x, 'x')), s.a.dosyaGonder(dosya(y, 'y')), s.b.dosyaGonder(dosya(t, 't'))]), ['tamam', 'tamam', 'tamam'])
  assert.deepEqual(s.raf.get('x').bitti, x); assert.deepEqual(s.raf.get('y').bitti, y)
})
test('bağlantı ortada kopar: yeni bağlantıda kalan yerden sürer', async () => {
  let kesildi = false, gonderilen = 0
  const s = ikili({ ara: async (m) => { if (m.t !== 'p') return; if (!kesildi && m.yer >= 640 * 1024) { kesildi = true; return 'kes' } gonderilen += m.v.length } }), v = randomBytes(1024 * 1024)
  s.bagla(); const p = s.a.dosyaGonder(dosya(v)); await bekle(150); assert.ok(kesildi)
  s.bagla(); assert.equal(await p, 'tamam'); assert.deepEqual(s.raf.get('d1').bitti, v)
  assert.ok(gonderilen < v.length + 128 * 1024, 'baştan gönderilmedi: ' + gonderilen)
})
test('iki uç da sıfırdan kurulur (kilitlenme, sayfa kapanması): depodaki yarımdan sürer', async () => {
  const raf = new Map(), v = randomBytes(1024 * 1024); let kesildi = false
  const s = ikili({ raf, ara: async (m) => { if (m.t === 'p' && m.yer >= 512 * 1024) { kesildi = true; return 'kes' } } })
  s.bagla(); s.a.dosyaGonder(dosya(v)).catch(() => {}); await bekle(150); assert.ok(kesildi); await s.b.birak(); await s.a.birak()
  assert.equal(raf.get('d1').birakildi, true); assert.equal(raf.get('d1').n, 512 * 1024)
  let ilk = null; const s2 = ikili({ raf, ara: async (m) => { if (m.t === 'p' && ilk === null) ilk = m.yer } }); s2.bagla()
  assert.equal(await s2.a.dosyaGonder(dosya(v)), 'tamam'); assert.equal(ilk, 512 * 1024); assert.deepEqual(raf.get('d1').bitti, v)
})
test('alıcı aldığını söyleyemeden kopar: yeniden göndermez, tamam sayar', async () => {
  let kes = true, parca = 0
  const s = ikili({ ara: async (m) => { if (m.t === 'p') parca++; if (m.t === 'alindi' && kes) { kes = false; return 'kes' } } }), v = randomBytes(100000)
  s.bagla(); const p = s.a.dosyaGonder(dosya(v)); await bekle(100); const once = parca; s.bagla()
  assert.equal(await p, 'tamam'); assert.equal(parca, once)
})
test('bildirilenden fazla veri dosyayı iptal eder, yarım silinir', async () => {
  for (const kotu of [{ yer: 0, v: new Uint8Array(11) }]) {
    const raf = new Map(), giden = [], b = new Aktarim({ depoAc: depoYap(raf), olay: () => {} }); b.baglantiDegisti(async (m) => { giden.push(m) })
    await b.veriGeldi({ t: 'sor', id: 'k', ad: 'a', boyut: 10, tur: '' }); assert.deepEqual(giden.at(-1), { t: 'kaldi', id: 'k', n: 0 })
    await b.veriGeldi({ t: 'p', id: 'k', ...kotu }); assert.equal(giden.at(-1).t, 'iptal'); assert.equal(raf.has('k'), false)
  }
})
test('yolda bir parça kaybolur: yarım silinmez, eksik yerden yeniden istenir', async () => {
  let at = true; const s = ikili(), v = randomBytes(500000), yolla = s.b.veriGeldi.bind(s.b)
  s.b.veriGeldi = (m) => { if (m.t === 'p' && m.yer >= 128 * 1024 && at) { at = false; return Promise.resolve() } return yolla(m) }
  s.bagla(); assert.equal(await s.a.dosyaGonder(dosya(v)), 'tamam'); assert.deepEqual(s.raf.get('d1').bitti, v); assert.ok(!s.raf.get('d1').silindi)
})
test('aynı dosya iki kez seçilirse tek gönderim olur; sıradaki dosya bildirilir', async () => {
  const s = ikili(), v = randomBytes(300000); s.bagla()
  const p1 = s.a.dosyaGonder(dosya(v)), p2 = s.a.dosyaGonder(dosya(v)), p3 = s.a.dosyaGonder(dosya(v, 'e2')); assert.equal(p1, p2)
  assert.ok(s.olay.some(([k, o]) => k === 'a' && o.tur === 'sirada' && o.id === 'e2'))
  assert.deepEqual(await Promise.all([p1, p2, p3]), ['tamam', 'tamam', 'tamam']); assert.equal(s.olay.filter(([k, o]) => k === 'b' && o.tur === 'bitti').length, 2)
})
test('gönderilmiş dosya yeniden gönderilirse gerçekten yeniden yazılır', async () => {
  const raf = new Map(), s = ikili({ raf }), v = randomBytes(1000); s.bagla(); await s.a.dosyaGonder(dosya(v)); raf.clear()
  assert.equal(await s.a.dosyaGonder(dosya(v)), 'tamam'); assert.deepEqual(raf.get('d1').bitti, v)
})
test('iptal iki yönden de yarımı siler; sınırı aşan ve yer olmayan dosya nedeniyle reddedilir', async () => {
  for (const kim of ['a', 'b']) {
    const s = ikili({ ara: async () => { await bekle(3) } }); s.bagla()
    const p = s.a.dosyaGonder(dosya(randomBytes(2e6))); await bekle(60); s[kim].iptal('d1')
    assert.equal(await p, 'iptal'); await bekle(30); assert.equal(s.raf.has('d1'), false)
  }
  const b = ikili({ azami: 1000 }); b.bagla(); await assert.rejects(b.a.dosyaGonder(dosya(randomBytes(1001))), { kod: 'buyuk' })
  const y = ikili({ hata: { sinir: 200000 } }); y.bagla(); await assert.rejects(y.a.dosyaGonder(dosya(randomBytes(500000))), { kod: 'yer-yok' }); assert.equal(y.raf.has('d1'), false)
})
test('yavaş hatta kalanı sınırı aşan dosya reddedilir ama yarımı durur; kalanı sığarsa sürer', async () => {
  const raf = new Map(), v = randomBytes(300000), s = ikili({ raf }); s.b.kalanAzami = 100000; s.bagla()
  raf.set('d1', { ad: 'x', v: [v.subarray(0, 100000)], n: 100000 })
  await assert.rejects(s.a.dosyaGonder(dosya(v)), { kod: 'yavas' }); assert.equal(raf.get('d1').n, 100000)
  s.b.kalanAzami = 200000; assert.equal(await s.a.dosyaGonder(dosya(v)), 'tamam'); assert.deepEqual(raf.get('d1').bitti, v)
})
test('kaynak dosya okunamazsa hata, sıradaki yine gider', async () => {
  const s = ikili(); s.bagla()
  const k = dosya(new Uint8Array(10), 'k'); k.dilim = async () => { throw new Error('NotReadable') }
  const p = s.a.dosyaGonder(k), v = randomBytes(10), p2 = s.a.dosyaGonder(dosya(v, 'v'))
  await assert.rejects(p, { kod: 'okunamadi' }); assert.equal(await p2, 'tamam')
})
test('yavaş disk: bekleyen veri birikince gönderen durdurulur', async () => {
  const raf = new Map(), d = depoYap(raf); let enCok = 0
  const a = new Aktarim({ parca: 1024 * 1024, depoAc: d, olay: () => {} }), b = new Aktarim({ parca: 1024 * 1024, ust: 4e6, alt: 1e6, olay: () => {}, depoAc: async (x) => { const y = await d(x), yaz = y.yaz; y.yaz = async (v) => { enCok = Math.max(enCok, b.bekleyen); await bekle(4); return yaz(v) }; return y } })
  a.baglantiDegisti(async (m) => { b.veriGeldi(m) }); b.baglantiDegisti(async (m) => { a.veriGeldi(m) })
  const v = randomBytes(30e6); assert.equal(await a.dosyaGonder(dosya(v)), 'tamam')
  assert.ok(enCok < 8e6, String(enCok)); assert.equal(Buffer.compare(raf.get('d1').bitti, v), 0)
})
test('bozuk mesajlar yok sayılır', async () => {
  const b = new Aktarim({ depoAc: depoYap(new Map()), olay: () => {} }); b.baglantiDegisti(async () => {})
  for (const m of [null, 5, {}, { t: 'sor' }, { t: 'sor', id: 5 }, { t: 'sor', id: 'a', ad: 'x', boyut: -1 }, { t: 'sor', id: '../x', ad: 'x', boyut: 1 }, { t: 'p', id: 'yok', yer: 0, v: new Uint8Array(1) }, { t: 'kaldi', id: 'yok', n: 1 }]) await b.veriGeldi(m)
})
test('aktarım kimliği: aynı dosya aynı, adı / boyutu / zamanı / başı değişince farklı', async () => {
  const t = { ad: 'a.pdf', boyut: 5, degisme: 1, ilk: new Uint8Array([1, 2]) }, k = await aktarimKimligi(t)
  assert.match(k, /^[0-9a-f]{32}$/); assert.equal(k, await aktarimKimligi({ ...t }))
  for (const d of [{ ad: 'b' }, { boyut: 6 }, { degisme: 2 }, { ilk: new Uint8Array([1, 3]) }]) assert.notEqual(k, await aktarimKimligi({ ...t, ...d }))
})
