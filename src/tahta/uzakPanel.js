// Panelden uzaktan ekran (v2.82, kilit 1.0.73+): tahtaya imzalı 'uzak-ac' gider, görüntü şifreli hattan gelir; Firebase
// kullanılmaz. Anahtar ve aktarma bileti tahtanın kutusuna kapatılır. Mehmet Karadeniz, 2026-2027
import nacl from 'tweetnacl'
import { kutuyaKoy } from './ogretmen.js'
import { surumKarsilastir } from './toplu.js'
import { UZAK_SURUM, b64url, biletMetni, cozB64, uzakOdaUret } from './uzak.js'

// Beklemeden bağlan (v2.89): açık tahtadaki 60 saniyelik izin sorusu geçilir. Tahtada "Uzaktan yardım açık" bandı ve Bitir yine görünür.
const GEC_SURUM = '1.0.80'
export const gecDestekli = (surum) => /^\d+\.\d+\.\d+$/.test(surum || '') && surumKarsilastir(surum, GEC_SURUM) >= 0

const YINELE_MS = 4000, HAZIRLIK_MS = 4 * 60000

// Bağlanılamıyorsa nedeni, bağlanılabiliyorsa null.
export function uzakSebep(d, t) {
  if (d.durum !== 'bağlı') return 'Tahta açık ve bağlı olmalı'
  if (!/^\d+\.\d+\.\d+$/.test(d.surum || '') || surumKarsilastir(d.surum, UZAK_SURUM) < 0) return 'Önce uygulamayı güncelleyin'
  if (typeof d.kilitli !== 'boolean') return 'Tahtanın durumu bekleniyor'
  return t.yardimciAcik ? null : 'Kurulum bilgisinde kutu anahtarı eksik'
}
export const HATA = { kilitli: 'tahta kilitlendi, yeniden deneyin', acik: 'tahta açıldı, yeniden deneyin', 'arka-internet': 'gerekli programlar indirilemedi, tahtanın internetine bakın', 'arka-paket': 'gerekli programlar açılamadı', 'arka-yer': 'tahtada yer az', 'arka-hata': 'gerekli programlar hazırlanamadı', uzun: 'hazırlık uzun sürdü, birazdan yeniden deneyin' }
export const uzakHataYazi = (kod) => HATA[kod] || 'tahta kabul etmedi'
// Tahtanın oturumu bitirme nedeni → ekranda görünen yazı
export const BITIS = { 'izin-yok': 'Tahtada izin verilmedi.', tahtadan: 'Tahtadan bitirildi.', kilitlendi: 'Tahta kilitlendi, bağlantı bitti.', acildi: 'Tahta açıldı, arka masaüstü kapandı.', hareketsiz: '10 dakika dokunulmadı, bağlantı kapandı.', sure: 'Bir saatlik süre doldu.', yeni: 'Tahtaya başka bir yerden bağlanıldı.', ekran: 'Tahtanın ekranı alınamadı.', baskasi: 'Tahtaya başka bir yerden bağlanıldı.' }
export const bitisYazi = (neden) => BITIS[neden] || 'Bağlantı bitti.'

export function uzakBiletleri(oda, gizliB64) {
  const g = cozB64(gizliB64), imza = (rol) => b64url(nacl.sign.detached(biletMetni(rol, oda), g))
  return { tahta: imza('tahta'), telefon: imza('telefon') }
}

// Oturumu açtırır. Döner: { ana, oda, bilet } (panel tarafı). Arka kipte ilk kullanımda tahta programları hazırlar: beklenir.
export async function uzakIste({ b, t, gizli, kip, hazirlaniyor = () => {}, iptal = () => false, bekle = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const bas = Date.now()
  for (;;) {
    const ana = crypto.getRandomValues(new Uint8Array(32)), oda = uzakOdaUret(), bilet = uzakBiletleri(oda, gizli)
    const r = await b.komut('uzak-ac', { kip, kutu: kutuyaKoy({ anahtar: btoa(String.fromCharCode(...ana)), oda, bilet: bilet.tahta }, t.yardimciAcik) })
    if (r.ok) return { ana, oda, bilet: bilet.telefon }
    const kod = r.veri && r.veri.hata
    if (kod !== 'hazirlaniyor') throw Object.assign(new Error(uzakHataYazi(kod)), { kod })
    if (Date.now() - bas > HAZIRLIK_MS) throw Object.assign(new Error(HATA.uzun), { kod: 'uzun' })
    hazirlaniyor(); await bekle(YINELE_MS)
    if (iptal()) return null
  }
}
