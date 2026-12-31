// Kilit-Pano panel yardımcıları (arayüzsüz). Mehmet Karadeniz, 2026-2027
// Kumanda PeerJS / yedek hat üzerinden gider; Firestore'da yalnızca tahta listesi, ayarlar ve öğretmen başvuruları durur.
import { tahtaAyarIslem } from '../../lib/firebase.js'

export const KASA = 'tk-anahtar'
// "Beni hatırla": kasa parolası bu cihazın tarayıcısında saklanır, panel anahtarı her girişte kendiliğinden açılır.
// Cihazı ele geçiren tahtalara komut gönderebilir; yalnız kişisel cihazda işaretlenmeli. "Panel anahtarını kilitle" unutturur.
export const HATIRLA = 'tk-hatirla'
export const hatirlaOku = () => { try { return localStorage.getItem(HATIRLA) || '' } catch (e) { return '' } }
export const hatirlaYaz = (p) => { try { if (p) localStorage.setItem(HATIRLA, p); else localStorage.removeItem(HATIRLA) } catch (e) {} }
export const kasaOku = () => { try { return localStorage.getItem(KASA) } catch (e) { return null } }
export const indir = (ad, metin) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([metin], { type: 'application/json' })); a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
export const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
export const rastgele = (n) => crypto.getRandomValues(new Uint8Array(n))
export const YOL = { dosya: 'Dosya hattı', 'qr-internet': 'QR (internet)', 'qr-kod': 'QR kodu', yonetici: 'Yönetici şifresi', 'uzak-ekran': 'Uzaktan yardım', 'uzak-arka': 'Arkada bağlanma', usb: 'USB', 'usb-red': 'USB (açılmadı)', panel: 'Panel' }

// USB bellek kayıtları (ayarlar.usbler): belge numarası panelde verilir, jetona imzalanır; tahtalara yalnız iptaller gider.
export async function usbKaydiAc({ ad, okul, seri, yol }) {
  let no = 0
  await tahtaAyarIslem((a) => {
    no = (a.sonUsbNo || 0) + 1
    return { ...a, sonUsbNo: no, usbler: { ...(a.usbler || {}), [no]: { ad, okul, seri, yol, zaman: Date.now(), iptal: false } } }
  })
  return no
}
export const usbKaydiSil = (no) => tahtaAyarIslem((a) => { const u = { ...(a.usbler || {}) }; delete u[no]; return { ...a, usbler: u } })

// Belleğin sahibi ve hangi okulların tahtalarını açacağı (eskiden prompt + confirm idi; sonuç biçimi aynı).
export async function usbSor(dlg, schools, okul) {
  const okulAdi = (schools.find((s) => s.id === okul) || { ad: okul }).ad
  const r = await dlg.form({
    baslik: 'USB belleği tanıt',
    tamam: 'Tanıt',
    alanlar: [
      { ad: 'ad', tur: 'metin', etiket: 'Bellek kimin?', deger: '', max: 60, zorunlu: true, ipucu: 'Ör. Ayşe Yılmaz' },
      { ad: 'kapsam', tur: 'radyo', etiket: 'Hangi tahtaları açsın?', deger: 'okul', secenekler: [
        { deger: 'okul', ad: 'Yalnız ' + okulAdi },
        { deger: 'hepsi', ad: 'Bütün okullardaki tahtalar' },
      ] },
    ],
  })
  if (!r) return null
  const ad = String(r.ad || '').trim().slice(0, 60)
  if (!ad) return null
  return { ad, okul: r.kapsam === 'hepsi' ? '*' : okul }
}
// Panelde son seçilen okul (v2.44): Pano ve Kilit-Pano ortak kullanır, bu cihazda kalır.
const SON_OKUL = 'dpano-panel-okul'
export const sonOkulOku = () => { try { return localStorage.getItem(SON_OKUL) || '' } catch (e) { return '' } }
// Süren kilit kurulumları (v2.59): { kilit kimliği: { bas, bitti } }, sayfa yenilenince kaybolmasın
const KURULUM = 'dpano-panel-kurulum'
export const kurulumOku = () => { try { return JSON.parse(localStorage.getItem(KURULUM)) || {} } catch (e) { return {} } }
export const kurulumYaz = (k) => { try { localStorage.setItem(KURULUM, JSON.stringify(k)) } catch (e) {} }
export const sonOkulYaz = (o) => { try { localStorage.setItem(SON_OKUL, o) } catch (e) {} }
