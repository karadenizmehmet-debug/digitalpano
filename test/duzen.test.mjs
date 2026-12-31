// Masaüstü düzeni (v2.48): denetim, kayıt, kilitli ve kilitsiz tahtaya gönderme. Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { anahtarUret, dogrula } from '../src/tahta/imza.js'
import { duzenTemiz } from '../src/tahta/protokol.js'
import { alinacakDuzen, alinacakYazi, duzenBekletici, duzenBekletme, duzenEngel, duzenKaydet, duzenModuOku, duzenYazi, gidecekDuzen, gonderilirDuzen, kayitliDuzen } from '../src/tahta/betik.js'
import { duzenDagit, duzenKaynaklari, kilitliHedefler, kilitsizPlani, ozelModlar, secimAl, secimleriAl, tahtaModuYaz } from '../src/tahta/duzenDagit.js'
import { durumCoz, betikAdPaketi, betikDuzenPaketi, gidecekAdlar, betikPaketYap, duzenKimligi } from '../src/tahta/betikOkul.js'
import { esitlemeler, tahtaAyarTasi } from '../src/tahta/onay.js'
import { denemeAdayi, yayilimHal, yeniYayilim } from '../src/tahta/yayilim.js'

const duzen = { v: 1, ekran: '1920x1080', simgeler: [{ ad: 'e-tahta.desktop', yer: '89,717' }, { ad: 'Öğretmen Dosyaları', yer: '91,317' }], sabit: { home: '91,17' }, gorunur: { home: true, network: false } }

test('duzenTemiz: yalnız kısayol ve bilinen klasör; fazlalık atılır, bozuk reddedilir', () => {
  assert.deepEqual(duzenTemiz({ ...duzen, fazla: 1 }), duzen)
  assert.deepEqual(duzenTemiz({ ...duzen, ekran: null }).ekran, null)
  for (const b of [null, undefined, {}, { ...duzen, v: 2 }, { ...duzen, simgeler: [] }, { ...duzen, simgeler: [{ ad: 'sinav.pdf', yer: '1,1' }] }, { ...duzen, simgeler: [{ ad: 'a/b.desktop', yer: '1,1' }] }, { ...duzen, sabit: { x: '1,1' } }, { ...duzen, gorunur: { home: 'evet' } }]) assert.equal(duzenTemiz(b), null)
})

test('kayitliDuzen ve sürüm engeli', () => {
  assert.equal(kayitliDuzen({}), null); assert.equal(kayitliDuzen({ masaustuDuzeni: { duzen: {} } }), null)
  assert.equal(duzenYazi(kayitliDuzen({ masaustuDuzeni: { duzen, tahta: 'Bt', zaman: 1 } })), 'Bt tahtasından, 3 simge')
  assert.match(duzenEngel('1.0.55', '2.13.0'), /en az 1\.0\.56/); assert.match(duzenEngel('1.0.56', '2.12.0'), /uygulamayı güncelleyin/); assert.equal(duzenEngel('1.0.56', '2.13.0'), null)
})

test('kilitsiz pakette imzalı gider; düzensiz paketin gövdesi değişmez', async () => {
  const a = anahtarUret()
  const g = dogrula(JSON.parse((await betikPaketYap({ okul: 'o', surum: 1, duzen }, a.gizli)).zarf), a.acik)
  assert.deepEqual(g.duzen, duzen)
  assert.equal('duzen' in dogrula(JSON.parse((await betikPaketYap({ okul: 'o', surum: 1, adimlar: ['saat'] }, a.gizli)).zarf), a.acik), false)
  await assert.rejects(betikPaketYap({ okul: 'o', surum: 1, duzen: {} }, a.gizli), /Masaüstü düzeni/)
})

test('yayılım: eski sürümlü tahta atlanır, deneme adayı olamaz', () => {
  const d = (surum, b) => ({ durum: 'bağlı', surum, kilitli: true, betik: { surum: b } })
  const is = yeniYayilim({ tur: 'masaustu', veri: { duzen }, okul: 'o', deneme: 'a', ids: ['a', 'b'] })
  assert.equal(yayilimHal('a', d('1.0.56', '2.13.0'), is), 'sirada'); assert.equal(yayilimHal('b', d('1.0.55', '2.12.0'), is), 'duzen-yok')
  assert.equal(denemeAdayi('masaustu', d('1.0.56', '2.13.0')), true); assert.equal(denemeAdayi('masaustu', d('1.0.55', '2.13.0')), false)
})

