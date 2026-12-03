// KAYNAK: tahta-kilit/shared/ogretmen.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Öğretmen QR kodu. Tarayıcıda (Chrome 109+) ve Node 20+'da WebCrypto ile çalışır.
const TUZ = 'tahta-kilit-ogretmen-v1'
const TUR = 100000
const enc = new TextEncoder()
const subtle = () => globalThis.crypto.subtle

export async function pinAnahtari(pin) {
  const temel = await subtle().importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits'])
  const bit = await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(TUZ), iterations: TUR }, temel, 256)
  return new Uint8Array(bit)
}

export async function kodHesapla(anahtar, tahtaId, nonce) {
  const k = await subtle().importKey('raw', anahtar, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const h = new DataView(await subtle().sign('HMAC', k, enc.encode(tahtaId + '|' + nonce)))
  return String(h.getUint32(0) % 1000000).padStart(6, '0')
}

export const qrAdresi = (tahtaId, nonce) =>
  'https://digitalpano-84947.web.app/ac#t=' + encodeURIComponent(tahtaId) + '&n=' + encodeURIComponent(nonce)
