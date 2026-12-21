// Kilit-Pano: toplu güncellemenin bu tarayıcıda saklanması (IndexedDB). Mehmet Karadeniz, 2026-2027
// Panel yenilense ya da kapanıp açılsa da paket, imzalı manifesto ve hangi tahtanın bittiği kalır; kalan tahtalar
// panel yeniden açılınca sırayla alır. Paket yalnız bu cihazda durur (Firestore'a gitmez).
import { AZAMI_GUNCELLEME } from './toplu.js'
const DB = 'kilitpano', DEPO = 'toplu', ANAHTAR = 'is'
const ac = () => new Promise((coz, red) => {
  const r = indexedDB.open(DB, 1)
  r.onupgradeneeded = () => r.result.createObjectStore(DEPO)
  r.onsuccess = () => coz(r.result)
  r.onerror = () => red(r.error)
})
const islem = async (kip, f) => {
  const db = await ac()
  try {
    return await new Promise((coz, red) => {
      const t = db.transaction(DEPO, kip), q = f(t.objectStore(DEPO))
      t.oncomplete = () => coz(q && q.result); t.onerror = () => red(t.error); t.onabort = () => red(t.error)
    })
  } finally { db.close() }
}
// Kaydedilen: { surum, ids, sonuc, buf, manifesto, okul } (gönderilmekte olan tahta saklanmaz: yeniden denenir).
export const topluKaydet = (is) => islem('readwrite', (s) => (is ? s.put({ surum: is.surum, ids: is.ids, sonuc: is.sonuc, buf: is.buf, manifesto: is.manifesto, okul: is.okul }, ANAHTAR) : s.delete(ANAHTAR))).catch(() => {})
export const topluOku = () => islem('readonly', (s) => s.get(ANAHTAR)).then((x) => (x && x.buf && x.buf.byteLength <= AZAMI_GUNCELLEME && x.manifesto && Array.isArray(x.ids) ? { ...x, sonuc: x.sonuc || {}, gonderen: null } : null), () => null)

// Tahta ayarları yayılımı (v2.16) aynı depoda ayrı anahtarla durur. Gönderilmekte olan tahta saklanmaz (yeniden alır);
// tahtada çalışan iş saklanır, sonucu panel açılınca durumdan okunur.
const BETIK = 'betik'
export const yayilimKaydet = (is) => islem('readwrite', (s) => {
  if (!is) return s.delete(BETIK)
  const { gonderen, ...kalan } = is
  return s.put(kalan, BETIK)
}).catch(() => {})
export const yayilimOku = () => islem('readonly', (s) => s.get(BETIK)).then((x) => (x && x.tur && Array.isArray(x.ids) && x.deneme ? { ...x, sonuc: x.sonuc || {}, bekleyen: x.bekleyen || {}, gonderen: null } : null), () => null)
