// Kilit-Pano: Tahta Ayar betiğinin çok tahtaya yayılımı (saf), v2.16. Mehmet Karadeniz, 2026-2027
// Önce tek deneme tahtası. Orada sorunsuz biterse "Hepsine gönder" açılır. Tahtalar sırayla, birer birer alır;
// herhangi bir hata yayılımı durdurur (kalanlara gitmez). Yalnız kilitli tahtaya gönderilir: ders bölünmez, iş
// tahtada hemen çalışır, sonucu imzalı durumdan (15–30 sn'de bir) okunur. Panelde yeni zamanlayıcı yok, tahtada da.
import { betikDestekli, duzenEngel, hataYazi, sistemEngel } from './betik.js'
import { surumKarsilastir } from './toplu.js'

export const YAYILIM_TURLERI = ['uygula', 'yer-imleri', 'paket', 'sistem', 'masaustu']
export const YAYILIM_KOMUT = { uygula: 'ayar-uygula', 'yer-imleri': 'ayar-yer-imleri', paket: 'ayar-guncelle', sistem: 'ayar-sistem-guncelle', masaustu: 'ayar-masaustu' }
const ISLEM = { uygula: 'uygula', 'yer-imleri': 'yer-imleri', paket: 'guncelle', sistem: 'sistem-guncelle', masaustu: 'masaustu' }
// Betik işi en çok 10 dk çalışır (kilit IS_SURESI_MS). Sonuç bundan da geç gelmezse hata sayılır.
export const SONUC_BEKLEME_MS = 12 * 60000
// Sistem güncellemesi (v2.18) tahtada en çok 90 dk çalışır.
export const SISTEM_BEKLEME_MS = 95 * 60000
const beklemeMs = (tur) => (tur === 'sistem' ? SISTEM_BEKLEME_MS : SONUC_BEKLEME_MS)

export const yeniYayilim = ({ tur, veri = null, surum = null, buf = null, manifesto = null, okul, deneme, ids }) => {
  if (!YAYILIM_TURLERI.includes(tur)) throw new Error('Yayılım türü geçersiz')
  if (!ids.includes(deneme)) throw new Error('Deneme tahtası listede olmalı')
  return { tur, veri, surum, buf, manifesto, okul, deneme, ids: [deneme, ...ids.filter((x) => x !== deneme)], asama: 'deneme', sonuc: {}, hata: null, gonderen: null, bekleyen: {} }
}

// Bir tahtanın yayılımdaki yeri:
// tamam | uyari | guncel | hata (bitti) · gonderiliyor | bekleniyor (iş tahtada) · sirada (kilitli, gönderilecek)
// acik | bagli-degil (sonra alır) · eski-kilit | betik-yok (atlanır)
export function yayilimHal(id, d, is) {
  if (is.sonuc[id]) return is.sonuc[id]
  if (is.gonderen === id) return 'gonderiliyor'
  if (is.bekleyen[id]) return 'bekleniyor'
  if (!d || d.durum !== 'bağlı') return 'bagli-degil'
  if (!betikDestekli(d.surum)) return 'eski-kilit'
  const b = d.betik && d.betik.surum
  if (is.tur === 'sistem' && sistemEngel(d.surum, b)) return 'sistem-yok'
  if (is.tur === 'masaustu' && duzenEngel(d.surum, b)) return 'duzen-yok'
  if (is.tur !== 'paket' && !b) return 'betik-yok'
  // Deneme tahtası atlanmaz: gönderilir, "zaten kurulu" yanıtı gelirse güncel sayılır (deneme adayı zaten eski sürümlüdür).
  if (is.tur === 'paket' && id !== is.deneme && b && surumKarsilastir(b, is.surum) >= 0) return 'guncel'
  if (d.kilitli !== true) return 'acik'
  return 'sirada'
}

const BITMIS = ['tamam', 'uyari', 'guncel', 'hata', 'eski-kilit', 'betik-yok', 'sistem-yok', 'duzen-yok']
const basarili = (h) => h === 'tamam' || h === 'uyari' || h === 'guncel'

// Sıradaki tahta: aynı anda tek iş. Deneme aşamasında yalnız deneme tahtası, sonra ötekiler sırayla.
export function yayilimSiradaki(is, durumlar) {
  if (!is || is.gonderen || Object.keys(is.bekleyen).length) return null
  if (is.asama === 'deneme') return yayilimHal(is.deneme, durumlar[is.deneme], is) === 'sirada' ? is.deneme : null
  if (is.asama !== 'hepsi') return null
  return is.ids.find((id) => id !== is.deneme && yayilimHal(id, durumlar[id], is) === 'sirada') || null
}

// Bir tahtanın sonucu yazılır; hata yayılımı durdurur, denemenin başarısı Hepsine gönder'i açar.
function sonucYaz(is, id, sonuc, yazi) {
  const bekleyen = { ...is.bekleyen }; delete bekleyen[id]
  const y = { ...is, gonderen: is.gonderen === id ? null : is.gonderen, bekleyen, sonuc: { ...is.sonuc, [id]: sonuc } }
  if (sonuc === 'hata') return { ...y, asama: 'durdu', hata: { id, yazi: yazi || 'olmadı', asama: is.asama } }
  if (yazi) y.uyarilar = { ...(is.uyarilar || {}), [id]: yazi }
  if (is.asama === 'deneme' && id === is.deneme) y.asama = 'hazir'
  return y
}

// Gönderim başladı.
export const yayilimGonderiyor = (is, id) => ({ ...is, gonderen: id })

