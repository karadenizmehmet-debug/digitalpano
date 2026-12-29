// Masaüstü düzeni (v2.48): denetim, kayıt, kilitli ve kilitsiz tahtaya gönderme. Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import { anahtarUret, dogrula } from '../src/tahta/imza.js'
import { duzenTemiz } from '../src/tahta/protokol.js'
import { duzenEngel, duzenYazi, kayitliDuzen } from '../src/tahta/betik.js'
import { betikPaketYap } from '../src/tahta/betikOkul.js'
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
  assert.match(duzenEngel('1.0.55', '2.13.0'), /Kilit v1\.0\.56/); assert.match(duzenEngel('1.0.56', '2.12.0'), /Betik v2\.13\.0/); assert.equal(duzenEngel('1.0.56', '2.13.0'), null)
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
