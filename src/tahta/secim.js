// Seçilen tahtalara ortak iş (v2.57). Mehmet Karadeniz, 2026-2027
// Kilitli tahtaya imzalı komut, betikli tahtaya zil isteği ya da imzalı tahta paketi gider. Burada yalnız "hangi tahtaya ne gider, hangisi neden atlanır".
import { duzenEngel, duzenBetikDestekli, sistemEngel, SIFIR_KILIT } from './betik.js'
import { gucDestekli, istekDestekli, mesajDestekli, seciliSifirDestekli, tahtaPaketDestekli } from './betikOkul.js'
import { surumKarsilastir } from './toplu.js'

const SURUM = /^\d+\.\d+\.\d+$/, GUNCELLE = 'önce güncelleyin'
// Kilitli tahta: is → komut. veri: { metin, adimlar, liste, duzen }
const KOMUT = {
  mesaj: (v) => ['mesaj', { metin: v.metin, sn: 15 }],
  karart: () => ['ekran-kapat', {}],
  uyandir: () => ['ekran-ac', {}],
  'yeniden-baslat': () => ['yeniden-baslat', {}],
  kapat: () => ['kapat', {}],
  uygula: (v) => ['ayar-uygula', v.adimlar ? { adimlar: v.adimlar } : {}],
  imler: (v) => ['ayar-yer-imleri', { liste: v.liste }],
  duzen: (v) => ['ayar-masaustu', { duzen: v.duzen }],
  sistem: () => ['ayar-sistem-guncelle', {}],
  geri: (v) => ['ayar-sifirla', { tur: 'secili', adimlar: v.adimlar }]
}
function kilitEngel(is, d) {
  if (d.durum !== 'bağlı') return 'bağlı değil'
  const betik = d.betik && d.betik.surum
  if (['uygula', 'imler', 'duzen', 'sistem', 'geri'].includes(is) && !betik) return 'betik kurulu değil'
  if (is === 'duzen' && duzenEngel(d.surum, betik)) return GUNCELLE
  if (is === 'sistem' && sistemEngel(d.surum, betik)) return GUNCELLE
  if (is === 'geri' && !(SURUM.test(d.surum || '') && surumKarsilastir(d.surum, SIFIR_KILIT) >= 0 && seciliSifirDestekli(betik))) return GUNCELLE
  return null
}
// Betikli tahta. Paketler kapalı tahtada bekler; zil işleri için tahta açık olmalı.
const ZIL = { mesaj: mesajDestekli, karart: istekDestekli, uyandir: istekDestekli, 'yeniden-baslat': gucDestekli, kapat: gucDestekli }
const PAKET = {
  uygula: (v) => ({ adimlar: v.adimlar }), imler: (v) => ({ yerImleri: v.liste }), duzen: (v) => ({ duzen: v.duzen }),
  sistem: (v) => ({ sistem: true, sistemZaman: v.sistemZaman || 'acilista' }), geri: (v) => ({ sifirla: v.adimlar }), guncelle: () => ({})
}
function betikEngel(is, x, acik) {
  if (ZIL[is]) return !ZIL[is](x.betik) ? GUNCELLE : acik !== true ? 'açık değil' : null
  if (!PAKET[is]) return 'kilitsiz tahtada yok'
  if (!tahtaPaketDestekli(x.betik)) return GUNCELLE
  if (is === 'duzen' && !duzenBetikDestekli(x.betik)) return GUNCELLE
  if (is === 'geri' && !seciliSifirDestekli(x.betik)) return GUNCELLE
  return null
}
// kilitli: [{ t, d }], betikli: [{ x, ad, acik }]. Dönen: { komutlar: [{ id, ad, komut, veri }], ziller: [{ x, ad }], paketler: [{ x, ad, alan }], atlanan: [{ ad, neden }] }
export function secimPlani(is, veri, kilitli, betikli) {
  const p = { komutlar: [], ziller: [], paketler: [], atlanan: [] }
  for (const { t, d } of kilitli) {
    const neden = KOMUT[is] ? kilitEngel(is, d) : 'kilitli tahtada yok'
    if (neden) { p.atlanan.push({ ad: t.ad, neden }); continue }
    const [komut, v] = KOMUT[is](veri); p.komutlar.push({ id: t.id, ad: t.ad, komut, veri: v })
  }
  for (const { x, ad, acik } of betikli) {
    const neden = betikEngel(is, x, acik)
    if (neden) p.atlanan.push({ ad, neden })
    else if (ZIL[is]) p.ziller.push({ x, ad })
    else p.paketler.push({ x, ad, alan: PAKET[is](veri) })
  }
  return p
}
export const secimSayi = (p) => p.komutlar.length + p.ziller.length + p.paketler.length
// "✓ 4 tahtaya gitti. Olmayan: 7-A (bağlı değil), 8-B (önce güncelleyin)"
export function secimSonucYazi(tamam, olmayan) {
  const o = olmayan.map((x) => x.ad + ' (' + x.neden + ')').join(', ')
  return (tamam ? '✓ ' + tamam + ' tahtada tamam.' : 'Hiçbir tahtada olmadı.') + (o ? ' Olmayan: ' + o + '.' : '')
}
