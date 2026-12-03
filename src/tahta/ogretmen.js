// KAYNAK: tahta-kilit/shared/ogretmen.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Öğretmen açma yardımcıları (tasarım §7.9). Tarayıcıda (Chrome 109+) ve Node 20+'da çalışır.
// - Sertifika: panel imzalı { t:'ogretmen', okul, no, ad, imzaAcik } — süresiz, iptal listesiyle kalkar.
// - İnternetli açma: öğretmen telefonu sertifika + (tahtaId|nonce) imzası gönderir.
// - İnternetsiz açma: 'NN' + HMAC(türetilmiş anahtar, tahtaId|nonce) mod 10^6.
import { imzala, dogrula } from './imza.js'

const TUZ_SIFRE = 'tahta-kilit-yonetici-v1'
const TUR = 100000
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

export async function ogretmenKodu(turetilmis, no, tahtaId, nonce) {
  return String(no).padStart(2, '0') + (await kodHesapla(turetilmis, tahtaId, nonce))
}

export function kodCoz(kod) {
  if (typeof kod !== 'string' || !/^\d{8}$/.test(kod)) return null
  const no = Number(kod.slice(0, 2))
  return no >= 1 ? { no, kod6: kod.slice(2) } : null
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

// Öğretmen telefonunun internetli açma isteği.
export const acIstegiYap = (sertifika, tahtaId, nonce, imzaGizli) => ({ sertifika, istek: imzala({ t: 'ac-istegi', tahtaId, nonce }, imzaGizli) })

export function acIstegiDogrula(i, panelAcik, okul, tahtaId, nonce) {
  if (!i || typeof i !== 'object') return null
  const s = sertifikaDogrula(i.sertifika, panelAcik)
  if (!s || s.okul !== okul) return null
  const g = dogrula(i.istek, s.imzaAcik)
  if (!g || g.t !== 'ac-istegi' || g.tahtaId !== tahtaId || g.nonce !== nonce) return null
  return s
}

export async function sifreOzeti(sifre, tuzB64) {
  const temel = await subtle().importKey('raw', enc.encode(String(sifre)), 'PBKDF2', false, ['deriveBits'])
  const tuz = new Uint8Array([...enc.encode(TUZ_SIFRE), ...b64coz(tuzB64)])
  return b64(new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: TUR }, temel, 256)))
}

export const qrAdresi = (tahtaId, nonce, peerId, okul) =>
  'https://digitalpano-84947.web.app/ac#t=' + encodeURIComponent(tahtaId) + '&n=' + encodeURIComponent(nonce) +
  '&p=' + encodeURIComponent(peerId) + '&o=' + encodeURIComponent(okul)
