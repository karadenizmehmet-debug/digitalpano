// KAYNAK: tahta-kilit/shared/protokol.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Tahta ↔ panel mesajları. Her mesaj { govde, imza } zarfıdır.
import { imzala, dogrula } from './imza.js'

export const KOMUTLAR = ['kilitle', 'ac', 'ekran-kapat', 'ekran-ac', 'yeniden-baslat', 'kapat', 'mesaj', 'guncelle-basla', 'guncelle', 'durum', 'ana-anahtar', 'yonetici-sifre', 'iptal-listesi', 'yetkili-iptal', 'kayitlar', 'usb-bilgi', 'usb-tanit', 'sure-ayar', 'ekran-ayar', 'sunucu-ayar', 'ad-ayar', 'ders-ayar', 'ayar-uygula', 'ayar-yer-imleri', 'ayar-durum', 'ayar-sifirla', 'ayar-guncelle', 'ayar-sistem-guncelle', 'ayar-masaustu', 'uyandir', 'kilit-kaldir', 'dosya-ac', 'saglik', 'sogutma', 'uzak-ac']

// Tahtanın görünen adı (sınıf adı her yıl değişebilir). Kimliği (tahtaId) kurulumdaki addan türer ve hiç değişmez.
export function tahtaAdiTemiz(ad) {
  const s = typeof ad === 'string' ? ad.replace(/\s+/g, ' ').trim() : ''
  return s.length <= 40 && /[\p{L}\p{N}]/u.test(s) && !/\p{C}/u.test(s) ? s : null
}

// Sade ekranın ders saatleri: panodaki zil sayacının satırları ("08:30-09:10 1. Ders"). Boş metin saatleri kaldırır.
export const dersSaatiGecerli = (s) => typeof s === 'string' && s.length <= 2000 && s.split('\n').length <= 30 && !/[^\P{C}\n]/u.test(s)

// Tahta Ayar betiği (1.0.24). Panel yalnız bu adımları seçebilir; serbest komut yoktur.
export const BETIK_ADIMLARI = ['chrome', 'firefox', 'varsayilan', 'klasor', 'temizlik', 'saat']
export const AZAMI_YER_IMI = 30

// Yer imi listesi: [{ ad, url }]. Betikteki denetimin aynısı (yalnız https, alan adında nokta, ayıraç ve tırnak yok).
// Geçersizse null, geçerliyse temiz kopya.
export function yerImleriTemiz(l) {
  if (!Array.isArray(l) || l.length > AZAMI_YER_IMI) return null
  const temiz = []
  for (const x of l) {
    if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).some((k) => k !== 'ad' && k !== 'url')) return null
    const ad = typeof x.ad === 'string' ? x.ad.trim() : '', url = typeof x.url === 'string' ? x.url.trim() : ''
    if (!ad || ad.length > 60 || /[\p{C}|]/u.test(ad)) return null
    if (!url || url.length > 500 || /[\s|'"<>\\`]/.test(url)) return null
    let u
    try { u = new URL(url) } catch { return null }
    if (u.protocol !== 'https:' || !u.hostname.includes('.')) return null
    temiz.push({ ad, url })
  }
  return temiz
}

// Uzaktan başlatma (1.0.46): tek tahtanın MAC adresi (küçük harf; çoklu yayın ve boş adres değil) ve 'uyandir' hedefleri.
export const AZAMI_UYANDIR = 40
export const macGecerli = (m) => typeof m === 'string' && /^[0-9a-f][02468ace](:[0-9a-f]{2}){5}$/.test(m) && m !== '00:00:00:00:00:00'
export const uyandirGecerli = (l) => Array.isArray(l) && l.length >= 1 && l.length <= AZAMI_UYANDIR && l.every(macGecerli)

const nesne = (x) => !!x && typeof x === 'object' && !Array.isArray(x)

// Masaüstü düzeni (1.0.56): bir tahtadan alınıp ötekilere giden simge adları ve yerleri. Betikteki denetimin aynısı: yalnız
// kısayollar ve bilinen klasörler, dosya içeriği yok. Geçersizse null, geçerliyse temiz kopya.
// Seçmeli geri alma (1.0.64): ayar-sifirla { tur: 'secili', adimlar } — betik 2.20.0+ ister.
export const SIFIR_ADIMLARI = ['chrome', 'firefox', 'varsayilan', 'duzen'], SIFIR_BETIK = '2.20.0'
export const DUZEN_BETIK = '2.13.0'
// Genel ayar (1.0.60): kilitli = açılışta döner, sürüklenemez; sabit = sürüklenir, açılışta döner; pasif = dokunulmaz.
export const DUZEN_MODLARI = ['kilitli', 'sabit', 'pasif']
export const AZAMI_SIMGE = 80
const SABIT_SIMGE = ['home', 'trash', 'computer', 'network'], DUZEN_KLASOR = ['Öğretmen Dosyaları', 'Gelen']
const yerMi = (y) => typeof y === 'string' && /^\d{1,5},\d{1,5}$/.test(y)
export function duzenTemiz(d) {
  if (!nesne(d) || d.v !== 1 || !Array.isArray(d.simgeler) || !d.simgeler.length || d.simgeler.length > AZAMI_SIMGE || !nesne(d.sabit) || !nesne(d.gorunur)) return null
  if (d.ekran !== null && !(typeof d.ekran === 'string' && /^\d{3,5}x\d{3,5}$/.test(d.ekran))) return null
  const simgeler = []
  for (const x of d.simgeler) {
    if (!nesne(x) || typeof x.ad !== 'string' || x.ad.length > 120 || /[\p{C}/\\]/u.test(x.ad) || x.ad.startsWith('.') || !yerMi(x.yer)) return null
    if (!x.ad.endsWith('.desktop') && !DUZEN_KLASOR.includes(x.ad)) return null
    simgeler.push({ ad: x.ad, yer: x.yer })
  }
  const sabit = {}, gorunur = {}
  for (const k of Object.keys(d.sabit)) { if (!SABIT_SIMGE.includes(k) || !yerMi(d.sabit[k])) return null; sabit[k] = d.sabit[k] }
  for (const k of Object.keys(d.gorunur)) { if (!SABIT_SIMGE.includes(k) || typeof d.gorunur[k] !== 'boolean') return null; gorunur[k] = d.gorunur[k] }
  return { v: 1, ekran: d.ekran, simgeler, sabit, gorunur }
}

