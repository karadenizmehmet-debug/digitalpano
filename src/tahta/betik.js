// Tahta Ayar betiği (ayrı depo) için panel yardımcıları, v2.15. Mehmet Karadeniz, 2026-2027
// Saf mantık: paket imzası, sürüm, durum yazıları. Komutlar tahta-kilit 1.0.24 ve sonrasında vardır.
import { imzala } from './imza.js'
import { surumKarsilastir } from './toplu.js'
import { BETIK_ADIMLARI, DUZEN_BETIK, DUZEN_MODLARI, duzenTemiz } from './protokol.js'

export const BETIK_KILIT_SURUM = '1.0.24'
export const AZAMI_BETIK = 2 * 1024 * 1024
export const betikDestekli = (kilitSurum) => typeof kilitSurum === 'string' && /^\d+\.\d+\.\d+$/.test(kilitSurum) && surumKarsilastir(kilitSurum, BETIK_KILIT_SURUM) >= 0
// Pardus/ETAP sistem güncellemesi (v2.18): kilit 1.0.29 ve betik 2.4.0 ister.
export const SISTEM_KILIT_SURUM = '1.0.29'
export const SISTEM_BETIK_SURUM = '2.4.0'
const surumMu = (s) => typeof s === 'string' && /^\d+\.\d+\.\d+$/.test(s)
// Sistem güncellemesi bu tahtada yapılabilir mi? null: evet; değilse nedeni.
export function sistemEngel(kilitSurum, betikSurum) {
  if (!surumMu(kilitSurum) || surumKarsilastir(kilitSurum, SISTEM_KILIT_SURUM) < 0) return 'Kilit v' + SISTEM_KILIT_SURUM + ' ya da sonrası gerekir.'
  if (!surumMu(betikSurum)) return 'Tahtada Tahta Ayar betiği yok. Önce Bilgi ve bakım > Betik sürümü gönder (v' + SISTEM_BETIK_SURUM + '+).'
  if (surumKarsilastir(betikSurum, SISTEM_BETIK_SURUM) < 0) return 'Betik v' + SISTEM_BETIK_SURUM + ' ya da sonrası gerekir (tahtada v' + betikSurum + '). Önce Bilgi ve bakım > Betik sürümü gönder.'
  return null
}

// Masaüstü düzeni (v2.48): kilit 1.0.56 ve betik 2.13.0 ister. Almak için yalnız betik yeter.
export const DUZEN_KILIT_SURUM = '1.0.56'
export const duzenBetikDestekli = (betikSurum) => surumMu(betikSurum) && surumKarsilastir(betikSurum, DUZEN_BETIK) >= 0
export function duzenEngel(kilitSurum, betikSurum) {
  if (!surumMu(kilitSurum) || surumKarsilastir(kilitSurum, DUZEN_KILIT_SURUM) < 0) return 'Kilit v' + DUZEN_KILIT_SURUM + ' ya da sonrası gerekir. Önce güncelleme gönderin.'
  if (!duzenBetikDestekli(betikSurum)) return 'Betik v' + DUZEN_BETIK + ' ya da sonrası gerekir. Önce güncelleme gönderin.'
  return null
}
// Paneldeki kayıt { duzen, tahta: ad, zaman }: okulunki ayar.masaustuDuzenleri[okul] (v2.52), yoksa ortak ayar.masaustuDuzeni.
export function kayitliDuzen(ayar, okul) {
  const o = ayar && ayar.masaustuDuzenleri && ayar.masaustuDuzenleri[okul], k = o && duzenTemiz(o.duzen) ? o : ayar && ayar.masaustuDuzeni, duzen = k && duzenTemiz(k.duzen)
  return duzen ? { duzen, tahta: String(k.tahta || '').slice(0, 60), zaman: Number.isFinite(k.zaman) ? k.zaman : null } : null
}
// Yeni eklenen ya da yeniden kurulan kilitli tahta (v2.49): ayar.duzenBekler[kimlik] işaretlenir, tahta uygun sürümle bağlanınca
// panel düzeni bir kez gönderir ve işareti kaldırır.
// Okulun ayarı (v2.52): ayar.duzenModlari[okul] kilitli (varsayılan) | sabit | pasif. Pasifken hiçbir tahtaya düzen gitmez, tahtalar da geri yüklemez. Kayıt silinmez.
export const DUZEN_MOD_AD = { kilitli: 'Kilitli', sabit: 'Taşınabilir', pasif: 'Pasif' }
export const duzenModuOku = (ayar, okul) => { const m = ayar && ayar.duzenModlari && ayar.duzenModlari[okul]; return DUZEN_MODLARI.includes(m) ? m : 'kilitli' }
export const duzenAktifMi = (ayar, okul) => duzenModuOku(ayar, okul) !== 'pasif'
export const gonderilirDuzen = (ayar, okul) => (duzenAktifMi(ayar, okul) ? kayitliDuzen(ayar, okul) : null)
export const duzenBekletici = (a, id) => ({ ...a, duzenBekler: { ...(a.duzenBekler || {}), [id]: true } })
export const duzenBekletme = (a, id) => { const y = { ...(a.duzenBekler || {}) }; delete y[id]; return { ...a, duzenBekler: y } }
export function gidecekDuzen(a, id, okul, durum) {
  const k = a && a.duzenBekler && a.duzenBekler[id] === true ? gonderilirDuzen(a, okul) : null
  return k && !duzenEngel(durum.surum, durum.betik && durum.betik.surum) ? k.duzen : null
}
// Alınan düzen okulun olur. Ortak kayıt (kendi düzeni olmayan okullar için) yoksa ya da bu okuldan gelmişse o da yenilenir.
export function duzenKaydet(a, okul, kayit) {
  const s = a.masaustuDuzeni, ortak = !s || !duzenTemiz(s.duzen) || s.okul === okul || (!s.okul && s.tahta === kayit.tahta)
  return { ...a, masaustuDuzenleri: { ...(a.masaustuDuzenleri || {}), [okul]: kayit }, ...(ortak ? { masaustuDuzeni: { ...kayit, okul } } : {}) }
}
export const simgeSayisi = (d) => d.simgeler.length + Object.keys(d.sabit).length
export const duzenYazi = (k) => (k ? k.tahta + ' tahtasından, ' + simgeSayisi(k.duzen) + ' simge' : 'Henüz düzen alınmadı')

