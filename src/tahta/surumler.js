// Yayındaki tahta sürümleri (v2.32): panelin sitesinde /tahta-surum/liste.json + tahta-kilit-X.Y.Z.paket.
// Sürüm eklemek: node scripts/tahta-surum-ekle.mjs <paket.tar.gz> "ne değişti". Paketi panel imzalar; burada imza yoktur.
// Mehmet Karadeniz, 2026-2027
import { surumKarsilastir } from './toplu.js'
import { PAKETLER } from './paketler.js'

// Panelde tahta için tek numara yazılır (v2.58): uygulamanın sürümü (1.0.64). İç betiğin numarası yalnız Durum tablosunda görünür.
// Tabloda olmayan betik, kendinden önceki en yakın uygulama sürümüyle yazılır; hepsinden eskiyse null.
export function uygulamaSurumu(betik) {
  if (!SURUM.test(betik || '')) return null
  if (PAKETLER[betik]) return PAKETLER[betik]
  const e = Object.keys(PAKETLER).filter((b) => surumKarsilastir(b, betik) < 0).sort(surumKarsilastir)
  return e.length ? PAKETLER[e[e.length - 1]] : null
}
export const surumYazi = (betik) => uygulamaSurumu(betik) || (SURUM.test(betik || '') ? '1.0.43 öncesi' : 'bilinmiyor')
// Tahtanın ve paketin yazdığı "betik v2.20.0" sözleri ekranda "uygulama 1.0.64" olur
export const sadeYazi = (m) => String(m || '').replace(/betik zaten v(\d+\.\d+\.\d+)/g, (_, b) => 'uygulama zaten ' + surumYazi(b)).replace(/betik v(\d+\.\d+\.\d+)/g, (_, b) => 'uygulama ' + surumYazi(b))

const SURUM = /^\d+\.\d+\.\d+$/
// Paket aslında .tar.gz'dir. Sitede .paket uzantısıyla durur: bazı sunucular .gz'yi yolda açtırır, özet tutmaz.
export const paketAdi = (surum) => 'tahta-kilit-' + surum + '.paket'

// Belleğe konacak kurulum ZIP'i (v2.33): özel tahta-kilit deposunun Releases'inde durur, tarayıcıda GitHub girişi ister.
// ZIP'i depodaki "USB kurulum paketi" iş akışı bu listeden üretir.
export const usbPaketAdresi = (surum) => 'https://github.com/karadenizmehmet-debug/tahta-kilit/releases/download/v' + surum + '/Kilit-Pano-USB-' + surum + '.zip'

// Liste okunur: bozuk satırlar atılır, en yeni sürüm başta. Liste hiç yoksa [].
export function surumListesiCoz(ham) {
  const l = ham && Array.isArray(ham.surumler) ? ham.surumler : []
  return l.filter((s) => s && SURUM.test(s.surum) && SURUM.test(s.betik) && Number.isInteger(s.boyut) && s.boyut > 0 && /^[0-9a-f]{64}$/.test(s.sha256))
    .map((s) => ({ surum: s.surum, betik: s.betik, boyut: s.boyut, sha256: s.sha256, tarih: String(s.tarih || ''), not: String(s.not || '').slice(0, 300) }))
    .sort((a, b) => surumKarsilastir(b.surum, a.surum))
}

// En yeni sürümün gerisindeki tahta sayısı. Kilitli: kilit sürümü, kilitsiz: betik sürümü. Sürümü bilinmeyen sayılmaz.
export function eskiSayisi(yeni, kilitliler, durumlar, kilitsizler) {
  if (!yeni) return 0
  // Yeni sürümü almış, kilitlenmeyi bekleyen tahta eski sayılmaz (v2.43).
  return kilitliler.filter((t) => { const d = durumlar[t.id] || {}, s = d.bekleyenSurum || d.surum; return SURUM.test(s || '') && surumKarsilastir(s, yeni.surum) < 0 }).length
    + kilitsizler.filter((b) => SURUM.test(b.betik || '') && surumKarsilastir(b.betik, yeni.betik) < 0).length
}

const kok = () => ((import.meta.env && import.meta.env.BASE_URL) || '/') + 'tahta-surum/'
// Tahtadaki uygulama güncel mi (v2.56)? surumler: listenin tamamı (en yeni başta). Kilitli tahtada kilit sürümü, kilitsizde betik sürümü bakılır;
// ikisi de listedeki paket numarasıyla yazılır. bekleyen: tahtanın alıp kilitlenince kuracağı sürüm. gonderildi: güncelleme gitti, sonuç gelmedi.
// Dönen: { tur: tamam | uyari | bekliyor, baslik, alt, kisa } ya da null (sürüm ya da liste bilinmiyor).
export function uygulamaDurumu(surumler, { kilit = null, betik = null, bekleyen = null, gonderildi = false }) {
  const yeni = surumler && surumler[0], var_ = kilit || betik
  if (!yeni || !SURUM.test(var_ || '')) return null
  const guncel = surumKarsilastir(var_, kilit ? yeni.surum : yeni.betik) >= 0, ad = kilit || (guncel && betik === yeni.betik ? yeni.surum : surumYazi(betik))
  if (guncel) return { tur: 'tamam', baslik: 'Uygulama güncel ✓', alt: 'Tahtadaki sürüm: ' + ad, kisa: 'güncel ✓' }
  if (bekleyen) return { tur: 'bekliyor', baslik: 'Güncelleme tahtada, kilitlenince kurulacak', alt: bekleyen + ' bekliyor · şu an ' + ad, kisa: 'kilitlenince güncellenecek' }
  if (gonderildi) return { tur: 'bekliyor', baslik: 'Güncelleme gönderildi, sonuç bekleniyor', alt: 'Şu an ' + ad, kisa: 'güncelleme bekliyor' }
  return { tur: 'uyari', baslik: 'Güncelleme var: ' + yeni.surum, alt: 'Tahtadaki sürüm: ' + ad, kisa: 'güncelleme var' }
}
export async function surumListesi(al = fetch) {
  try { const r = await al(kok() + 'liste.json', { cache: 'no-store' }); return r.ok ? surumListesiCoz(await r.json()) : [] } catch (e) { return [] }
}
// Paketi indirir, boyunu ve özetini listeyle karşılaştırır. Dönen: seçilmiş dosya gibi { name, size, arrayBuffer }.
export async function paketIndir(s, al = fetch) {
  const r = await al(kok() + paketAdi(s.surum), { cache: 'no-store' })
  if (!r.ok) throw new Error('paket indirilemedi (' + r.status + ')')
  const buf = await r.arrayBuffer()
  const ozet = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((x) => x.toString(16).padStart(2, '0')).join('')
  if (buf.byteLength !== s.boyut || ozet !== s.sha256) throw new Error('inen paket bozuk, yeniden deneyin')
  return { name: 'tahta-kilit-' + s.surum + '.tar.gz', size: buf.byteLength, arrayBuffer: async () => buf }
}
// Betikli tahtaya giden bekleyen pakette yeni betik var mı? is: betikIsDurumu
export const yeniBetikBekler = (is) => !!is && (is.tur === 'bekliyor' || is.tur === 'suruyor') && /betik v\d/.test(is.alt || '')
