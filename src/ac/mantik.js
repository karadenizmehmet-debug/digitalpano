// Öğretmen sayfası (/ac) saf mantığı. Mehmet Karadeniz, 2026-2027
// Chrome 109'da çalışır. Firestore'a SDK olmadan REST ile yazılır (sayfa küçük kalsın).
import nacl from 'tweetnacl'

export const PROJE = 'digitalpano-84947'
export const API_ANAHTARI = 'AIzaSyB9mFJzlFR-Bm87jn9WbzHlVu-_kzdN1c4'
export const BELGE_KOK = 'https://firestore.googleapis.com/v1/projects/' + PROJE + '/databases/(default)/documents/'

const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const GUVENLI = /^[A-Za-z0-9_-]{1,80}$/

// Kısa QR (tahta 1.0.8+): #q=<okul>.<tahta>.<önek>.<nonce>.<dk>. Eski tahtalar ve kısa kod uzun biçimi kullanır:
// QR: #t=<tahtaId>&n=<nonce>&p=<peerId>&o=<okul>[&d=<varsayılan dk>]
export const VARSAYILAN_DK = 40
export function adresCoz(hash) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''))
  let t = q.get('t'), n = q.get('n'), p = q.get('p'), o = q.get('o'), d = Number(q.get('d'))
  if (q.get('q')) {
    const k = q.get('q').split('.')
    if (k.length !== 5 || k.some((x) => !x)) return null
    o = k[0]; t = k[0] + '-' + k[1]; p = k[2] + '-' + t; n = k[3]; d = Number(k[4])
  }
  if (!t || !n || !p || !o || !GUVENLI.test(t) || !GUVENLI.test(p) || !GUVENLI.test(o) || !/^[0-9a-f]{8,64}$/.test(n)) return null
  return { t, n, p, o, d: Number.isInteger(d) && d >= 5 && d <= 480 ? d : VARSAYILAN_DK }
}

// Telefonda açılış süresi seçimi (tahta kendi en uzun süresine ayrıca çeker).
export const sureAdim = (dk, yon) => Math.min(240, Math.max(5, dk + (yon > 0 ? 5 : -5)))
export function sureYazi(sn) {
  if (sn === null || sn === undefined) return 'süresiz'
  const s = Math.max(0, sn), sa = Math.floor(s / 3600), dk = Math.floor((s % 3600) / 60), ik = String(s % 60).padStart(2, '0')
  return sa ? sa + ':' + String(dk).padStart(2, '0') + ':' + ik : dk + ':' + ik
}

// Bu telefonun açtığı, hâlâ açık tahtalar (localStorage): { t, n, p, o, ad, sinif, sira, bitis }. sinif = tahtanın
// bildirdiği ad (eski tahta bildirmezse kimlikten çıkarılır). bitis ms, null = süresiz.
// sira tahtaya giden işlem sayacıdır; tahta küçüğünü reddettiği için sayfa kapansa da saklanır.
export function acikCoz(metin, simdi) {
  let l
  try { l = JSON.parse(metin) } catch (e) { return [] }
  if (!Array.isArray(l)) return []
  return l.filter((x) => x && [x.t, x.n, x.p, x.o].every((s) => typeof s === 'string' && GUVENLI.test(s)) && Number.isInteger(x.sira) && x.sira >= 0 &&
    (x.bitis === null || (typeof x.bitis === 'number' && x.bitis > simdi)))
}
// Tahta kimliği '<okul>-<ad>' biçimindedir: 'pano-6-a' → '6-A'
export const tahtaAdi = (t, o) => (t.indexOf(o + '-') === 0 ? t.slice(o.length + 1) : t).toLocaleUpperCase('tr')

// Okul kimliğinden okunur etiket (internetsizken okul adı bilinmez): 'pano' ana okul, 'pano-x-y' → 'X Y'
export const okulEtiketi = (o) => (o === 'pano' ? 'Ana okul' : o.replace(/^pano-/, '').split('-').filter(Boolean).map((x) => x[0].toLocaleUpperCase('tr') + x.slice(1)).join(' '))

// Düz nesne ↔ Firestore REST alanları (yalnızca kullandığımız türler)
export function firestoreAlanlari(o) {
  const f = {}
  Object.keys(o).forEach((k) => {
    const v = o[k]
    f[k] = typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'string' ? { stringValue: v } : { mapValue: { fields: firestoreAlanlari(v) } }
  })
  return f
}
function deger(v) {
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('booleanValue' in v) return v.booleanValue
  if ('mapValue' in v) return firestoreOku(v.mapValue)
  return null
}
export function firestoreOku(belge) {
  const o = {}, f = (belge && belge.fields) || {}
  Object.keys(f).forEach((k) => { o[k] = deger(f[k]) })
  return o
}

