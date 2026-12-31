// Yedek hattın (ppng.io) ortak gönderim sırası (v2.87): kilitli ve kilitsiz tahtalar aynı sırayı kullanır. Mehmet Karadeniz, 2026-2027
// Tarayıcı aynı sunucuya en çok 6 bağlantı açar; biri panelin gelen kutusu, biri tek kullanımlık yanıt kutusudur. Kapalı tahtaya
// gönderim, süresi dolana kadar bağlantı tutar. Yoklamalar en çok 3 yer kullanır, dördüncü yer hep komutlara kalır.
// Öncelik: 2 komut, 1.5 son açık bilinen tahta, 1 ilk el sıkışma, 0.8 kilitsiz yoklama, 0.5 yeniden deneme, 0 kimlik sorusu.
export const KOMUT_ONCELIK = 2
const sinir = (oncelik) => (oncelik >= KOMUT_ONCELIK ? 4 : 3)
let suren = 0
const bekleyen = []   // { oncelik, coz }, öncelik sırasında
export function yerAl(oncelik = KOMUT_ONCELIK) {
  if (suren < sinir(oncelik)) { suren++; return Promise.resolve() }
  return new Promise((coz) => {
    let i = bekleyen.length
    while (i > 0 && bekleyen[i - 1].oncelik < oncelik) i--
    bekleyen.splice(i, 0, { oncelik, coz })
  })
}
export function yerBirak() {
  suren--
  if (bekleyen.length && suren < sinir(bekleyen[0].oncelik)) { suren++; bekleyen.shift().coz() }
}