export const ADIM_AD = { chrome: 'Chrome ayarları', firefox: 'Firefox ayarları', varsayilan: 'Varsayılan tarayıcı', klasor: 'Masaüstü klasörleri', temizlik: 'Temizlik', saat: 'Saat eşitleme' }
// Geri alınabilen ayarlar (v2.56). Klasör, temizlik ve saat geri alınmaz: klasörde öğretmen dosyaları vardır, ötekiler kalıcı ayar bırakmaz.
export const SIFIR_AD = { chrome: 'Chrome', firefox: 'Firefox', varsayilan: 'Varsayılan tarayıcı', duzen: 'Masaüstü düzeni' }
export const SIFIR_SECENEK = [['chrome', 'Reklam engelleyici, ana sayfa, eklenen yer imleri'], ['firefox', 'Reklam engelleyici, ana sayfa, eklenen yer imleri'], ['varsayilan', 'Önceki varsayılana döner'], ['duzen', 'Simge kilidi kalkar, simgeler yerinde kalır']].map(([deger, alt]) => ({ deger, ad: SIFIR_AD[deger], alt }))
export const SIFIR_KILIT = '1.0.64'
export const ADIMLAR = BETIK_ADIMLARI.map((a) => [a, ADIM_AD[a] || a])
export const ISLEM_AD = { masaustu: 'Masaüstü düzeni', 'sistem-guncelle': 'Sistem güncellemesi', uygula: 'Ayarları uygula', 'yer-imleri': 'Yer imleri', 'sifirla-betik': 'Betik sıfırlama', 'sifirla-fabrika': 'Fabrika ayarları', 'sifirla-secili': 'Seçilenleri geri alma', guncelle: 'Betik güncelleme', esitle: 'Mod eşitleme', durum: 'Durum' }
export const SONUC_AD = { tamam: 'tamam', uyari: 'uyarıyla bitti', hata: 'hata', calisiyor: 'çalışıyor' }
export const YOL_AD = { usb: 'USB', panel: 'Panel' }
export const MOD_AD = { yonetilen: 'Yönetilen (kilit kurulu)', 'tek-basina': 'Tek başına' }

// Tahtanın 'ok:false' yanıtındaki hata kodları.
export const HATA_AD = {
  gecersiz: 'İstek geçersiz.',
  'betik-yok': 'Bu tahtada Tahta Ayar betiği kurulu değil. Önce Bilgi ve bakım > Betik sürümü gönder.',
  'betik-eski': 'Tahtadaki betik eski: sistem güncellemesi v2.4.0, masaüstü düzeni v2.13.0 ister. Önce güncelleme gönderin.',
  onay: 'Tahta adı tutmadı.',
  mesgul: 'Tahta başka bir ayar işi yapıyor, biraz sonra deneyin.',
  imza: 'İmza tutmadı.',
  surum: 'Sürüm geçersiz.',
  manifesto: 'Paket bilgisi bozuk.',
  dosya: 'Dosya tahtaya ulaşmadı.',
  boyut: 'Dosya boyutu tutmadı.',
  sha256: 'Dosya bozuk geldi (özet tutmadı).',
  icerik: 'Bu dosya Tahta Ayar betiği değil.',
  saglik: 'Betik tahtada sağlık denetimini geçemedi, kurulmadı.',
  durum: 'Yeni betik tahtada çalışmadı, eskisine dönüldü.'
}
export const hataYazi = (veri) => (veri && HATA_AD[veri.hata]) || 'olmadı'

// Dosyanın Tahta Ayar betiği olduğunu ve sürümünü okur (tahta da aynı denetimi yapar).
export function betikSurumOku(metin) {
  if (typeof metin !== 'string' || !metin.startsWith('#!/bin/bash\n')) return null
  const m = /^SURUM="(\d+\.\d+\.\d+)"$/m.exec(metin.slice(0, 1024))
  return m ? m[1] : null
}

