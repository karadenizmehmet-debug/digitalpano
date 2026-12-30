// Kilitsiz (yalnız betikli) okul paketi, v2.19. Mehmet Karadeniz, 2026-2027
// Tahtadaki betik imzayı openssl ile denetler; uçtan uca sınama tahta-ayar-betik/testler/uzak-cek.sh'dedir.
import test from 'node:test'
import assert from 'node:assert/strict'
import { anahtarUret, dogrula } from '../src/tahta/imza.js'
import { betikPaketYap, kurulumBetigiYap, durumCoz, betikDosyaSurum, paketKimligi, tahtaPaketDestekli, zilCal, zilAdresi, zilDestekli, betikDosyasiAyikla, betikAdi, betikTur, adKimligi, betikAdPaketi, gidecekAdlar, modAyir, modFarki, selamSonucu, sessizSay, bekleyenKilit, kilitKimligi, kilitKurDestekli, otoGirisDestekli } from '../src/tahta/betikOkul.js'
import { acikAnahtar } from '../src/tahta/onay.js'

const k = anahtarUret()
const betik = (s) => '#!/bin/bash\n# x\nSURUM="' + s + '"\n# >>> UZAK >>>\nUZAK_OKUL=\'\'\nUZAK_ANAHTAR=\'\'\n# <<< UZAK <<<\necho\n'

test('paket imzalı, gövde tahtanın beklediği biçimde', async () => {
  const p = await betikPaketYap({ okul: 'nimetullah', surum: 3, adimlar: ['chrome', 'saat'], yerImleri: [{ ad: 'EBA', url: 'https://www.eba.gov.tr' }], sistem: true, zaman: 5 }, k.gizli)
  const g = dogrula(JSON.parse(p.zarf), k.acik)
  assert.deepEqual(g, { t: 'betik-okul', okul: 'nimetullah', surum: 3, zaman: 5, adimlar: ['chrome', 'saat'], yerImleri: [{ ad: 'EBA', url: 'https://www.eba.gov.tr' }], sistem: true, betik: null, sistemZaman: 'acilista' })
  assert.equal(p.dosya, undefined)
})

test('betik dosyası pakete sha256 ve boyutla girer', async () => {
  const d = new TextEncoder().encode(betik('2.5.1'))
  const p = await betikPaketYap({ okul: 'o', surum: 1, dosya: d }, k.gizli)
  const g = JSON.parse(p.zarf).govde
  assert.equal(g.betik.surum, '2.5.1'); assert.equal(g.betik.boyut, d.length); assert.match(g.betik.sha256, /^[0-9a-f]{64}$/)
  assert.equal(atob(p.dosya), betik('2.5.1'))
})

test('geçersiz paket reddedilir', async () => {
  await assert.rejects(betikPaketYap({ okul: 'O K', surum: 1, sistem: true }, k.gizli))
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 0, sistem: true }, k.gizli))
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 1, adimlar: ['oto'] }, k.gizli))
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 1, yerImleri: [{ ad: 'x', url: 'http://a.b' }] }, k.gizli))
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 1 }, k.gizli), /iş yok/)
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 1, dosya: new TextEncoder().encode('merhaba') }, k.gizli))
})

test('kurulum dosyası: UZAK bölümüne okul ve açık anahtar yazılır; eski betik reddedilir', () => {
  const acik = acikAnahtar(k.gizli)
  const m = kurulumBetigiYap(betik('2.5.0'), 'nimetullah', acik)
  assert.match(m, /^UZAK_OKUL='nimetullah'$/m)
  assert.ok(m.includes("UZAK_ANAHTAR='" + acik + "'"))
  assert.equal(betikDosyaSurum(m), '2.5.0')
  assert.throws(() => kurulumBetigiYap(betik('2.4.0'), 'nimetullah', acik), /2\.5\.0/)
  assert.throws(() => kurulumBetigiYap(betik('2.5.0'), "a'b", acik))
})