// Tahtanın komut yanıtı. d: gönderim anındaki durum (sonucu durumdan ayırmak için son işin zamanı saklanır).
export function yayilimYanit(is, id, r, d, simdi) {
  const v = (r && r.veri) || {}
  if (!r || !r.ok) return sonucYaz(is, id, 'hata', r && r.hata ? r.hata : hataYazi(v))
  if (is.tur === 'paket') {
    if (v.sonuc === 'kuruldu') return sonucYaz(is, id, 'tamam')
    if (v.sonuc === 'zaten-kurulu') return sonucYaz(is, id, 'guncel')
    return sonucYaz(is, id, 'hata', 'Beklenmeyen yanıt')
  }
  if (v.sonuc !== 'bekliyor') return sonucYaz(is, id, 'hata', 'Beklenmeyen yanıt')
  const son = d && d.betik && d.betik.son
  return { ...is, gonderen: null, bekleyen: { ...is.bekleyen, [id]: { islem: ISLEM[is.tur], once: son ? son.islem + '|' + son.zaman : '', gitti: simdi } } }
}

// Gönderim yanıt vermeden koptu (bağlantı gitti, süre doldu).
export const yayilimKoptu = (is, id, neden) => sonucYaz(is, id, 'hata', 'Yanıt gelmedi' + (neden ? ' (' + neden + ')' : ''))

// İmzalı durum geldi ya da zaman geçti: tahtada bekleyen işin sonucu okunur.
export function yayilimDurum(is, durumlar, simdi) {
  let y = is
  for (const id of Object.keys(is.bekleyen)) {
    const b = is.bekleyen[id], d = durumlar[id], bt = d && d.betik, son = bt && bt.son
    const kuyrukta = bt && Array.isArray(bt.bekleyen) && bt.bekleyen.includes(b.islem)
    const yeni = son && son.islem === b.islem && son.islem + '|' + son.zaman !== b.once
    if (yeni && !kuyrukta && son.sonuc !== 'calisiyor') {
      y = son.sonuc === 'tamam' ? sonucYaz(y, id, 'tamam') : son.sonuc === 'uyari' ? sonucYaz(y, id, 'uyari', 'Uyarıyla bitti') : sonucYaz(y, id, 'hata', 'Betik hatayla bitti')
    } else if (simdi - b.gitti > beklemeMs(is.tur)) y = sonucYaz(y, id, 'hata', 'Sonuç ' + Math.round(beklemeMs(is.tur) / 60000) + ' dakikada gelmedi')
  }
  return y
}

// Deneme tamam: kalan tahtalara geçilir.
export const hepsineGonder = (is) => (is.asama === 'hazir' ? { ...is, asama: 'hepsi' } : is)
// Hatadan sonra kullanıcı isterse: hatalı tahta atlanır, gönderilmemiş kalanlarla sürer (deneme hatasında olmaz).
export const kalanlarlaSurdur = (is) => (is.asama === 'durdu' && is.hata && is.hata.asama === 'hepsi' ? { ...is, asama: 'hepsi', hata: null } : is)

// Özet: { tamam, uyari, guncel, hata, atlanan, bekleyen, sirada, gonderilmedi, toplam, bitti }
export function yayilimOzet(is, durumlar) {
  const o = { tamam: 0, uyari: 0, guncel: 0, hata: 0, atlanan: 0, bekleyen: 0, sirada: 0, gonderilmedi: 0, toplam: is.ids.length, bitti: false }
  for (const id of is.ids) {
    const h = yayilimHal(id, durumlar[id], is)
    if (h === 'tamam') o.tamam++; else if (h === 'uyari') o.uyari++; else if (h === 'guncel') o.guncel++; else if (h === 'hata') o.hata++
    else if (h === 'eski-kilit' || h === 'betik-yok' || h === 'sistem-yok' || h === 'duzen-yok') o.atlanan++
    else if (h === 'acik' || h === 'bagli-degil') o.bekleyen++
    else o.sirada++
    if (!BITMIS.includes(h)) o.gonderilmedi++
  }
  o.bitti = is.asama === 'hepsi' && !is.gonderen && !Object.keys(is.bekleyen).length && is.ids.every((id) => BITMIS.includes(yayilimHal(id, durumlar[id], is)))
  return o
}

// Deneme tahtası olabilecekler: bağlı, kilit 1.0.24+. Pakette betiği yok ya da eski olan (deneme bir şey denesin),
// öteki işlerde betiği kurulu olan.
export function denemeAdayi(tur, d, surum) {
  if (!d || d.durum !== 'bağlı' || !betikDestekli(d.surum)) return false
  const b = d.betik && d.betik.surum
  if (tur === 'sistem') return !sistemEngel(d.surum, b)
  if (tur === 'masaustu') return !duzenEngel(d.surum, b)
  return tur === 'paket' ? !b || surumKarsilastir(b, surum) < 0 : !!b
}

export const HAL_AD = { tamam: 'tamam', uyari: 'uyarıyla bitti', guncel: 'zaten güncel', hata: 'olmadı', gonderiliyor: 'gönderiliyor', bekleniyor: 'tahtada çalışıyor',
  sirada: 'sırada', acik: 'açık, kilitlenince alır', 'bagli-degil': 'bağlı değil, bağlanınca alır', 'eski-kilit': 'kilit v1.0.24 öncesi, atlandı', 'betik-yok': 'betik kurulu değil, atlandı', 'sistem-yok': 'kilit v1.0.29 / betik v2.4.0 öncesi, atlandı', 'duzen-yok': 'kilit v1.0.56 / betik v2.13.0 öncesi, atlandı' }
export { basarili as yayilimBasarili }
