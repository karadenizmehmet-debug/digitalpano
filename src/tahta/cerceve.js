// KAYNAK: tahta-kilit/shared/cerceve.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Şifreli çerçeve (dosya aktarımı, 1.0.53). Bağımlılığı yok: tahtadaki dosya penceresi doğrudan yükler.
const enc = new TextEncoder(), dec = new TextDecoder()
const subtle = () => globalThis.crypto.subtle

// Çerçeve: 12 bayt IV + AES-256-GCM(4 bayt başlık boyu + JSON başlık + v ikili yükü). ek: yön ve oturum bilgisi;
// başka yönün ya da eski oturumun çerçevesi açılmaz.
const anahtarlar = new WeakMap()
function hazir(anahtar) {
  if (!anahtarlar.has(anahtar)) anahtarlar.set(anahtar, subtle().importKey('raw', anahtar, 'AES-GCM', false, ['encrypt', 'decrypt']))
  return anahtarlar.get(anahtar)
}
export async function cerceveYap(nesne, anahtar, ek) {
  const { v, ...bas } = nesne
  const b = enc.encode(JSON.stringify(v ? { ...bas, v: 1 } : bas)), yuk = v || new Uint8Array(0)
  const ic = new Uint8Array(4 + b.length + yuk.length)
  new DataView(ic.buffer).setUint32(0, b.length); ic.set(b, 4); ic.set(yuk, 4 + b.length)
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const s = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(ek) }, await hazir(anahtar), ic))
  const c = new Uint8Array(12 + s.length); c.set(iv); c.set(s, 12); return c
}
export async function cerceveCoz(bayt, anahtar, ek) {
  const u = bayt instanceof Uint8Array ? bayt : new Uint8Array(bayt)
  if (u.length < 32) throw new Error('kısa çerçeve')
  const ic = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: enc.encode(ek) }, await hazir(anahtar), u.subarray(12)))
  const n = new DataView(ic.buffer).getUint32(0)
  const { v, ...o } = JSON.parse(dec.decode(ic.subarray(4, 4 + n)))
  if (v) o.v = ic.subarray(4 + n)
  return o
}
