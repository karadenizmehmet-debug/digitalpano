// Tahta Kilit panel: öğretmen onayı ve tahta eşitleme mantığı (saf). Mehmet Karadeniz, 2026-2027
import nacl from 'tweetnacl'
import { sertifikaYap, turetilmisAnahtar, kutuyaKoy } from './ogretmen.js'
import { dersSaatiGecerli, tahtaAdiTemiz } from './protokol.js'
import { joinBell, parseBell } from '../lib/bell.js'

const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// Kasa içeriği: eski sürümde düz panel.gizli, yenisinde { gizli, ana: { okulId: anaAnahtarB64 } }
export function kasaCoz(metin) {
  const t = String(metin || '').trim()
  if (t.charAt(0) === '{') { const o = JSON.parse(t); return { gizli: o.gizli, ana: o.ana || {} } }
  return { gizli: t, ana: {} }
}

export function sonrakiNo(ayar, okul) {
  const n = ((ayar && ayar.sonNo && ayar.sonNo[okul]) || 0) + 1
  if (n > 99) throw new Error('Bu okulda 99 öğretmen numarası doldu')
  return n
}

// Onay: sertifika + türetilmiş anahtar, öğretmenin kutu anahtarına şifreli (Firestore'daki kopyayı başkası açamaz).
export async function onayPaketi({ basvuru, okul, no, gizli, ana }) {
  const sertifika = sertifikaYap({ okul, no, ad: basvuru.ad, imzaAcik: basvuru.imzaAcik }, gizli)
  const turetilmis = b64(await turetilmisAnahtar(b64coz(ana), okul, no))
  const gec = nacl.box.keyPair(), nonce = nacl.randomBytes(24)
  const icerik = new TextEncoder().encode(JSON.stringify({ no, sertifika, turetilmis }))
  const sifreli = nacl.box(icerik, nonce, b64coz(basvuru.kutuAcik), gec.secretKey)
  return { sertifika, paket: { sifreli: b64(sifreli), nonce: b64(nonce), gondericiAcik: b64(gec.publicKey) } }
}

// Tahta durumuna göre gönderilmesi gereken komutlar: [komut, veri].
// Gizliler (ana anahtar, şifre özeti) tahtanın root yardımcısının kutu anahtarına şifrelenir; tahtadaki uygulama
// (öğrencinin oturumu) içeriği göremez. Kutu anahtarı kurulum bilgisinden gelir (tahta listesinde), tahtanın
// kendi bildirdiğine güvenilmez. Kutu anahtarı yoksa gizliler gönderilmez.
export function esitlemeler(durum, { ana, yonetici, iptal, yetkili, sure, ekran, ders, duzenModu }, tahta) {
  const l = [], k = tahta && tahta.yardimciAcik
  if (k && ana && !durum.anaVar) l.push(['ana-anahtar', { kutu: kutuyaKoy({ anahtar: ana }, k) }])
  if (k && yonetici && (durum.yoneticiSurum || 0) < yonetici.surum) l.push(['yonetici-sifre', { surum: yonetici.surum, kutu: kutuyaKoy({ tuz: yonetici.tuz, ozet: yonetici.ozet }, k) }])
  if (iptal && (durum.iptalSurum || 0) < iptal.surum) {
    const v = { surum: iptal.surum, nolar: iptal.nolar }
    if (iptal.usbNolar) v.usbNolar = iptal.usbNolar
    if (iptal.usbSeriler && Object.keys(iptal.usbSeriler).length) v.usbSeriler = iptal.usbSeriler   // 1.0.19; eski tahta yok sayar
    l.push(['iptal-listesi', v])
  }
  // Yetkisi kaldırılan sınırlı panel kullanıcıları (v2.86): bildirmeyen eski tahta (1.0.75 öncesi) komutu tanımaz.
  if (yetkili && typeof durum.yetkiliSurum === 'number' && durum.yetkiliSurum < yetkili.surum) l.push(['yetkili-iptal', yetkili])
  // Ad panelden değişmişse tahta bağlanınca öğrenir. Adını bildirmeyen eski tahta (1.0.13 öncesi) komutu tanımaz.
  const ad = tahta && tahtaAdiTemiz(tahta.ad)
  if (ad && typeof durum.ad === 'string' && durum.ad !== ad) l.push(['ad-ayar', { ad }])
  if (ekran && (durum.ekranSurum || 0) < ekran.surum) l.push(['ekran-ayar', ekran])
  // Sürüm bildirmeyen eski tahta (1.0.18 öncesi) komutu tanımaz.
  if (ders && typeof durum.dersSurum === 'number' && durum.dersSurum < ders.surum) l.push(['ders-ayar', { surum: ders.surum, satirlar: ders.satirlar }])
  // Masaüstü düzeninin genel ayarı (v2.52): bildirmeyen eski tahtaya (1.0.60 öncesi) gönderilmez.
  const dm = durum.betik && durum.betik.duzenModu
  if (duzenModu && typeof dm === 'string' && dm !== duzenModu) l.push(['ayar-masaustu', { mod: duzenModu }])
  if (sure && (durum.sureSurum || 0) < sure.surum) l.push(['sure-ayar', { surum: sure.surum, varsayilan: sure.varsayilan, azami: sure.azami, ...(Number.isInteger(sure.kapanma) ? { kapanma: sure.kapanma } : {}) }])
  return l
}

