// Yedek hat (Piping Server, varsayılan ppng.io) yardımcıları. Mehmet Karadeniz, 2026-2027
// Tahta kutusu: <kök>tahta-kilit/<peerId>; panel kutusu: <kök>tahta-kilit/panel-<16 hex>. Mesajlar { kimden, m }.
export const ROLE_KOK = 'https://ppng.io/'
export const ROLE_ONEK = 'tahta-kilit/'

export function yeniKutu() {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(8))
  return 'panel-' + Array.from(b, (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')
}
export const zarfYap = (kimden, m) => JSON.stringify({ kimden, m })
export function zarfCoz(metin) {
  try { const z = JSON.parse(metin); return z && typeof z.kimden === 'string' && 'm' in z ? { kimden: z.kimden, m: z.m } : null } catch (e) { return null }
}