test('yeni tahta: yalnız işaretli ve uygun sürümlü tahtaya bir kez gider', () => {
  const a = duzenBekletici({ masaustuDuzeni: { duzen, tahta: 'Bt', zaman: 1 } }, 'x'), d = { surum: '1.0.56', betik: { surum: '2.13.0' } }
  assert.deepEqual(gidecekDuzen(a, 'x', 'o', d), duzen); assert.equal(gidecekDuzen(a, 'y', 'o', d), null)
  assert.equal(gidecekDuzen(a, 'x', 'o', { surum: '1.0.53', betik: { surum: '2.11.0' } }), null)
  assert.equal(gidecekDuzen(duzenBekletici({}, 'x'), 'x', 'o', d), null)
  assert.equal(gidecekDuzen(duzenBekletme(a, 'x'), 'x', 'o', d), null)
})

test('okul düzeni belgesi: okula imzalı', () => {
  const a = anahtarUret(), g = dogrula(JSON.parse(betikDuzenPaketi({ okul: 'o', duzen, zaman: 5 }, a.gizli).zarf), a.acik)
  assert.deepEqual(g, { t: 'betik-duzen', okul: 'o', duzen, zaman: 5, mod: 'kilitli' }); assert.equal(duzenKimligi('o'), 'o--masaustu')
  assert.throws(() => betikDuzenPaketi({ okul: 'o', duzen: null }, a.gizli))
})

test('pasif (v2.52): hiçbir yoldan düzen gitmez, kayıt durur', () => {
  const a = duzenBekletici({ duzenModlari: { o: 'pasif' }, masaustuDuzeni: { duzen, tahta: 'Bt', zaman: 1 } }, 'x')
  assert.equal(gonderilirDuzen(a, 'o'), null); assert.ok(kayitliDuzen(a)); assert.equal(gidecekDuzen(a, 'x', 'o', { surum: '1.0.60', betik: { surum: '2.16.0' } }), null)
  assert.ok(gonderilirDuzen(a, 'baska')); assert.equal(duzenModuOku({}), 'kilitli'); assert.equal(duzenModuOku({ duzenModlari: { o: 'x' } }, 'o'), 'kilitli')
  const k = anahtarUret(), g = dogrula(JSON.parse(betikDuzenPaketi({ okul: 'o', duzen, mod: 'pasif', zaman: 5 }, k.gizli).zarf), k.acik)
  assert.deepEqual(g, { t: 'betik-duzen', okul: 'o', duzen: null, zaman: 5, mod: 'pasif' })
})

test('kilitli tahta: farklıysa ve tahta bildiriyorsa eşitlenir', () => {
  assert.deepEqual(esitlemeler({ betik: { duzenModu: 'kilitli' } }, { duzenModu: 'pasif' }, {}), [['ayar-masaustu', { mod: 'pasif' }]])
  for (const d of [{ betik: { duzenModu: 'pasif' } }, { betik: {} }, { betik: null }, {}]) assert.deepEqual(esitlemeler(d, { duzenModu: 'pasif' }, {}), [])
})

test('kilitsiz tahta: ayar değişince ad belgesiyle birer kez gider, adsız tahtaya da', () => {
  const b = [{ tahta: 't-1', betik: '2.16.0', ad: 'pc1' }, { tahta: 't-2', betik: '2.14.0', ad: 'pc2' }], isle = (a) => {
    const l = gidecekAdlar(a, 'o', b); return [l.map((x) => [x.tahta, x.ad, x.duzenModu]), { ...a, betikAdGiden: { ...a.betikAdGiden, ...Object.fromEntries(l.map((x) => ['o--' + x.tahta, x.iz || x.ad])) } }] }
  let a = { betikAdlari: { 'o--t-2': '7-A' }, betikAdGiden: { 'o--t-2': '7-A' } }, l
  ;[l, a] = isle(a); assert.deepEqual(l, [])
  ;[l, a] = isle({ ...a, duzenModlari: { o: 'pasif', baska: 'pasif' } }); assert.deepEqual(l, [['t-1', 'pc1', 'pasif']])
  ;[l, a] = isle(a); assert.deepEqual(l, [])
  b[1].betik = '2.16.0'; [l, a] = isle(a); assert.deepEqual(l, [['t-2', '7-A', 'pasif']])   // tahta güncellenince öğrenir
  ;[l, a] = isle({ ...a, duzenModlari: { o: 'sabit', baska: 'pasif' } }); assert.deepEqual(l.map((x) => x[2]), ['sabit', 'sabit'])
  ;[l, a] = isle({ ...a, duzenModlari: { o: 'kilitli', baska: 'pasif' } }); assert.deepEqual(l, [['t-1', 'pc1', 'kilitli'], ['t-2', '7-A', 'kilitli']])
  ;[l, a] = isle(a); assert.deepEqual(l, [])
  const k = anahtarUret(); assert.equal(dogrula(JSON.parse(betikAdPaketi({ okul: 'o', tahta: 't-1', ad: 'pc1', duzenModu: 'pasif' }, k.gizli).zarf), k.acik).duzenModu, 'pasif')
})

