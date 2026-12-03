// Panel imza anahtarının tarayıcıdaki kasası: PBKDF2 (SHA-256, 200000 tur) + AES-GCM.
// Anahtar yalnızca bu cihazda, parolayla şifreli durur; Firestore'a ya da ağa gitmez. Mehmet Karadeniz, 2026-2027
const TUR = 200000
const enc = new TextEncoder(), dec = new TextDecoder()
const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const subtle = () => globalThis.crypto.subtle

async function aesAnahtar(parola, tuz) {
  const temel = await subtle().importKey('raw', enc.encode(parola), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: TUR }, temel, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function kasaKilitle(gizliB64, parola) {
  const tuz = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const s = await subtle().encrypt({ name: 'AES-GCM', iv }, await aesAnahtar(parola, tuz), enc.encode(gizliB64))
  return JSON.stringify({ s: 1, tuz: b64(tuz), iv: b64(iv), veri: b64(new Uint8Array(s)) })
}

export async function kasaAc(json, parola) {
  const k = JSON.parse(json)
  let acik
  try { acik = await subtle().decrypt({ name: 'AES-GCM', iv: b64coz(k.iv) }, await aesAnahtar(parola, b64coz(k.tuz)), b64coz(k.veri)) }
  catch (e) { throw new Error('parola') }
  return dec.decode(acik)
}

export function gizliGecerli(s) {
  try { return typeof s === 'string' && b64coz(s.trim()).length === 64 } catch (e) { return false }
}
