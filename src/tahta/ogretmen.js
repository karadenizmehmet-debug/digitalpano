// KAYNAK: tahta-kilit/shared/ogretmen.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Öğretmen açma yardımcıları (tasarım §7.9). Tarayıcıda (Chrome 109+) ve Node 20+'da çalışır.
// - Sertifika: panel imzalı { t:'ogretmen', okul, no, ad, imzaAcik } — süresiz, iptal listesiyle kalkar.
// - İnternetli açma: öğretmen telefonu sertifika + (tahtaId|nonce) imzası gönderir.
// - İnternetsiz açma: 'NN' + HMAC(türetilmiş anahtar, tahtaId|nonce) son 4 hanesi.
import nacl from 'tweetnacl'
import { imzala, dogrula } from './imza.js'

const TUZ_SIFRE = 'tahta-kilit-yonetici-v1'
const TUR = 100000
const TUR_SIFRE = 600000
const enc = new TextEncoder()
const subtle = () => globalThis.crypto.subtle
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))

async function hmac(anahtar, metin) {
  const k = await subtle().importKey('raw', anahtar, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await subtle().sign('HMAC', k, enc.encode(metin)))
}

export async function kodHesapla(anahtar, tahtaId, nonce) {
  const h = new DataView((await hmac(anahtar, tahtaId + '|' + nonce)).buffer)
  return String(h.getUint32(0) % 1000000).padStart(6, '0')
}

export const turetilmisAnahtar = (ana, okul, no) => hmac(ana, 'ogretmen|' + okul + '|' + no)

// Kod 1.0.53'ten beri 6 hane: NN + 4 (hane = 4). Eski telefon sayfası NN + 6 yazar; tahta ikisini de kabul eder.
export async function ogretmenKodu(turetilmis, no, tahtaId, nonce, hane = 4) {
  return String(no).padStart(2, '0') + (await kodHesapla(turetilmis, tahtaId, nonce)).slice(-hane)
}

// Kamera da internet de yokken (1.0.38): telefon QR'daki nonce'u bilmez, yalnız ekrandaki 6 haneli kısa kodu bilir.
// Kod nonce yerine kısa koda ve okula bağlanır; kısa kod nonce'tan türediği için o da tek kullanımlıktır.
export const kisaOgretmenKodu = (turetilmis, no, okul, kisa, hane = 4) => ogretmenKodu(turetilmis, no, 'kisa:' + okul, kisa, hane)

export function kodCoz(kod) {
  if (typeof kod !== 'string' || !/^(\d{6}|\d{8})$/.test(kod)) return null
  const no = Number(kod.slice(0, 2))
  return no >= 1 ? { no, hane: kod.length - 2 } : null
}

const acikGecerli = (s) => { try { return typeof s === 'string' && b64coz(s).length === 32 } catch (e) { return false } }

export const sertifikaYap = ({ okul, no, ad, imzaAcik }, panelGizli) => imzala({ t: 'ogretmen', okul, no, ad, imzaAcik }, panelGizli)

export function sertifikaDogrula(zarf, panelAcik) {
  const g = dogrula(zarf, panelAcik)
  if (!g || g.t !== 'ogretmen' || typeof g.okul !== 'string' || !g.okul) return null
  if (!Number.isInteger(g.no) || g.no < 1 || g.no > 99) return null
  if (typeof g.ad !== 'string' || !g.ad || g.ad.length > 80 || !acikGecerli(g.imzaAcik)) return null
  return g
}

// Öğretmen telefonunun internetli açma isteği. dk: telefonda seçilen açık kalma süresi (eski telefonlarda yok).
export const acIstegiYap = (sertifika, tahtaId, nonce, imzaGizli, dk) =>
  ({ sertifika, istek: imzala(Number.isInteger(dk) ? { t: 'ac-istegi', tahtaId, nonce, dk } : { t: 'ac-istegi', tahtaId, nonce }, imzaGizli) })

export function acIstegiDogrula(i, panelAcik, okul, tahtaId, nonce) {
  if (!i || typeof i !== 'object') return null
  const s = sertifikaDogrula(i.sertifika, panelAcik)
  if (!s || s.okul !== okul) return null
  const g = dogrula(i.istek, s.imzaAcik)
  if (!g || g.t !== 'ac-istegi' || g.tahtaId !== tahtaId || g.nonce !== nonce) return null
  return { ...s, dk: Number.isInteger(g.dk) ? g.dk : null }
}

// Açıldıktan sonra öğretmen telefonundan işlem: kilitle, uzat (dk), durum. Tahtaya ve açılışın nonce'una bağlıdır;
// sira her istekte artar, tahta eskisini (tekrar oynatmayı) reddeder.
const ISLEMLER = ['kilitle', 'uzat', 'durum']
export const islemIstegiYap = (sertifika, tahtaId, nonce, { islem, sira, dk }, imzaGizli) =>
  ({ sertifika, istek: imzala({ t: 'ogretmen-islem', tahtaId, nonce, islem, sira, ...(Number.isInteger(dk) ? { dk } : {}) }, imzaGizli) })