// Onay paketi: panel nacl.box ile öğretmenin kutu anahtarına şifreler. Açılamazsa null.
export function paketAc(paket, kutuGizliB64) {
  try {
    const acik = nacl.box.open(b64coz(paket.sifreli), b64coz(paket.nonce), b64coz(paket.gondericiAcik), b64coz(kutuGizliB64))
    return acik ? JSON.parse(new TextDecoder().decode(acik)) : null
  } catch (e) { return null }
}

export function kimlikUret() {
  const i = nacl.sign.keyPair(), k = nacl.box.keyPair()
  return { imza: { acik: b64(i.publicKey), gizli: b64(i.secretKey) }, kutu: { acik: b64(k.publicKey), gizli: b64(k.secretKey) }, okullar: {} }
}

export function rastgeleKimlik(n) {
  return Array.from(nacl.randomBytes(n), (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')
}

// Yayındaki öğretmen sayfasının derlenmiş betiği: açık sayfanınkinden farklıysa yeni sürüm yayınlanmıştır.
export function betikAdresi(html) {
  const m = /<script[^>]*\ssrc="([^"]*\/assets\/ac-[^"]+\.js)"/.exec(String(html || ''))
  return m ? m[1] : null
}

// v2.8: telefon ortamı. iPhone'da ana ekrandan açılan uygulamanın verisi Safari'den ayrıdır; davet orada açılırsa
// kayıt uygulamaya geçmez. Uygulama içi tarayıcılarda (Instagram, Facebook…) kayıt o uygulamada kalır.
// 'ios-uygulama' | 'ios-tarayici' | 'gomulu' | 'android' | 'diger'
// v2.10: iPad Safari kendini Mac olarak tanıtır (Macintosh); dokunmatik nokta sayısı > 1 ise iPad sayılır.
export function ortamTuru(ua, ayri, dokunma = 0) {
  ua = String(ua || '')
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|musical_ly|TikTok|GSA\//.test(ua)) return 'gomulu'
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && dokunma > 1)
  if (ios) return ayri ? 'ios-uygulama' : 'ios-tarayici'
  if (/Android/.test(ua)) return 'android'
  return 'diger'
}
// v2.10: davet kodu adresin sorgusundan (?d=KOD). iPhone/iPad ana ekran simgesi bu adresle açılır.
export function davetSorguCoz(arama) {
  const d = new URLSearchParams(String(arama || '').replace(/^\?/, '')).get('d')
  return d && /^[A-Za-z0-9_-]{22}$/.test(d) ? d : null
}
// Yapıştırılan davet: tam bağlantı (…/ac#d=KOD), "#d=KOD" ya da yalnız 22 karakterlik kod.
export function davetMetniCoz(metin) {
  const s = String(metin || '').trim()
  const m = /(?:#d=|^)([A-Za-z0-9_-]{22})\s*$/.exec(s)
  return m ? m[1] : null
}

// Öğretmen kodu okunurken ikişer ayrılır: 12 34 56
export const kodAyir = (k) => String(k).replace(/(..)(?=.)/g, '$1 ')

// Yarım kalan gönderimler (localStorage): { t, id, ad, zaman }. Tahta yarımı 1 gün saklar, liste de öyle.
export function yarimCoz(metin, simdi) {
  let l
  try { l = JSON.parse(metin) } catch (e) { return [] }
  return Array.isArray(l) ? l.filter((x) => x && [x.t, x.id, x.ad].every((s) => typeof s === 'string' && s) && x.zaman > simdi - 24 * 3600 * 1000) : []
}

export function boyutYazi(b) {
  const v = (x, n) => x.toFixed(n).replace('.', ',')
  return b < 1024 ? b + ' B' : b < 1048576 ? v(b / 1024, 0) + ' KB' : b < 1073741824 ? v(b / 1048576, 1) + ' MB' : v(b / 1073741824, 2) + ' GB'
}
const DOSYA_HATA = { 'yer-yok': 'Tahtada yer yok', buyuk: 'Dosya çok büyük (tahtaya en çok 2 GB)', yavas: 'Yavaş bağlantıda en çok 100 MB gider', okunamadi: 'Dosya okunamadı, yeniden seçin', klasor: 'Tahtadaki Gelen klasörü açılamadı', bozuk: 'Aktarım bozuldu, yeniden gönderin' }
export const dosyaHata = (kod) => DOSYA_HATA[kod] || 'Gönderilemedi, yeniden deneyin'
