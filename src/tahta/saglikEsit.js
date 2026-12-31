// Sağlık ölçümleri cihazlar arasında ortak (v2.85.1): telefonda ölçülen bilgisayarda da görünür. Mehmet Karadeniz, 2026-2027
// yerel, uzak: { kimlik: { v, zaman } }. al: ötekinde daha yeni olanlar, ver: bu cihazda daha yeni olanlar. 7 günden eskisi taşınmaz.
import { OLCUM_OMRU } from './kareUyari.js'
export const KAYIT_SINIRI = 20000   // tek kayıt; Firestore belgesi (okul başına bir tane) 1 MB'ı aşmasın
const gecerli = (x, simdi) => !!x && !!x.v && Number.isFinite(x.zaman) && simdi - x.zaman < OLCUM_OMRU
export function saglikFarki(yerel, uzak, simdi = Date.now()) {
  const al = {}, ver = {}
  for (const k of new Set([...Object.keys(yerel), ...Object.keys(uzak)])) {
    const y = gecerli(yerel[k], simdi) ? yerel[k] : null, u = gecerli(uzak[k], simdi) ? uzak[k] : null
    if (u && (!y || u.zaman > y.zaman)) al[k] = u
    else if (y && (!u || y.zaman > u.zaman)) ver[k] = y
  }
  return { al, ver }
}
// Ölçüm metin olarak saklanır: iç içe dizi Firestore'a yazılamaz.
export const saglikPaketle = (l) => Object.fromEntries(Object.entries(l).map(([k, x]) => [k, { v: JSON.stringify(x.v), zaman: x.zaman }]).filter(([, x]) => x.v.length <= KAYIT_SINIRI))
export function saglikCoz(l) {
  const r = {}
  for (const [k, x] of Object.entries(l || {})) try { r[k] = { v: JSON.parse(x.v), zaman: x.zaman } } catch (e) {}
  return r
}
