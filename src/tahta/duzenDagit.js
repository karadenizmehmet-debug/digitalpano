// Masaüstü düzenini bütün okullara gönderme ve tahtaya özel düzen modu (v2.89): saf mantık. Mehmet Karadeniz, 2026-2027
// Kilitli tahta: ayar.duzenBekler[kimlik] = zaman işaretlenir, tahta panele bağlanınca düzeni alır (tahtada düzen olsa da).
// Kilitsiz tahta: okul paketiyle gider. Okulda uygulanmamış paket varsa o ezilmesin diye her tahtaya ayrı paket yazılır.
import { DUZEN_MODLARI } from './protokol.js'
import { duzenBetikDestekli, kayitliDuzen } from './betik.js'
import { kilitKimligi, modAyir } from './betikOkul.js'

// Tahtaya özel mod: ayar.tahtaDuzenModlari[kimlik]. mod 'okul': özel ayar silinir. Kilitsiz tahtada kimlik = kilitKimligi (kat gibi).
export function tahtaModuYaz(ayar, idler, mod, simdi = Date.now()) {
  const m = { ...(ayar.tahtaDuzenModlari || {}) }, s = { ...(ayar.duzenSecimleri || {}) }
  for (const id of idler) { if (DUZEN_MODLARI.includes(mod)) m[id] = mod; else delete m[id]; s[id] = simdi }
  return { ...ayar, tahtaDuzenModlari: m, duzenSecimleri: s }
}
// Kurulum penceresinde seçilen mod (kilit 1.0.80, betik 2.29.0): bir kez tahtanın özel ayarı olur. Sonradan panelde yapılan seçim geçerlidir.
// Yeni bir şey yoksa ayar'ın kendisi döner (yazma yapılmaz).
export function secimAl(ayar, id, secim) {
  if (!secim || !DUZEN_MODLARI.includes(secim.mod) || !Number.isFinite(secim.zaman) || ((ayar.duzenSecimleri || {})[id] || 0) >= secim.zaman) return ayar
  return (ayar.tahtaDuzenModlari || {})[id] === secim.mod ? ayar : tahtaModuYaz(ayar, [id], secim.mod, secim.zaman)
}
export const secimleriAl = (ayar, okul, betikler) => betikler.reduce((a, x) => secimAl(a, kilitKimligi(okul, x.tahta), x.duzenSecim), ayar)
export const ozelModlar = (ayar, idler) => idler.filter((id) => DUZEN_MODLARI.includes((ayar.tahtaDuzenModlari || {})[id]))

// Panelde kayıtlı farklı düzenler, en son alınan başta (v2.89.1): [{ kayit, okullar: [ad] }]. Tek tahtaya gönderirken buradan seçilir;
// yoksa tahtanın kendi okulunun eski düzeni giderdi. Aynı düzen birkaç okulda kayıtlıysa bir kez görünür.
export function duzenKaynaklari(ayar, schools) {
  const l = new Map(), ekle = (kayit, ad) => { if (!kayit) return; const k = JSON.stringify(kayit.duzen), v = l.get(k) || { kayit, okullar: [] }; if ((kayit.zaman || 0) > (v.kayit.zaman || 0)) v.kayit = kayit; if (ad) v.okullar.push(ad); l.set(k, v) }
  for (const s of schools) if (((ayar && ayar.masaustuDuzenleri) || {})[s.id]) ekle(kayitliDuzen({ masaustuDuzenleri: ayar.masaustuDuzenleri }, s.id), s.ad)
  ekle(kayitliDuzen({ masaustuDuzeni: ayar && ayar.masaustuDuzeni }), null)
  return [...l.values()].sort((a, b) => (b.kayit.zaman || 0) - (a.kayit.zaman || 0))
}
// Seçilen okulların kaydı bu düzen olur; kilitli tahtalar işaretlenir.
export function duzenDagit(ayar, { kayit, okullar, kilitliler, zaman }) {
  const k = { duzen: kayit.duzen, tahta: kayit.tahta, zaman }
  return { ...ayar, masaustuDuzenleri: { ...(ayar.masaustuDuzenleri || {}), ...Object.fromEntries(okullar.map((o) => [o, k])) },
    duzenBekler: { ...(ayar.duzenBekler || {}), ...Object.fromEntries(kilitliler.map((id) => [id, zaman])) } }
}
// Kilitli listede durup şimdi yalnız betikli olan tahta işaretlenmez (ayar.tahtaMod).
export const kilitliHedefler = (tumu, okullar, mod = {}) => tumu.filter((t) => okullar.includes(t.okul) && mod[t.id] !== 'betik').map((t) => t.id)
// Okulun kilitsiz tahtaları → { hedefler, eski, ayri }. betikler: durumCoz çıktısı, okulPaket: okul paketinin son sürümü.
export function kilitsizPlani(tumu, okul, betikler, mod, okulPaket) {
  const l = modAyir(tumu.filter((t) => t.okul === okul), betikler, {}, {}, mod || {}).kilitsizler, hedefler = l.filter((x) => duzenBetikDestekli(x.betik))
  return { hedefler, eski: l.length - hedefler.length, ayri: l.some((x) => (x.paket || 0) < (okulPaket || 0)) }
}
