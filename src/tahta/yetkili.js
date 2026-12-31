// KAYNAK: tahta-kilit/shared/yetkili.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Sınırlı panel kullanıcısı (1.0.75): idareci panele Google ile girer, komutlarını kendi anahtarıyla imzalar. Neyi
// yapabileceği panelin imzaladığı belgede yazar: { t: 'yetkili', no, ad, okullar, acik, izinler }. Tahta belgeyi ve
// izni kendisi denetler; belge süresizdir, iptal listesiyle ('yetkili-iptal') kalkar.
import { imzala, dogrula } from './imza.js'
import { komutCoz } from './protokol.js'

// İzin → çalıştırabildiği komutlar. Burada olmayan her komut yalnız panel anahtarıyla çalışır.
export const IZIN_KOMUT = {
  kilitle: ['kilitle'],
  ac: ['ac'],
  mesaj: ['mesaj'],
  ekran: ['ekran-kapat', 'ekran-ac'],
  guc: ['yeniden-baslat', 'kapat'],
  baslat: ['uyandir'],
  kayit: ['kayitlar'],
}
export const AZAMI_YETKILI_IPTAL = 2000
export const yetkiliNoGecerli = (n) => Number.isInteger(n) && n >= 1 && n <= 1e9

export const yetkiliBelgeYap = ({ no, ad, okullar, acik, izinler }, panelGizli) => imzala({ t: 'yetkili', no, ad, okullar, acik, izinler }, panelGizli)

export function yetkiliBelgeCoz(belge, panelAcik, okul) {
  const b = dogrula(belge, panelAcik)
  if (!b || b.t !== 'yetkili' || !yetkiliNoGecerli(b.no)) return null
  if (typeof b.ad !== 'string' || !b.ad || b.ad.length > 80 || typeof b.acik !== 'string') return null
  if (!Array.isArray(b.okullar) || !b.okullar.includes(okul) || !Array.isArray(b.izinler)) return null
  return b
}

// 'durum' her belgeyle sorulabilir (tahtayı görmek).
export const izinliMi = (izinler, komut) => komut === 'durum' || izinler.some((i) => Object.hasOwn(IZIN_KOMUT, i) && IZIN_KOMUT[i].includes(komut))

export const yetkiliKomutZarfi = (zarf, belge) => ({ ...zarf, belge })

// Panelden gelen komut: belgesizse panel anahtarıyla, belgeliyse yetkilinin anahtarıyla doğrulanır. Dönen gövdede
// yetkili alanı { no, ad } ya da null'dır (istemcinin gövdeye yazdığı değer yok sayılır). iptal: iptal edilen belge numaraları (Set).
export function panelKomutuCoz(zarf, { panelAcik, okul, iptal }) {
  if (!zarf || typeof zarf !== 'object') return null
  if (zarf.belge === undefined) { const g = komutCoz(zarf, panelAcik); return g ? { ...g, yetkili: null } : null }
  const b = yetkiliBelgeCoz(zarf.belge, panelAcik, okul)
  if (!b || iptal.has(b.no)) return null
  const g = komutCoz(zarf, b.acik)
  return g && izinliMi(b.izinler, g.komut) ? { ...g, yetkili: { no: b.no, ad: b.ad } } : null
}