test('durumCoz: tahtanın yazdığı belge', () => {
  const d = durumCoz({ okul: 'o', tahta: 'etap-ab12cd', ad: '6-A', betik: '2.5.0', paket: 2, sonuc: 'tamam', ozet: 'x', paketSayisi: -1, yenidenBaslat: false, zaman: 9, sureSn: 3 })
  assert.equal(d.paketSayisi, null); assert.equal(d.ad, '6-A'); assert.equal(d.sonuc, 'tamam')
  assert.equal(durumCoz({ tahta: 't', sonuc: 'bilmem' }), null)
})

test('tahta paketi (v2.20): tür betik-tahta, imzalı gövdede tahta; ayrı belge kimliği', async () => {
  const p = await betikPaketYap({ okul: 'nimetullah', tahta: 'etap-6a-ab12cd', surum: 1, adimlar: ['saat'], zaman: 7 }, k.gizli)
  assert.deepEqual(dogrula(JSON.parse(p.zarf), k.acik), { t: 'betik-tahta', okul: 'nimetullah', tahta: 'etap-6a-ab12cd', surum: 1, zaman: 7, adimlar: ['saat'], yerImleri: null, sistem: false, betik: null })
  await assert.rejects(betikPaketYap({ okul: 'o', tahta: 'A B', surum: 1, sistem: true }, k.gizli), /Tahta/)
  await assert.rejects(betikPaketYap({ okul: 'o', tahta: 'ab', surum: 1, sistem: true }, k.gizli), /Tahta/)
  assert.equal(paketKimligi('nimetullah'), 'nimetullah')
  assert.equal(paketKimligi('nimetullah', 'etap-6a-ab12cd'), 'nimetullah--etap-6a-ab12cd')
})

test('tahtaPaketDestekli: betik 2.6.0 ve sonrası', () => {
  assert.equal(tahtaPaketDestekli('2.6.0'), true); assert.equal(tahtaPaketDestekli('2.10.0'), true); assert.equal(tahtaPaketDestekli('3.0.0'), true)
  assert.equal(tahtaPaketDestekli('2.5.1'), false); assert.equal(tahtaPaketDestekli('?'), false); assert.equal(tahtaPaketDestekli(undefined), false)
})

test('durumCoz: tahtaPaket alanı (yoksa null)', () => {
  const ana = { okul: 'o', tahta: 'etap-ab12cd', ad: '6-A', betik: '2.6.0', paket: 2, sonuc: 'tamam', ozet: 'x', paketSayisi: -1, yenidenBaslat: false, zaman: 9, sureSn: 3 }
  assert.equal(durumCoz(ana).tahtaPaket, null)
  assert.equal(durumCoz({ ...ana, tahtaPaket: 3 }).tahtaPaket, 3)
  assert.equal(durumCoz({ ...ana, tahtaPaket: '3' }).tahtaPaket, null)
})

test('sistem güncellemesi zamanı (v2.21): yalnız sistem varsa, hemen/acilista', async () => {
  let g = JSON.parse((await betikPaketYap({ okul: 'o', surum: 1, sistem: true, sistemZaman: 'hemen' }, k.gizli)).zarf).govde
  assert.equal(g.sistemZaman, 'hemen')
  g = JSON.parse((await betikPaketYap({ okul: 'o', surum: 1, adimlar: ['saat'] }, k.gizli)).zarf).govde
  assert.equal('sistemZaman' in g, false)
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 1, sistem: true, sistemZaman: 'gece' }, k.gizli))
})

test('zil: teslim edilen tahta true, zaman aşımı ve hata false', async () => {
  const gelen = []
  const getir = (adres, o) => {
    gelen.push([adres, o.method, o.body])
    if (adres.endsWith('--a-111111')) return Promise.resolve({ ok: true, text: () => Promise.resolve('ok') })
    if (adres.endsWith('--b-222222')) return Promise.resolve({ ok: false, text: () => Promise.resolve('') })
    // teslim edilmeyen: gövde hiç bitmez, abort ile kesilir
    return Promise.resolve({ ok: true, text: () => new Promise((_, red) => o.signal.addEventListener('abort', () => red(new Error('abort')))) })
  }
  const s = await zilCal('nimetullah', ['a-111111', 'b-222222', 'c-333333', 'KÖTÜ AD'], { getir, sureMs: 30, ayni: 2 })
  assert.deepEqual(s, { 'a-111111': true, 'b-222222': false, 'c-333333': false })
  assert.equal(gelen.length, 3)
  assert.deepEqual(gelen[0], ['https://ppng.io/tahta-ayar/nimetullah--a-111111', 'POST', 'cek'])
  assert.equal(zilAdresi('o', 't-1'), 'https://ppng.io/tahta-ayar/o--t-1')
  assert.equal(zilDestekli('2.7.0'), true); assert.equal(zilDestekli('2.6.0'), false); assert.equal(zilDestekli('?'), false)
})

