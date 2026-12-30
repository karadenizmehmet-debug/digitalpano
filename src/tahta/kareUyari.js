// Karedeki uyarı yuvarlakları (v2.81): tahta listesinden sağlık sorunu ve bekleyen güncelleme görünür. Mehmet Karadeniz, 2026-2027
// Sağlık: panelin üstündeki kırmızı uyarı (takıldı, düzgün kapanmıyor) ya da bu cihazdaki son ölçüm; 7 günden eski ölçüm sayılmaz.
// saglik: { tur, zaman } ya da null. uyg: uygulamaDurumu. pardus: bekleyen paket sayısı.
// Dönen: en çok iki satır [{ is: saglik | guncelleme, tur: kotu | uyari, ad }]
export const OLCUM_OMRU = 7 * 86400000
export function kareUyari({ sorun = false, saglik = null, uyg = null, pardus = null }, simdi = Date.now()) {
  const l = [], olcum = saglik && saglik.tur !== 'iyi' && simdi - saglik.zaman < OLCUM_OMRU ? saglik.tur : null
  if (sorun || olcum) l.push({ is: 'saglik', tur: sorun || olcum === 'kotu' ? 'kotu' : 'uyari', ad: 'sağlık uyarısı var' })
  const g = [uyg && uyg.tur === 'uyari' && 'uygulama', pardus > 0 && 'Pardus'].filter(Boolean)
  if (g.length) l.push({ is: 'guncelleme', tur: 'uyari', ad: g.join(' ve ') + ' güncellemesi var' })
  return l
}
