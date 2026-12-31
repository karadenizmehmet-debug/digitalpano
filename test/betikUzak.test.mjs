// Kilitsiz tahtada uzaktan ekran (v2.90): imzalı istek, hazırlık döngüsü, tahta anahtarının kaydı. Mehmet Karadeniz, 2026-2027
import test from 'node:test'
import assert from 'node:assert/strict'
import nacl from 'tweetnacl'
import { anahtarUret, dogrula } from '../src/tahta/imza.js'
import { kutudanAl } from '../src/tahta/ogretmen.js'
import { uzakOdaGecerli } from '../src/tahta/uzak.js'
import { betikUzakIste, betikUzakIstegi, betikUzakSebep, uzakPaketi } from '../src/tahta/betikUzak.js'

const b64 = (u) => Buffer.from(u).toString('base64'), panel = anahtarUret(), kutu = nacl.box.keyPair(), acik = b64(kutu.publicKey)
const surumler = [{ surum: '1.0.81', sha256: 'a'.repeat(64), boyut: 5 }], paket = uzakPaketi(surumler)
const temel = { okul: 'o', tahta: 't-1', kip: 'arka', gizli: panel.gizli, paket, bekle: async () => {} }
// yanitlar: kutusuz isteklere sırayla verilir; kutulu istek 'tamam' alır
const sahte = (yanitlar, giden = []) => [giden, async ({ govde }) => { const g = dogrula(JSON.parse(govde.slice(5)), panel.acik); giden.push(g); return { teslim: true, b: g.kutu ? { uzak: 'tamam' } : yanitlar.shift() } }]

test('neden ve paket', () => {
  const o = { betik: '2.30.0', acik: true, depo: '1.0.70', paket }
  assert.equal(betikUzakSebep(o), null); assert.match(betikUzakSebep({ ...o, betik: '2.29.0' }), /güncelleyin/); assert.match(betikUzakSebep({ ...o, acik: false }), /açık/); assert.match(betikUzakSebep({ ...o, depo: null }), /USB/); assert.equal(betikUzakSebep({ ...o, depo: undefined }), null)
  assert.equal(uzakPaketi([{ surum: '1.0.80' }]), null); assert.equal(uzakPaketi([]), null); assert.match(paket.adres, /^https:\/\/.*tahta-kilit-1\.0\.81\.paket$/)
  assert.throws(() => betikUzakIstegi({ okul: 'o', tahta: 't-1', kip: 'x', paket }, panel.gizli))
})
test('hazırlanır, anahtar ilk görüşte kaydedilir, oturum anahtarı yalnız kutuda gider', async () => {
  const [giden, zil] = sahte([{ uzak: 'hazirlaniyor' }, { uzak: 'hazirlaniyor' }, { uzak: 'hazir', acik }]); let yazilan = null, n = 0
  const s = await betikUzakIste({ ...temel, zil, anahtarYaz: async (a) => { yazilan = a }, hazirlaniyor: () => n++ })
  assert.equal(yazilan, acik); assert.equal(n, 2); assert.equal(giden.length, 4); assert.equal(new Set(giden.map((g) => g.yanit)).size, 4)
  const son = giden[3], ic = kutudanAl(son.kutu, b64(kutu.secretKey)); assert.equal(ic.anahtar, b64(s.ana)); assert.equal(ic.oda, s.oda); assert.ok(uzakOdaGecerli(ic.oda, ic.bilet)); assert.notEqual(ic.bilet, s.bilet)
  assert.ok(!JSON.stringify(son).includes(b64(s.ana)))
})
test('anahtar değişmişse onaysız bağlanılmaz; hata nedeni yazılır', async () => {
  const baska = b64(nacl.box.keyPair().publicKey), [giden, zil] = sahte([{ uzak: 'hazir', acik }])
  await assert.rejects(betikUzakIste({ ...temel, zil, kayitli: baska, degistiSor: async () => false, anahtarYaz: async () => assert.fail() }), { kod: 'degisti' }); assert.equal(giden.length, 1)
  let y = null; await betikUzakIste({ ...temel, zil: sahte([{ uzak: 'hazir', acik }])[1], kayitli: baska, degistiSor: async () => true, anahtarYaz: async (a) => { y = a } }); assert.equal(y, acik)
  await betikUzakIste({ ...temel, zil: sahte([{ uzak: 'hazir', acik }])[1], kayitli: acik, anahtarYaz: async () => assert.fail() })
  await assert.rejects(betikUzakIste({ ...temel, zil: sahte([{ uzak: 'depo-yok' }])[1] }), /USB/); await assert.rejects(betikUzakIste({ ...temel, zil: async () => ({ teslim: false, b: null }) }), /ulaşılamadı/)
  assert.equal(await betikUzakIste({ ...temel, zil: sahte([{ uzak: 'hazirlaniyor' }])[1], iptal: () => true }), null)
})