test('güncelleme dosyası (v2.22): tahta-kilit tar.gz içinden betik çıkar; .sh olduğu gibi', async () => {
  const { gzipSync } = await import('node:zlib')
  const kafa = (ad, boy) => { const h = new Uint8Array(512); const y = (s, o) => h.set(new TextEncoder().encode(s), o)
    y(ad, 0); y('0000644\0', 100); y(boy.toString(8).padStart(11, '0') + '\0', 124); y('ustar\0', 257); return h }
  const govde = new TextEncoder().encode(betik('2.7.0'))
  const dolgu = (n) => new Uint8Array(Math.ceil(n / 512) * 512 - n)
  const parcalar = [kafa('./package.json', 2), new TextEncoder().encode('{}'), dolgu(2), kafa('./kurulum/betik/tahta-kurulum.sh', govde.length), govde, dolgu(govde.length), new Uint8Array(1024)]
  const tarb = new Uint8Array(parcalar.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parcalar) { tarb.set(p, o); o += p.length }
  const cik = await betikDosyasiAyikla(new Uint8Array(gzipSync(tarb)))
  assert.equal(new TextDecoder().decode(cik), betik('2.7.0'))
  assert.equal(await betikDosyasiAyikla(govde), govde)
  const bos = new Uint8Array(gzipSync(new Uint8Array(1024)))
  await assert.rejects(betikDosyasiAyikla(bos), /betiği yok/)
})

test('kilitsiz satır (v2.22): ad paneldekinden, tür selam sonucundan; selam gövdesi', async () => {
  assert.equal(betikAdi({ betikAdlari: { 'o--t-1': '6-A' } }, 'o', { tahta: 't-1', ad: 'pardus' }), '6-A')
  assert.equal(betikAdi({}, 'o', { tahta: 't-1', ad: 'pardus' }), 'pardus')
  assert.equal(betikAdi({}, 'o', { tahta: 'pano-x-ab12cd', ad: 'pardus' }, { 'pano-x-ab12cd': '7-B' }), '7-B')
  assert.equal(betikTur(true), 'acik'); assert.equal(betikTur(false), 'yok'); assert.equal(betikTur(undefined), 'baglaniyor')
  let govde = null
  await zilCal('o', ['t-1'], { getir: (a, o) => { govde = o.body; return Promise.resolve({ ok: true, text: () => Promise.resolve('') }) }, govde: 'selam' })
  assert.equal(govde, 'selam')
})

test('45 karakterlik okul kimliği (pano- + 40) paket alır; Firestore kuralı aynı sınırda', async () => {
  const okul = 'pano-karahuyuk-ali-akkanat-ortaokulu-ilkokulu'
  assert.equal(okul.length, 45)
  const { readFileSync } = await import('node:fs')
  const { anahtarUret } = await import('../src/tahta/imza.js')
  const p = await betikPaketYap({ okul, surum: 1, adimlar: ['saat'] }, anahtarUret().gizli)
  assert.equal(JSON.parse(p.zarf).govde.okul, okul)
  assert.match(readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), /okul\.matches\('\^\[a-z0-9-\]\{1,45\}\$'\)/)
})

