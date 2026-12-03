// Öğretmen kodu hesabı — tahta-kilit/shared/ogretmen.js ile AYNI olmalı. Mehmet Karadeniz, 2026-2027
// Chrome 109 ve eski telefonlarda çalışır; internet gerektirmez (WebCrypto).
const TUZ = 'tahta-kilit-ogretmen-v1'
const TUR = 100000
const enc = new TextEncoder()

export function adresCoz(hash) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''))
  const t = q.get('t'), n = q.get('n')
  if (!t || !n || t.length > 80 || !/^[0-9a-f]{8,64}$/.test(n)) return null
  return { t, n }
}

export async function kodHesapla(pin, tahtaId, nonce) {
  const s = crypto.subtle
  const temel = await s.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits'])
  const anahtar = await s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(TUZ), iterations: TUR }, temel, 256)
  const k = await s.importKey('raw', anahtar, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const h = new DataView(await s.sign('HMAC', k, enc.encode(tahtaId + '|' + nonce)))
  return String(h.getUint32(0) % 1000000).padStart(6, '0')
}
