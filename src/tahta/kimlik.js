// KAYNAK: tahta-kilit/shared/kimlik.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Tahta kimliği yenileme. Tahta baştan kurulunca (ETAP yeniden kuruldu, disk değişti) anahtarı ve bağlantı adı
// değişir, panel eski kayıtla ulaşamaz. Panel o zaman tahtanın adından bilinen 'kimlik-<tahtaId>' kutusuna panel
// anahtarıyla imzalı istek yazar; tahta kendi anahtarıyla imzalı kartını döner. Kart kendi kendini kanıtlar ama
// tahtanın gerçekten o tahta olduğunu kanıtlamaz: Mehmet paneldeki izi kilit ekranındaki izle karşılaştırıp onaylar.
import { imzala, dogrula } from './imza.js'

const KUTU = /^panel-[0-9a-f]{16}$/
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const acikGecerli = (s) => { try { return typeof s === 'string' && b64coz(s).length === 32 } catch (e) { return false } }
const metin = (s, azami) => typeof s === 'string' && s.length > 0 && s.length <= azami

export const kimlikKutusu = (tahtaId) => 'kimlik-' + tahtaId

export const kimlikIsteYap = ({ tahtaId, kutu }, panelGizli) => imzala({ t: 'kimlik-iste', tahtaId, kutu }, panelGizli)
export function kimlikIsteDogrula(zarf, panelAcik, tahtaId) {
  const g = dogrula(zarf, panelAcik)
  return g && g.t === 'kimlik-iste' && g.tahtaId === tahtaId && KUTU.test(g.kutu) ? g : null
}

// Ed25519 gizli anahtarın son 32 baytı açık anahtardır.
export const acikAnahtarAl = (gizliB64) => btoa(String.fromCharCode.apply(null, Array.from(b64coz(gizliB64).subarray(32))))

export const kimlikKartiYap = ({ tahtaId, okul, ad, peerId, yardimciAcik, kutu }, tahtaGizli) =>
  imzala({ t: 'kimlik', tahtaId, okul, ad, peerId, acikAnahtar: acikAnahtarAl(tahtaGizli), yardimciAcik, kutu }, tahtaGizli)
export function kimlikKartiDogrula(zarf, { tahtaId, kutu }) {
  const a = zarf && zarf.govde && zarf.govde.acikAnahtar
  if (!acikGecerli(a)) return null
  const g = dogrula(zarf, a)
  if (!g || g.t !== 'kimlik' || g.tahtaId !== tahtaId || g.kutu !== kutu || !acikGecerli(g.yardimciAcik)) return null
  return metin(g.okul, 80) && metin(g.ad, 80) && metin(g.peerId, 120) ? g : null
}

// Göz ile karşılaştırılan iz (kilit ekranında ve panelde): 48 bit.
export async function kimlikIzi(acikAnahtar) {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode('kimlik|' + acikAnahtar)))
  const x = Array.from(h.subarray(0, 6), (b) => (b < 16 ? '0' : '') + b.toString(16)).join('').toUpperCase()
  return x.slice(0, 4) + '-' + x.slice(4, 8) + '-' + x.slice(8)
}