test('paneldeki ad tahtaya (v2.30): ayrı imzalı belge, yalnız 2.8.0+ ve değişmiş ad', async () => {
  const { anahtarUret } = await import('../src/tahta/imza.js')
  const k = anahtarUret(), z = JSON.parse(betikAdPaketi({ okul: 'o', tahta: 't-1', ad: ' 7-B ', zaman: 5 }, k.gizli).zarf)
  assert.deepEqual(z.govde, { t: 'betik-ad', okul: 'o', tahta: 't-1', ad: '7-B', zaman: 5 })
  assert.ok(z.imza)
  assert.equal(adKimligi('o', 't-1'), 'o--t-1--ad')
  assert.throws(() => betikAdPaketi({ okul: 'o', tahta: 't-1', ad: '  ' }, k.gizli), /adı geçersiz/)
  const l = [{ tahta: 't-1', ad: 'pardus', betik: '2.8.0' }, { tahta: 't-2', ad: 'pardus', betik: '2.7.2' }, { tahta: 't-3', ad: 'pardus', betik: '2.8.0' }]
  const ayar = { betikAdlari: { 'o--t-1': '7-B', 'o--t-2': '7-C' } }
  assert.deepEqual(gidecekAdlar(ayar, 'o', l), [{ tahta: 't-1', betik: '2.8.0', ad: '7-B' }])
  assert.deepEqual(gidecekAdlar({ ...ayar, betikAdGiden: { 'o--t-1': '7-B' } }, 'o', l), [])
  assert.equal(gidecekAdlar({ ...ayar, betikAdGiden: { 'o--t-1': '7-A' } }, 'o', l).length, 1)
})

test('modAyir: kilitten betiğe geçen tahta tek bölümde görünür', () => {
  const k = [{ id: 'bt' }, { id: 'secmeli' }], b = [{ tahta: 'secmeli' }, { tahta: 't-9' }]
  const ad = (r) => [r.kilitliler.map((t) => t.id).join(), r.kilitsizler.map((x) => x.tahta).join()]
  assert.deepEqual(ad(modAyir(k, b)), ['bt', 'secmeli,t-9'])                                                  // ikisi de sessiz, kayıt yok
  assert.deepEqual(ad(modAyir(k, b, { secmeli: { durum: 'bağlı' } })), ['bt,secmeli', 't-9'])                  // kilit yeniden kurulmuş
  assert.deepEqual(ad(modAyir(k, b, {}, {}, { secmeli: 'kilit' })), ['bt,secmeli', 't-9'])                     // kapalı, son hâli kilit
  assert.deepEqual(ad(modAyir(k, b, {}, { secmeli: true }, { secmeli: 'kilit' })), ['bt', 'secmeli,t-9'])      // betik yanıt verdi
  assert.deepEqual(ad(modAyir(k, [])), ['bt,secmeli', ''])
})
test('modFarki: yalnız kesin görülen ve değişen hâl yazılır', () => {
  const k = [{ id: 'bt' }, { id: 'secmeli' }], b = [{ tahta: 'secmeli' }]
  assert.deepEqual(modFarki(k, b, { bt: { durum: 'bağlı' } }, { secmeli: true }), {})
  assert.deepEqual(modFarki(k, b, { secmeli: { durum: 'bağlı' } }), { secmeli: 'kilit' })
  assert.deepEqual(modFarki(k, b, { secmeli: { durum: 'bağlı' } }, {}, { secmeli: 'kilit' }), {})
  assert.deepEqual(modFarki(k, b, {}, { secmeli: true }, { secmeli: 'kilit' }), { secmeli: 'betik' })
  assert.deepEqual(modFarki(k, b, {}, { secmeli: false }, { secmeli: 'kilit' }), {})
})

test('selamSonucu: az önce sonuç yazan tahta yanıt vermese de kapalı sayılmaz', () => {
  const b = [{ tahta: 'a', zaman: 1000000 }, { tahta: 'b', zaman: 1000 }, { tahta: 'c', zaman: null }]
  assert.deepEqual(selamSonucu({ a: false, b: false, c: false }, b, 1060000), { a: undefined, b: false, c: false })
  assert.deepEqual(selamSonucu({ a: true, b: true }, b, 1060000), { a: true, b: true })
  assert.deepEqual(selamSonucu({ a: false }, b, 1060000, { a: 1030000 }), { a: false })   // panelden kapatıldı
  assert.deepEqual(selamSonucu({ a: false }, b, 1060000, { a: 900000 }), { a: undefined })   // kapatıldıktan sonra yeniden açılmış
})