test('düzen okula özel; almamış okul ortak düzeni kullanır', () => {
  const k = (n) => ({ duzen: { ...duzen, simgeler: [{ ad: n + '.desktop', yer: '1,1' }] }, tahta: n, zaman: 1 }), ad = (a, o) => kayitliDuzen(a, o).tahta
  let a = duzenKaydet({ masaustuDuzeni: k('Bt') }, 'k', k('7-A')); assert.deepEqual(['k', 's', 'n'].map((o) => ad(a, o)), ['7-A', 'Bt', 'Bt'])
  a = duzenKaydet(a, 's', { ...k('Bt'), zaman: 2 }); assert.equal(kayitliDuzen(a, 'n').zaman, 2)   // ortak kayıt Bt ile yenilenir
  a = duzenKaydet(a, 'k', { ...k('8-A'), zaman: 3 }); assert.deepEqual(['k', 's', 'n'].map((o) => ad(a, o)), ['8-A', 'Bt', 'Bt'])
  assert.deepEqual(['x', 'y'].map((o) => ad(duzenKaydet({}, 'x', k('1')), o)), ['1', '1'])
})

test('tahtaya özel mod (v2.89): okulunkinin önüne geçer, iki tür tahtada, silinince okula döner', () => {
  let a = { duzenModlari: { o: 'pasif' }, masaustuDuzeni: { duzen, tahta: 'Bt', zaman: 1 } }
  a = tahtaModuYaz(a, ['o-1', 'o-t-2'], 'sabit', 5)
  assert.equal(duzenModuOku(a, 'o', 'o-1'), 'sabit'); assert.equal(duzenModuOku(a, 'o', 'o-9'), 'pasif'); assert.equal(duzenModuOku(a, 'o'), 'pasif')
  assert.ok(gonderilirDuzen(a, 'o', 'o-1')); assert.equal(gonderilirDuzen(a, 'o', 'o-9'), null); assert.deepEqual(ozelModlar(a, ['o-1', 'o-9']), ['o-1'])
  const b = [{ tahta: 't-2', betik: '2.16.0', ad: 'pc2' }, { tahta: 't-3', betik: '2.16.0', ad: 'pc3' }]
  assert.deepEqual(gidecekAdlar(a, 'o', b).map((x) => [x.tahta, x.duzenModu]), [['t-2', 'sabit'], ['t-3', 'pasif']])
  // okul pasifken tek tahta kilitli: tahtaya kilitli gider
  a = { ...tahtaModuYaz(a, ['o-t-2'], 'kilitli', 6), betikAdGiden: { 'o--t-2': 'pc2|duzen:pasif', 'o--t-3': 'pc3|duzen:pasif' } }
  assert.deepEqual(gidecekAdlar(a, 'o', b).map((x) => [x.tahta, x.duzenModu]), [['t-2', 'kilitli']])
  a = tahtaModuYaz(a, ['o-1'], 'okul', 7); assert.equal(duzenModuOku(a, 'o', 'o-1'), 'pasif')
  assert.equal(duzenModuOku(tahtaAyarTasi(tahtaModuYaz({}, ['e'], 'sabit', 1), 'e', 'y'), 'o', 'y'), 'sabit')
})
test('kurulumda seçilen mod: bir kez alınır, sonraki panel seçimi kazanır', () => {
  const d = durumCoz({ sonuc: 'tamam', tahta: 't-1', ad: 'pc', betik: '2.29.0', zaman: 100, ozet: 'kurulumda düzen: taşınabilir · tahta panele katıldı' })
  assert.deepEqual(d.duzenSecim, { mod: 'sabit', zaman: 100 }); assert.equal(d.ozet, 'tahta panele katıldı')
  assert.equal(durumCoz({ sonuc: 'tamam', tahta: 't-1', zaman: 1, ozet: 'yer imleri' }).duzenSecim, undefined)
  let a = secimleriAl({}, 'o', [d]); assert.equal(duzenModuOku(a, 'o', 'o-t-1'), 'sabit'); assert.equal(secimleriAl(a, 'o', [d]), a)
  a = tahtaModuYaz(a, ['o-t-1'], 'pasif', 200); assert.equal(secimleriAl(a, 'o', [d]), a)
  a = tahtaModuYaz(a, ['o-t-1'], 'okul', 210); assert.equal(secimleriAl(a, 'o', [d]), a)
  assert.equal(duzenModuOku(secimAl(a, 'o-t-1', { mod: 'kilitli', zaman: 300 }), 'o', 'o-t-1'), 'kilitli')   // yeniden kuruldu
  const b = {}; for (const s of [undefined, null, {}, { mod: 'x', zaman: 1 }, { mod: 'pasif' }]) assert.equal(secimAl(b, 'k', s), b)
})
test('okullara dağıtma: kayıt, işaret, kilitsiz plan', () => {
  const d = { surum: '1.0.60', betik: { surum: '2.16.0' } }, tumu = [{ id: 'a-1', okul: 'a' }, { id: 'b-1', okul: 'b' }, { id: 'b-2', okul: 'b' }, { id: 'c-1', okul: 'c' }], mod = { 'b-2': 'betik' }
  const eski = { duzen: { ...duzen, sabit: {} }, tahta: 'eski', zaman: 1 }, idler = kilitliHedefler(tumu, ['a', 'b'], mod); assert.deepEqual(idler, ['a-1', 'b-1'])
  let a = duzenDagit({ duzenModlari: { b: 'pasif' }, masaustuDuzenleri: { b: eski, c: eski } }, { kayit: { duzen, tahta: 'Bt' }, okullar: ['a', 'b'], kilitliler: idler, zaman: 9 })
  assert.deepEqual(['a', 'b', 'c'].map((o) => kayitliDuzen(a, o).tahta), ['Bt', 'Bt', 'eski'])
  assert.deepEqual(gidecekDuzen(a, 'a-1', 'a', d), duzen); assert.deepEqual(gidecekDuzen(a, 'b-1', 'b', d), duzen); assert.equal(gidecekDuzen(a, 'c-1', 'c', d), null)
  assert.equal(duzenBekletme(a, 'a-1', 8), a); a = duzenBekletme(a, 'a-1', 9); assert.equal(gidecekDuzen(a, 'a-1', 'a', d), null)
  const x = (tahta, betik, paket) => ({ tahta, betik, paket })
  const p = kilitsizPlani(tumu, 'b', [x('b-2', '2.29.0', 4), x('t-7', '2.12.0', 4), x('b-1', '2.29.0', 0)], { ...mod, 'b-1': 'kilit' }, 4)
  assert.deepEqual([p.hedefler.map((y) => y.tahta), p.eski, p.ayri], [['b-2'], 1, false])
  assert.equal(kilitsizPlani(tumu, 'b', [x('b-2', '2.29.0', 3)], mod, 4).ayri, true)
})
test('tek tahtaya gönderirken kaynak (v2.89.1): başka okuldan yeni alınan düzen listenin başında', () => {
  const k = (n, zaman) => ({ duzen: { ...duzen, simgeler: [{ ad: n + '.desktop', yer: '1,1' }] }, tahta: n, zaman }), s = [{ id: 'a', ad: 'A' }, { id: 'b', ad: 'B' }, { id: 'c', ad: 'C' }]
  let a = { masaustuDuzeni: { ...k('eski', 1), okul: 'b' }, masaustuDuzenleri: { b: k('eski', 1), c: k('eski', 2) } }
  a = duzenKaydet(a, 'a', k('yeni', 9)); assert.equal(kayitliDuzen(a, 'b').tahta, 'eski')
  assert.deepEqual(duzenKaynaklari(a, s).map((x) => [x.kayit.tahta, x.kayit.zaman, x.okullar]), [['yeni', 9, ['A']], ['eski', 2, ['B', 'C']]])
  assert.deepEqual(duzenKaynaklari({}, s), []); assert.equal(duzenKaynaklari({ masaustuDuzeni: k('ortak', 1) }, s).length, 1)
})

test('alinacakDuzen (v2.91): önce masaüstünün şu anki hâli, yoksa tahtada kaydedilen', () => {
  const simdi = { ...duzen, simgeler: [...duzen.simgeler, { ad: 'tahta-takildi.desktop', yer: '1781,17' }, { ad: 'Gelen', yer: '1781,117' }] }
  assert.deepEqual(alinacakDuzen({ masaustu: duzen, masaustu_simdi: simdi }), { duzen: simdi, canli: true })
  assert.deepEqual(alinacakDuzen({ masaustu: null, masaustu_simdi: simdi }).canli, true)
  assert.deepEqual(alinacakDuzen({ masaustu: duzen }), { duzen, canli: false })
  assert.deepEqual(alinacakDuzen({ masaustu: duzen, masaustu_simdi: { ...simdi, simgeler: [] } }), { duzen, canli: false })
  for (const v of [null, {}, { masaustu: null, masaustu_simdi: null }]) assert.equal(alinacakDuzen(v), null)
  assert.match(alinacakYazi({ duzen: simdi, canli: true }), /5 simgenin şu anki yeri/)
})
