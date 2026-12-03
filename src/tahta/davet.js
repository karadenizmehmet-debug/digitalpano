// Tahta Kilit: öğretmen davet bağlantısı (tasarım §7.12). Mehmet Karadeniz, 2026-2027
// Panel öğretmen adına imza anahtarı üretir, sertifikayı ve türetilmiş anahtarı hazırlar; paket 128 bitlik
// davet koduyla şifrelenip Firestore'a konur. Kod yalnız bağlantıda (adresin # kısmında) durur, sunucuya gitmez.
// Belge kimliği koddan türetilir: kodu bilmeyen belgeyi bulamaz, bulsa da açamaz. Telefon okuyunca siler.
import nacl from 'tweetnacl'
import { sertifikaYap, turetilmisAnahtar } from './ogretmen.js'

const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const b64url = (u) => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const metin = (s) => new TextEncoder().encode(s)
const ozet = async (s) => new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', metin(s)))
const hex = (u) => Array.from(u, (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')

export const DAVET_ADRESI = 'https://digitalpano-84947.web.app/ac#d='
export const davetKimligi = async (kod) => hex(await ozet('davet|' + kod)).slice(0, 40)
const davetAnahtari = (kod) => ozet('davet-anahtar|' + kod)

export function davetKoduCoz(hash) {
  const m = /^#?d=([A-Za-z0-9_-]{22})$/.exec(String(hash || ''))
  return m ? m[1] : null
}

// ana: okulun ana anahtarı (base64). Dönen kayit basvurular'a, belge davetler/{id}'ye yazılır.
export async function davetOlustur({ ad, okul, no, gizli, ana }) {
  const kod = b64url(nacl.randomBytes(16)), id = await davetKimligi(kod)
  const imza = nacl.sign.keyPair(), imzaAcik = b64(imza.publicKey)
  const ic = {
    ad, okul, no,
    imzaGizli: b64(imza.secretKey),
    sertifika: sertifikaYap({ okul, no, ad, imzaAcik }, gizli),
    turetilmis: b64(await turetilmisAnahtar(b64coz(ana), okul, no)),
  }
  const nonce = nacl.randomBytes(24)
  const sifreli = nacl.secretbox(metin(JSON.stringify(ic)), nonce, await davetAnahtari(kod))
  const zaman = Date.now()
  return {
    kod, id, adres: DAVET_ADRESI + kod,
    belge: { sifreli: b64(sifreli), nonce: b64(nonce), zaman },
    kayit: { ad, okul, no, imzaAcik, durum: 'onayli', davet: true, davetId: id, zaman, karar: zaman },
  }
}

// Telefon: belge + kod → { ad, okul, no, imzaGizli, sertifika, turetilmis } ya da null
export async function davetAc(belge, kod) {
  try {
    const acik = nacl.secretbox.open(b64coz(belge.sifreli), b64coz(belge.nonce), await davetAnahtari(kod))
    return acik ? JSON.parse(new TextDecoder().decode(acik)) : null
  } catch (e) { return null }
}