export function islemIstegiDogrula(i, panelAcik, okul, tahtaId) {
  if (!i || typeof i !== 'object') return null
  const s = sertifikaDogrula(i.sertifika, panelAcik)
  if (!s || s.okul !== okul) return null
  const g = dogrula(i.istek, s.imzaAcik)
  if (!g || g.t !== 'ogretmen-islem' || g.tahtaId !== tahtaId || typeof g.nonce !== 'string' || !g.nonce) return null
  if (!ISLEMLER.includes(g.islem) || !Number.isInteger(g.sira) || g.sira < 1) return null
  return { ...s, nonce: g.nonce, islem: g.islem, sira: g.sira, dk: Number.isInteger(g.dk) ? g.dk : null }
}

export async function sifreOzeti(sifre, tuzB64) {
  const temel = await subtle().importKey('raw', enc.encode(String(sifre)), 'PBKDF2', false, ['deriveBits'])
  const tuz = new Uint8Array([...enc.encode(TUZ_SIFRE), ...b64coz(tuzB64)])
  return b64(new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: TUR_SIFRE }, temel, 256)))
}

// QR ne kadar az karakter taşırsa kareleri o kadar iri olur, telefon o kadar uzaktan okur. tahtaId = okul-ad ve
// peerId = önek-tahtaId olduğu için kısa biçim yeter: #q=<okul>.<ad>.<önek>.<nonce>.<dk>. Uymayan adlar uzun biçimde.
export function qrAdresi(tahtaId, nonce, peerId, okul, dk) {
  const onek = peerId.endsWith('-' + tahtaId) ? peerId.slice(0, -tahtaId.length - 1) : ''
  const ad = tahtaId.startsWith(okul + '-') ? tahtaId.slice(okul.length + 1) : ''
  if (Number.isInteger(dk) && [okul, ad, onek, nonce].every((x) => /^[A-Za-z0-9_-]+$/.test(x))) return 'https://digitalpano-84947.web.app/ac#q=' + [okul, ad, onek, nonce, dk].join('.')
  return qrUzunAdres(tahtaId, nonce, peerId, okul, dk)
}
const qrUzunAdres = (tahtaId, nonce, peerId, okul, dk) =>
  'https://digitalpano-84947.web.app/ac#t=' + encodeURIComponent(tahtaId) + '&n=' + encodeURIComponent(nonce) +
  '&p=' + encodeURIComponent(peerId) + '&o=' + encodeURIComponent(okul) + (Number.isInteger(dk) ? '&d=' + dk : '')

// Kısa tahta kodu (6 hane): kamerası QR okumayan telefon için QR'ın yerine geçer. QR'daki nonce'tan türer,
// nonce değişince değişir. Telefon bu kodla yedek hatta 'kisa-<kod>' kutusuna yazar, tahta QR bilgisini döner.
export async function kisaKod(nonce) {
  const h = new Uint8Array(await subtle().digest('SHA-256', enc.encode('kisa|' + nonce)))
  const sayi = h[0] * 16777216 + h[1] * 65536 + h[2] * 256 + h[3]
  return String(sayi % 1000000).padStart(6, '0')
}

// Başvuru parmak izi: öğretmenin telefonunda ve panelde aynı görünür; Mehmet yüz yüze karşılaştırıp onaylar.
export async function parmakIzi(imzaAcik) {
  const h = new Uint8Array(await subtle().digest('SHA-256', enc.encode(String(imzaAcik))))
  const hex = Array.from(h.subarray(0, 4), (x) => (x < 16 ? '0' : '') + x.toString(16)).join('').toUpperCase()
  return hex.slice(0, 4) + '-' + hex.slice(4, 8)
}

// Gizli ayarlar (ana anahtar, yönetici şifre özeti) tahtaya yardımcının kutu anahtarına şifreli gider;
// arada duran uygulama (oturum kullanıcısı) içeriği göremez.
export function kutuyaKoy(nesne, aliciAcikB64) {
  const gec = nacl.box.keyPair(), nonce = nacl.randomBytes(24)
  const sifreli = nacl.box(enc.encode(JSON.stringify(nesne)), nonce, b64coz(aliciAcikB64), gec.secretKey)
  return { sifreli: b64(sifreli), nonce: b64(nonce), gondericiAcik: b64(gec.publicKey) }
}
export function kutudanAl(kutu, aliciGizliB64) {
  try {
    const a = nacl.box.open(b64coz(kutu.sifreli), b64coz(kutu.nonce), b64coz(kutu.gondericiAcik), b64coz(aliciGizliB64))
    return a ? JSON.parse(new TextDecoder().decode(a)) : null
  } catch (e) { return null }
}