// İmzalı paket bilgisi: tahta 'betik-paket' türünü ve sha256'yı denetler.
export async function betikManifestoYap(veri, surum, gizli) {
  if (!/^\d+\.\d+\.\d+$/.test(surum)) throw new Error('Sürüm X.Y.Z olmalı')
  const u = veri instanceof Uint8Array ? veri : new Uint8Array(veri)
  if (!u.length || u.length > AZAMI_BETIK) throw new Error('Betik boyutu 1 bayt ile 2 MB arasında olmalı')
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', u))
  const sha256 = Array.from(h, (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')
  return imzala({ t: 'betik-paket', surum, sha256, boyut: u.length }, gizli)
}

// Kuyruğa alınan işin yazısı.
export const kuyrukYazi = (kilitli) => kilitli ? 'Tahta kilitli, hemen uygulanıyor.' : 'Kuyruğa alındı. Tahta kilitlenince uygulanır.'

// İmzalı durumdaki kısa betik özeti: { surum, yol, son: { islem, sonuc, zaman }, bekleyen: [islem] } ya da null.
export function betikOzet(b, kilitSurum) {
  if (!betikDestekli(kilitSurum)) return { tur: 'eski', yazi: 'Kilit v' + BETIK_KILIT_SURUM + ' ya da sonrası gerekir' }
  if (!b || !b.surum) return { tur: 'yok', yazi: 'Betik kurulu değil' }
  const p = ['v' + b.surum]
  if (b.yol) p.push(YOL_AD[b.yol] || b.yol)
  if (b.son && b.son.islem) p.push((ISLEM_AD[b.son.islem] || b.son.islem) + ': ' + (SONUC_AD[b.son.sonuc] || b.son.sonuc) + (b.son.islem === 'sistem-guncelle' && Number.isInteger(b.son.paket) ? ' (' + b.son.paket + ' paket)' : ''))
  if (b.son && b.son.yenidenBaslat) p.push('yeniden başlatma bekliyor (kilitlenince)')
  if (Array.isArray(b.bekleyen) && b.bekleyen.length) p.push(b.bekleyen.length + ' iş bekliyor')
  const tur = b.son && b.son.sonuc === 'hata' ? 'hata' : b.son && b.son.sonuc === 'uyari' ? 'uyari' : 'tamam'
  return { tur, yazi: p.join(' · ') }
}

// Kilitli tahtada gönderilen işin durumu (v2.54): tahtanın düzenli durum bildiriminden. betikIsDurumu ile aynı biçim.
export function kilitIsDurumu(b, kilitli) {
  if (!b) return null
  const s = b.son, ad = s && (ISLEM_AD[s.islem] || s.islem), sira = (Array.isArray(b.bekleyen) ? b.bekleyen : []).map((x) => ISLEM_AD[x] || x).join(', '), y = Number.isInteger(b.yuzde) ? b.yuzde : null
  if (s && s.sonuc === 'calisiyor') return { tur: 'suruyor', baslik: ad + ' uygulanıyor' + (y !== null ? ' · %' + y : ''), alt: sira ? 'Sırada: ' + sira : '', yuzde: y }
  if (sira) return { tur: 'bekliyor', baslik: kilitli ? 'Sırada, birazdan başlar' : 'Bekliyor, tahta kilitlenince uygulanır', alt: sira, yuzde: null }
  if (!s || !s.islem) return null
  return { tur: s.sonuc, baslik: ad + (s.sonuc === 'hata' ? ': tamamlanamadı' : s.sonuc === 'uyari' ? ': bitti, uyarı var' : ': bitti ✓'), alt: s.yenidenBaslat ? 'Tahta yeniden başlatma bekliyor' : '', yuzde: null, zaman: zamanCoz(s.zaman) }
}

// Hazır yer imleri (v2.53): betiğin ilk kurulum listesiyle aynı (tahta-kurulum.sh YER_IMLERI). Okul kendi listesini kaydedene dek görünür.
export const HAZIR_IMLER = [{ ad: 'EBA', url: 'https://www.eba.gov.tr' }, { ad: 'YouTube', url: 'https://www.youtube.com' }, { ad: 'MEBİ', url: 'https://mebi.eba.gov.tr' }]
export const okulImleri = (ayar, okul) => { const l = ayar && ayar.yerImleri && ayar.yerImleri[okul]; return Array.isArray(l) ? l : HAZIR_IMLER }
// Paneldeki yer imi satırları → tahtaya gidecek liste (boş satırlar atlanır). Denetimi yerImleriTemiz yapar.
export const yerImiSatirlari = (l) => (Array.isArray(l) ? l : []).map((x) => ({ ad: String((x && x.ad) || '').trim(), url: String((x && x.url) || '').trim() })).filter((x) => x.ad || x.url)

// Betiğin zamanı "2026-12-11T09:38:42+0000" biçiminde gelir; kilidinki ISO. İkisi de Date'e çevrilir.
export function zamanCoz(z) {
  if (typeof z !== 'string' || !z) return null
  const t = Date.parse(z.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'))
  return Number.isFinite(t) ? t : null
}
