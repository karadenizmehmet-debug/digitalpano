// KAYNAK: tahta-kilit/shared/dosya.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Dosya gönder / al (1.0.53): öğretmen telefonunun imzalı isteği, iki tarafın ayrı ayrı hesapladığı ortak anahtar,
// oda adı ve şifreli çerçeve. Tarayıcıda ve Node 20+'da çalışır. Anahtar ağdan hiç geçmez: telefon kendi türetilmiş
// gizlisinden, tahta root yardımcıdaki ana anahtardan aynı değeri bulur.
import { imzala, dogrula } from './imza.js'
import { sertifikaDogrula } from './ogretmen.js'
export { cerceveYap, cerceveCoz } from './cerceve.js'

const enc = new TextEncoder()
const subtle = () => globalThis.crypto.subtle
const onalti = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('')
const TEK = /^[0-9a-f]{32}$/
const AC = 'https://digitalpano-84947.web.app/ac'

async function hmac(anahtar, metin) {
  const k = await subtle().importKey('raw', anahtar, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await subtle().sign('HMAC', k, enc.encode(metin)))
}

export const tekUret = () => onalti(globalThis.crypto.getRandomValues(new Uint8Array(16)))

// nonce: telefonla açılışın nonce'u ya da tahtadaki Dosya QR'ının nonce'u. tek: her istekte yeni, tekrar oynatmayı önler.
export const dosyaIstegiYap = (sertifika, tahtaId, nonce, tek, imzaGizli) =>
  ({ sertifika, istek: imzala({ t: 'dosya-istegi', tahtaId, nonce, tek }, imzaGizli) })

export function dosyaIstegiDogrula(i, panelAcik, okul, tahtaId) {
  if (!i || typeof i !== 'object') return null
  const s = sertifikaDogrula(i.sertifika, panelAcik)
  if (!s || s.okul !== okul) return null
  const g = dogrula(i.istek, s.imzaAcik)
  if (!g || g.t !== 'dosya-istegi' || g.tahtaId !== tahtaId || typeof g.nonce !== 'string' || !g.nonce) return null
  if (typeof g.tek !== 'string' || !TEK.test(g.tek)) return null
  return { ...s, nonce: g.nonce, tek: g.tek }
}

export const odaAnahtari = (turetilmis, tahtaId, nonce, tek) => hmac(turetilmis, 'dosya|' + tahtaId + '|' + nonce + '|' + tek)
export const odaAdi = async (anahtar) => 'tkd-' + onalti((await hmac(anahtar, 'oda')).subarray(0, 16))

// Tahtadaki Dosya QR'ı: #f=<okul>.<tahta>.<önek>.<nonce>. Kısa biçime uymayan eski adlarda null.
const PARCA = /^[A-Za-z0-9_-]+$/
export function dosyaQrAdresi({ okul, tahtaId, peerId, nonce }) {
  const onek = peerId.endsWith('-' + tahtaId) ? peerId.slice(0, -tahtaId.length - 1) : ''
  const ad = tahtaId.startsWith(okul + '-') ? tahtaId.slice(okul.length + 1) : ''
  return [okul, ad, onek, nonce].every((x) => PARCA.test(x)) ? AC + '#f=' + [okul, ad, onek, nonce].join('.') : null
}
export function dosyaAdresCoz(hash) {
  const p = typeof hash === 'string' && hash.startsWith('#f=') ? hash.slice(3).split('.') : []
  if (p.length !== 4 || !p.every((x) => PARCA.test(x)) || !/^[0-9a-f]{16}$/.test(p[3])) return null
  const t = p[0] + '-' + p[1]
  return { o: p[0], t, p: p[2] + '-' + t, n: p[3] }
}