// panelNonce: panelin 'baglan' ile gönderdiği rastgele değer; eski merhabanın tekrar oynatılmasını önler.
export const merhabaYap = ({ tahta, surum, meydanOkuma, panelNonce = null }, tahtaGizli) =>
  imzala({ t: 'merhaba', tahta, surum, meydanOkuma, panelNonce }, tahtaGizli)

export const komutYap = ({ komut, hedef, meydanOkuma, sira, veri = {} }, panelGizli) =>
  imzala({ t: 'komut', komut, hedef, meydanOkuma, sira, veri }, panelGizli)

// iptalSurum / yoneticiSurum / anaVar / sureSurum / ekranSurum: panel bunlara bakıp eksik ayarları tahtaya eşitler.
// saglik (Faz 3b): { etap, kisayol, onarim, yardimciKaynak, yansit (1.0.59) } — ETAP güncellemesi sonrası sorunlar panelde görünsün.
// ad: tahtada kayıtlı görünen ad; paneldekinden farklıysa panel 'ad-ayar' gönderir (eski tahta göndermez → null).
// dersSurum: tahtadaki ders saatlerinin sürümü; bildirmeyen eski tahtaya (1.0.18 öncesi) 'ders-ayar' gönderilmez.
// usb (1.0.19): son açan bellekler [{ no, seri, dosya, gizli, sektor, zaman }] — panel seriyi ve kopyaları gösterir,
// PC'de tanıtılanı seriye bağlar. Bildirmeyen eski tahtada null.
// kalan: açık kalma süresinden kalan saniye (süresizse null); acan: { yol, kim } (kilitliyse null).
// betik (1.0.24): Tahta Ayar betiği { surum, yol, son: { islem, sonuc, zaman }, bekleyen: [islem] }. Betik kurulu
// değilse surum null; bildirmeyen eski tahtada betik null.
// ag (1.0.46): uzaktan başlatma için { mac, ip: '10.0.0.5/24' | null, wol: 'acik' | 'destek-yok' | 'hata' | null }. Eski tahtada null.
// bosMb (1.0.53): kullanıcı dosyalarının diskinde boş yer (MB); bildirmeyen eski tahtada null.
// yetkiliSurum (1.0.75): iptal edilen sınırlı panel kullanıcıları listesinin sürümü; bildirmeyen eski tahtada null (yetkili komutunu da tanımaz).
// bekleyenSurum (1.0.51): tahta açıkken alınıp hazırlanmış, kilitlenince geçilecek sürüm. Yoksa ve eski tahtada null.
export const durumYap = ({ tahta, surum, kilitli, ekran, calismaSuresi, meydanOkuma = null, iptalSurum = 0, yoneticiSurum = 0, anaVar = false, sureSurum = 0, kalan = null, acan = null, ekranSurum = 0, saglik = null, sunucuSurum = 0, ad = null, dersSurum = null, usb = null, betik = null, ag = null, bekleyenSurum = null, bosMb = null, yetkiliSurum = null }, tahtaGizli) =>
  imzala({ t: 'durum', tahta, surum, kilitli, ekran, calismaSuresi, meydanOkuma, iptalSurum, yoneticiSurum, anaVar, sureSurum, kalan, acan, ekranSurum, saglik, sunucuSurum, ad, dersSurum, usb, betik, ag, bekleyenSurum, bosMb, yetkiliSurum }, tahtaGizli)

// Komut yanıtı ve parça onayı da tahta imzalıdır; panel oturumun meydan okumasına ve sıraya bağlar.
export const yanitYap = ({ meydanOkuma, sira, ok, veri = null }, tahtaGizli) =>
  imzala({ t: 'yanit', meydanOkuma, sira, ok: !!ok, veri }, tahtaGizli)
export const parcaTamamYap = ({ meydanOkuma, no, ok }, tahtaGizli) =>
  imzala({ t: 'parca-tamam', meydanOkuma, no, ok: !!ok }, tahtaGizli)
export function yanitCoz(zarf, tahtaAcik, meydanOkuma, sira) {
  const g = dogrula(zarf, tahtaAcik)
  return g && g.t === 'yanit' && g.meydanOkuma === meydanOkuma && g.sira === sira ? g : null
}

export function komutCoz(zarf, panelAcik) {
  const g = dogrula(zarf, panelAcik)
  if (!g || g.t !== 'komut') return null
  if (typeof g.komut !== 'string' || KOMUTLAR.indexOf(g.komut) < 0) return null
  if (typeof g.hedef !== 'string' || typeof g.meydanOkuma !== 'string') return null
  if (!Number.isInteger(g.sira) || g.sira < 1) return null
  if (!nesne(g.veri)) return null
  return g
}

// Tahtanın imzaladığı mesaj türleri. Üretimde imza root yardımcıda atılır (tahta.key oturum kullanıcısına kapalı).
export const TAHTA_MESAJ = { merhaba: merhabaYap, durum: durumYap, yanit: yanitYap, 'parca-tamam': parcaTamamYap }
export const yerelImzalayici = (tahtaGizli) => async (tur, govde) => TAHTA_MESAJ[tur](govde, tahtaGizli)