// Okul ana anahtarının kısa izi: aynı okul için iki cihazda farklı anahtar oluşmasını önlemek için ayarlarda tutulur.
export async function anaParmak(anaB64) {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(anaB64)))
  return Array.from(h.subarray(0, 8), (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')
}

// Başka cihazdan alınan anahtar yedeğindeki okul ana anahtarlarını bu cihazın kasasına ekler (siler, değiştirmez).
// Yedek aynı panelin olmalı; okulun kayıtlı izi varsa yedekteki anahtar ona uymalı. Girdi değişmez.
export async function anaBirlestir(kasa, yedek, izler = {}) {
  if (!yedek || typeof yedek !== 'object' || typeof yedek.gizli !== 'string') return { hata: 'Bu dosya anahtar yedeği değil.' }
  if (yedek.gizli !== kasa.gizli) return { hata: 'Bu yedek bu panelin değil.' }
  const ana = { ...(kasa.ana || {}) }, eklenen = [], uyusmayan = []
  for (const [okul, a] of Object.entries(yedek.ana || {})) {
    if (ana[okul] || typeof a !== 'string') continue
    if (izler[okul] && izler[okul] !== (await anaParmak(a))) { uyusmayan.push(okul); continue }
    ana[okul] = a; eklenen.push(okul)
  }
  return { kasa: { ...kasa, ana }, eklenen, uyusmayan }
}

// Ed25519 gizli anahtarın (64 bayt) son 32 baytı açık anahtardır (tahtalara yazılan panel.acik).
export const acikAnahtar = (gizliB64) => b64(b64coz(gizliB64).subarray(32))

// Kilit ekranı (§7.12): ayar.ekran = { surum, varsayilan: 'pano'|'sade', ozel: { tahtaId: 'pano'|'sade' } }
export function ekranAyari(ayar, tahtaId, baslik) {
  const e = ayar && ayar.ekran
  if (!e || !e.surum) return null
  const mod = (e.ozel && e.ozel[tahtaId]) || e.varsayilan
  return { surum: e.surum, mod: mod === 'sade' ? 'sade' : 'pano', baslik: String(baslik || '').slice(0, 80) }
}

// Sade ekranın ders saatleri: ayar.ders = { okulId: { surum, satirlar } }. Panodaki zil sayacından yalnız "Gönder" deyince
// alınır; tahta bir kez alıp saklar. Girdi değişmez. Dönen: { ayar } ya da { hata }.
export function dersSaatiKoy(ayar, okul, panoAyari) {
  const zil = ((panoAyari && panoAyari.mods) || []).find((m) => m.type === 'bell')
  const satirlar = joinBell(parseBell(zil && zil.data && zil.data.rows))
  if (!satirlar) return { hata: 'Bu okulun panosunda ders saati yok. Önce Pano > Zil sayacı bölümüne girip yayınlayın.' }
  if (!dersSaatiGecerli(satirlar)) return { hata: 'Ders saatleri gönderilemiyor: en çok 30 satır olmalı, ders adları kısa olmalı.' }
  const eski = ((ayar && ayar.ders) || {})[okul]
  if (eski && eski.satirlar === satirlar) return { ayni: true, ayar }
  return { ayar: { ...ayar, ders: { ...((ayar && ayar.ders) || {}), [okul]: { surum: ((eski && eski.surum) || 0) + 1, satirlar } } } }
}
// Okulun tahtalarından kaçı son saatleri aldı, kaçı eski sürüm (önce güncellenmeli), kaçı bekliyor. surumler: bu oturumda bilinen
// dersSurum değerleri (null = bildirmiyor, undefined = henüz bağlanmadı).
export function dersIletim(ders, surumler) {
  const alan = surumler.filter((s) => typeof s === 'number' && s >= ders.surum).length, eski = surumler.filter((s) => s === null).length
  return { alan, eski, bekleyen: surumler.length - alan - eski }
}

// Kilit ekranı ayarı tahtaya ulaştı mı: 'tamam' | 'gidiyor' (tahta bağlı) | 'bekliyor' (tahta kapalı) | null (ayar yok).
export function ekranIletim(ayar, tahtaSurum, tahtaBagli) {
  const e = ayar && ayar.ekran
  if (!e || !e.surum) return null
  return (tahtaSurum || 0) >= e.surum ? 'tamam' : tahtaBagli ? 'gidiyor' : 'bekliyor'
}

// Tahta adlarını toplu değiştirir (her yıl sınıf adları). adlar: { tahtaId: yeniAd }. Kimlik, anahtar ve ayarlar aynı kalır.
// Aynı okulda iki tahta aynı adı alamaz; 6-A ↔ 7-A gibi yer değiştirmeler aynı kayıtta yapılabilir.
export function adlariDegistir(liste, adlar) {
  const degisen = []
  for (const id of Object.keys(adlar)) if (!tahtaAdiTemiz(adlar[id])) return { hata: 'Ad harf ya da rakam içermeli, en çok 40 karakter olmalı.' }
  const yeni = liste.map((t) => {
    const ad = Object.prototype.hasOwnProperty.call(adlar, t.id) ? tahtaAdiTemiz(adlar[t.id]) : t.ad
    if (ad === t.ad) return t
    degisen.push(t.id)
    return { ...t, ad }
  })
  const gorulen = new Set()
  for (const t of yeni) {
    const k = t.okul + '|' + String(t.ad).toLocaleLowerCase('tr')
    if (gorulen.has(k) && yeni.some((x) => degisen.indexOf(x.id) >= 0 && x.okul + '|' + String(x.ad).toLocaleLowerCase('tr') === k)) return { hata: t.ad + ' adı iki tahtada var. Her tahtanın adı farklı olmalı.' }
    gorulen.add(k)
  }
  return { liste: yeni, degisen }
}

// Tahta kurulumunun sonunda verdiği bilgi (QR ya da kurulum-bilgi-*.json): panel listesine girecek kayıt.
// Tahta başka okula kurulmuşsa eklenmez (sertifika ve öğretmen kodları okula bağlı).
const acikGecerli = (s) => { try { return b64coz(String(s)).length === 32 } catch (e) { return false } }
// Kurulum QR'ının kısa biçimi (tahta 1.0.8+): TK1.<okul>.<tahta>.<önek>.<tahta anahtarı>.<kutu anahtarı>.<ad>
function kisaKurulum(metin) {
  const p = metin.split('.')
  if (p.length !== 7 || p.some((x) => !x)) return {}
  let ad
  try { ad = decodeURIComponent(p[6]) } catch (e) { return {} }
  const tahtaId = p[1] + '-' + p[2]
  return { okul: p[1], tahtaId, peerId: p[3] + '-' + tahtaId, acikAnahtar: p[4], yardimciAcik: p[5], ad }
}
export const kurulumMetniMi = (m) => /^TK1\./.test(m) || String(m).indexOf('tahta-kurulum') >= 0
export function kurulumBilgisiCoz(metin, okul) {
  let k
  const m = String(metin).trim()
  try { k = /^TK1\./.test(m) ? kisaKurulum(m) : JSON.parse(m) } catch (e) { return { hata: 'Tahtanın kurulum sonunda verdiği metni yapıştırın ya da QR\'ı okutun.' } }
  if (!k || typeof k !== 'object' || !k.tahtaId || !k.peerId || !acikGecerli(k.acikAnahtar) || !acikGecerli(k.yardimciAcik)) return { hata: 'Eksik bilgi: tahtaId, peerId, acikAnahtar, yardimciAcik gerekli.' }
  if (k.okul && k.okul !== okul) return { hata: 'Bu tahta ' + k.okul + ' okuluna kurulmuş. Önce üstten o okulu seçin.' }
  return { tahta: { id: String(k.tahtaId), okul, ad: String(k.ad || k.tahtaId), peerId: String(k.peerId), acikAnahtar: k.acikAnahtar, yardimciAcik: k.yardimciAcik } }
}

// Tahta 1.0.25'ten sonra kurulumda ad sorulmaz; tahta panelden ad alana kadar bu adı bildirir.
export const YENI_TAHTA_ADI = 'Yeni tahta'

// Baştan kurulan tahta (Pardus yeniden kuruldu, disk değişti) yeni kimlik ve anahtarlarla gelir. Panel onu eski kaydın
// yerine koyar: ad, okul, sıra ve tahtaya özel ayarlar kalır; kimlik, bağlantı adı ve anahtarlar yenilenir.
// QR tahtanın önünde okutulduğu için iz karşılaştırması gerekmez.
export function yenidenKurulumTasi(liste, eskiId, yeni) {
  const eski = liste.find((t) => t.id === eskiId)
  if (!eski) return { hata: 'Bu tahta listede yok.' }
  if (!yeni || !yeni.id || !yeni.peerId) return { hata: 'Kurulum bilgisi eksik.' }
  if (yeni.okul && yeni.okul !== eski.okul) return { hata: 'Bu QR başka okula kurulmuş bir tahtaya ait.' }
  if (yeni.id !== eskiId && liste.some((t) => t.id === yeni.id)) return { hata: 'Bu QR listedeki başka bir tahtaya ait.' }
  const kayit = { ...eski, id: yeni.id, peerId: yeni.peerId, acikAnahtar: yeni.acikAnahtar, yardimciAcik: yeni.yardimciAcik }
  return { liste: liste.map((t) => (t.id === eskiId ? kayit : t)), kayit }
}

// Eski kimliğe bağlı ayarları yeni kimliğe taşır: tahtaya özel kilit ekranı ve USB belleklerin bağlandığı tahta.
// Değişiklik yoksa aynı nesneyi döner. Tahta bu ayarları bağlanınca eşitlemeyle alır (sürümü 0'dan başlar).
export function tahtaAyarTasi(ayar, eskiId, yeniId) {
  if (!ayar || eskiId === yeniId) return ayar
  let y = ayar
  for (const k of ['tahtaDuzenModlari', 'duzenSecimleri']) if (ayar[k] && ayar[k][eskiId] !== undefined) { const m = { ...ayar[k], [yeniId]: ayar[k][eskiId] }; delete m[eskiId]; y = { ...y, [k]: m } }
  const e = ayar.ekran
  if (e && e.ozel && Object.prototype.hasOwnProperty.call(e.ozel, eskiId)) {
    const ozel = { ...e.ozel, [yeniId]: e.ozel[eskiId] }
    delete ozel[eskiId]
    y = { ...y, ekran: { ...e, ozel } }
  }
  if (ayar.usbler && Object.values(ayar.usbler).some((u) => u && u.baglandi && u.baglandi.tahta === eskiId)) {
    const usbler = {}
    for (const [n, u] of Object.entries(ayar.usbler)) usbler[n] = u && u.baglandi && u.baglandi.tahta === eskiId ? { ...u, baglandi: { ...u.baglandi, tahta: yeniId } } : u
    y = { ...y, usbler }
  }
  return y
}