test('selamSonucu: açık bilinen tahta tek yanıtsız yoklamada kapalıya dönmez (v2.70.3)', () => {
  const b = [{ tahta: 'a', zaman: 1 }], s = (n, k = {}) => selamSonucu({ a: false }, b, 5000000, k, { a: n }, { a: true }).a
  assert.equal(s(1), true); assert.equal(s(2), false); assert.equal(s(1, { a: 4990000 }), false)
})
test('zilCal: aynı tahtaya ziller sırayla gider, çarpışmada yeniden denenir (v2.70.3)', async () => {
  let ayni = 0, azami = 0, n = 0
  const getir = async () => { ayni++; azami = Math.max(azami, ayni); await new Promise((c) => setTimeout(c, 5)); ayni--; return new Response('', { status: ++n === 1 ? 400 : 200 }) }
  const r = await Promise.all([zilCal('o', ['t-111'], { getir, carpMs: 1 }), zilCal('o', ['t-111'], { getir, carpMs: 1 }), zilCal('o', ['t-111'], { getir, carpMs: 1 })])
  assert.equal(azami, 1); assert.ok(r.every((x) => x['t-111'] === true)); assert.equal(n, 4)
  assert.deepEqual(await zilCal('o', ['t-111'], { getir: async () => new Response('', { status: 400 }), carpMs: 1 }), { 't-111': false })
})
test('selamSonucu: art arda 2 yanıtsız yoklamadan sonra tahta kapalı sayılır, yanıt gelince sayaç sıfırlanır', () => {
  const b = [{ tahta: 'a', zaman: 1000000 }], son = (r, s) => selamSonucu(r, b, 1060000, {}, s).a
  let s = sessizSay({}, { a: false }); assert.equal(son({ a: false }, s), undefined)
  s = sessizSay(s, { a: false }); assert.equal(son({ a: false }, s), false)
  s = sessizSay(s, { a: false }); assert.equal(son({ a: false }, s), false)   // sonraki turda yeniden "Soruluyor…" olmaz
  s = sessizSay(s, { a: true }); assert.equal(son({ a: true }, s), true); assert.equal(s.a, 0)
  s = sessizSay(s, { a: false }); assert.equal(son({ a: false }, s), undefined)
})

test('kilit panelden kurulunca: kimlik okulla başlar, kimlik kartı gelince tahta kilitli bölüme geçer', () => {
  assert.equal(kilitKimligi('pano-x', 't-ab12'), 'pano-x-t-ab12'); assert.equal(kilitKimligi('pano-x', 'pano-x-k3f9q2'), 'pano-x-k3f9q2')
  assert.deepEqual(['2.10.0', '2.11.0', '?'].map(kilitKurDestekli), [false, true, false])
  const t = bekleyenKilit('pano-x', 't-ab12', '6-A'), b = [{ tahta: 't-ab12' }], say = (r) => [r.kilitliler.length, r.kilitsizler.length]
  assert.equal(t.id, 'pano-x-t-ab12'); assert.equal(atob(t.acikAnahtar).length, 32)
  assert.deepEqual(say(modAyir([t], b, {}, { 't-ab12': true })), [0, 1])                             // geri sayım sürüyor
  assert.deepEqual(say(modAyir([t], b, { [t.id]: { durum: 'ulaşılamıyor', kimlik: {} } })), [1, 0])  // kuruldu, onay bekliyor
  assert.deepEqual(modFarki([t], b, { [t.id]: { kimlik: {} } }), { [t.id]: 'kilit' })
})

test('otomatik giriş (v2.50): tek başına paket olur, yalnız ac/kapat, betik 2.15.0 ister', async () => {
  const g = JSON.parse((await betikPaketYap({ okul: 'o', tahta: 't-ab12', surum: 1, otoGiris: 'kapat' }, k.gizli)).zarf).govde
  assert.equal(g.otoGiris, 'kapat'); assert.equal(g.t, 'betik-tahta')
  assert.equal('otoGiris' in JSON.parse((await betikPaketYap({ okul: 'o', surum: 1, sistem: true }, k.gizli)).zarf).govde, false)
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 1, otoGiris: 'belki' }, k.gizli), /Otomatik giriş/)
  assert.deepEqual(['2.14.0', '2.15.0', '?'].map(otoGirisDestekli), [false, true, false])
})
