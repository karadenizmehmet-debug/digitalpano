// Güncelleme paketi seçimi (v2.32): yayındaki sürümler listelenir, istenirse dosyadan da seçilir. Mehmet Karadeniz, 2026-2027
import { paketIndir, sadeYazi } from '../../tahta/surumler.js'
import { useRef, useState } from 'react'
import { useDiyalog } from './ortak.jsx'

// kurulu: tahtadaki sürüm (biliniyorsa); listede işaretlenir, en yeniyse pencere bunu baştan söyler (v2.79).
// ac(metin, f, kurulu): f'e dosya gibi bir nesne ({ name, size, arrayBuffer }) verilir. Liste boşsa doğrudan dosya penceresi açılır.
export function useSurumSec({ surumler, say, accept = '.gz' }) {
  const dlg = useDiyalog(), girdi = useRef(null), sonra = useRef(null), [iniyor, setIniyor] = useState(false)
  const dosyadan = (f) => { sonra.current = f; girdi.current.value = ''; girdi.current.click() }
  const ac = async (metin, f, kurulu) => {
    if (!surumler.length) return dosyadan(f)
    const r = await dlg.sec({ baslik: kurulu && kurulu === surumler[0].surum ? 'Zaten en yeni sürümde ✓' : 'Hangi sürüm gönderilsin?', metin: kurulu && kurulu === surumler[0].surum ? 'Tahtada ' + kurulu + ' kurulu, göndermeniz gerekmez. ' + metin : metin, tamam: 'Devam', deger: surumler[0].surum,
      secenekler: surumler.map((s, i) => ({ deger: s.surum, ad: s.surum + (i ? '' : ' · en yeni') + (s.surum === kurulu ? ' · tahtada kurulu' : ''), alt: [s.tarih, sadeYazi(s.not.replace(/^Betik \d[\d.]*: /, ''))].filter(Boolean).join(' · ') }))
        .concat({ deger: 'dosya', ad: 'Dosyadan seç…', alt: 'Bu cihazdaki tahta-kilit-X.Y.Z.tar.gz' }) })
    if (r === null) return
    if (r === 'dosya') return dosyadan(f)
    let paket
    setIniyor(true)
    try { paket = await paketIndir(surumler.find((s) => s.surum === r)) } catch (e) { return say(r + ' alınamadı: ' + e.message) } finally { setIniyor(false) }
    return f(paket)
  }
  const el = <input ref={girdi} type="file" accept={accept} hidden onChange={(e) => { if (e.target.files[0] && sonra.current) sonra.current(e.target.files[0]) }} />
  return { ac, el, iniyor }
}
