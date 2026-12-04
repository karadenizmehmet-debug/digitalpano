// Kilit-Pano ortak arayüz parçaları: diyalog (prompt/confirm yerine), bildirim, süreli Aç düğmesi, durum yardımcıları.
// Mehmet Karadeniz, 2026-2027
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Ikon } from '../Ikon.jsx'

export const SURELER = [[40, '40 dk'], [60, '1 saat'], [120, '2 saat'], [0, 'Süresiz']]
export const VARSAYILAN_SURE = 40
export const acmaVerisi = (dk) => (dk ? { sureDk: dk } : {})
export const sureAdi = (dk) => (SURELER.find((s) => s[0] === dk) || [0, dk + ' dk'])[1]
export const tarih = (t) => new Date(t).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })

// Son durumdan bu yana geçen süre düşülür (durum 15–30 sn'de bir gelir).
export const kalanSn = (d) => (d.kalan === null || d.kalan === undefined ? null : Math.max(0, d.kalan - Math.floor((Date.now() - (d.alindi || Date.now())) / 1000)))
export const bagli = (d) => d.durum === 'bağlı'
export const onceYazi = (t) => {
  const dk = Math.floor((Date.now() - t) / 60000)
  return dk < 1 ? 'az önce' : dk < 60 ? dk + ' dk önce' : Math.floor(dk / 60) + ' sa önce'
}

// Tahtanın tek bakışta durumu: tur = acik | kilitli | bekliyor | baglaniyor | yok
export function durumBilgi(d) {
  if (!bagli(d)) {
    if (/bağlanıyor/.test(d.durum || '')) return { tur: 'baglaniyor', ad: 'Bağlanıyor' }
    if (d.durum === 'imza tutmuyor!') return { tur: 'yok', ad: 'İmza tutmuyor' }
    return { tur: 'yok', ad: 'Ulaşılamıyor' }
  }
  if (d.kilitli === false) return { tur: 'acik', ad: 'Açık' }
  if (d.kilitli === true) return { tur: 'kilitli', ad: 'Kilitli' }
  return { tur: 'bekliyor', ad: 'Bağlandı' }
}

// ---- Diyalog: tek pencere, Promise ile cevap döner ----
const DiyalogBag = createContext(null)
export const useDiyalog = () => useContext(DiyalogBag)

export function DiyalogSaglayici({ children }) {
  const [d, setD] = useState(null)
  const ac = useCallback((o) => new Promise((coz) => setD({ ...o, alanlar: o.alanlar || [], coz })), [])
  const api = useMemo(() => ({
    form: ac,
    onay: (o) => ac({ ...o, alanlar: [] }).then((r) => !!r),
    sor: (o) => ac({ ...o, alanlar: [{ ad: 'd', tur: o.coksatir ? 'cok' : 'metin', etiket: o.etiket, deger: o.deger || '', max: o.max, zorunlu: true, ipucu: o.ipucu }] }).then((r) => (r ? r.d : null)),
    sec: (o) => ac({ ...o, alanlar: [{ ad: 'd', tur: 'radyo', etiket: o.etiket, secenekler: o.secenekler, deger: o.deger !== undefined ? o.deger : o.secenekler[0].deger }] }).then((r) => (r ? r.d : null)),
  }), [ac])
  const bitir = (r) => { const c = d.coz; setD(null); c(r) }
  return <DiyalogBag.Provider value={api}>{children}{d && <Diyalog d={d} bitir={bitir} />}</DiyalogBag.Provider>
}

const ODAKLANIR = 'button:not([disabled]),input:not([disabled]),textarea,select,[tabindex="0"]'
function Diyalog({ d, bitir }) {
  const [v, setV] = useState(() => Object.fromEntries(d.alanlar.map((a) => [a.ad, a.deger !== undefined ? a.deger : ''])))
  const [hata, setHata] = useState('')
  const kutu = useRef(null)
  useEffect(() => {
    const once = document.activeElement
    const k = kutu.current, ilk = k.querySelector('input:checked') || k.querySelector('input,textarea') || k.querySelector('.kp-dlg-alt .kp-btn:last-child')
    if (ilk) ilk.focus()
    return () => { try { if (once && once.focus) once.focus() } catch (e) {} }
  }, [])
  const tamam = () => {
    for (const a of d.alanlar) if (a.zorunlu && !String(v[a.ad] || '').trim()) return setHata((a.etiket || 'Alan') + ' boş bırakılamaz.')
    bitir(d.alanlar.length ? v : {})
  }
  const tus = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); bitir(null); return }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); tamam(); return }
    if (e.key === 'Tab') {
      const l = Array.from(kutu.current.querySelectorAll(ODAKLANIR))
      if (!l.length) return
      const i = l.indexOf(document.activeElement)
      if (e.shiftKey && i <= 0) { e.preventDefault(); l[l.length - 1].focus() } else if (!e.shiftKey && i === l.length - 1) { e.preventDefault(); l[0].focus() }
    }
  }
  const yaz = (ad, x) => { setHata(''); setV((o) => ({ ...o, [ad]: x })) }
  return (
    <div className="kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) bitir(null) }}>
      <div className="kp-dlg" role="dialog" aria-modal="true" aria-labelledby="kp-dlg-baslik" ref={kutu} onKeyDown={tus}>
        <h2 id="kp-dlg-baslik">{d.baslik}</h2>
        {d.metin && <p className="kp-dlg-metin">{d.metin}</p>}
        {d.ek}
        {d.alanlar.map((a) => (
          a.tur === 'radyo' ? (
            <fieldset key={a.ad} className="kp-radyolar">
              {a.etiket && <legend>{a.etiket}</legend>}
              {a.secenekler.map((s) => (
                <label key={String(s.deger)} className={'kp-radyo' + (v[a.ad] === s.deger ? ' secili' : '')}>
                  <input type="radio" name={'kp-' + a.ad} checked={v[a.ad] === s.deger} onChange={() => yaz(a.ad, s.deger)} />
                  <span><b>{s.ad}</b>{s.alt && <small>{s.alt}</small>}</span>
                </label>))}
            </fieldset>
          ) : (
            <label key={a.ad} className="kp-alan">
              <span>{a.etiket}</span>
              {a.tur === 'cok'
                ? <textarea rows={4} maxLength={a.max} value={v[a.ad]} onChange={(e) => yaz(a.ad, e.target.value)} />
                : <input type={a.tur === 'sifre' ? 'password' : 'text'} maxLength={a.max} value={v[a.ad]} onChange={(e) => yaz(a.ad, e.target.value)} />}
              {a.ipucu && <small>{a.ipucu}</small>}
            </label>)
        ))}
        {hata && <p className="kp-hata" role="alert">{hata}</p>}
        <div className="kp-dlg-alt">
          {d.iptal !== false && <button type="button" className="kp-btn" onClick={() => bitir(null)}>{d.iptal || 'Vazgeç'}</button>}
          <button type="button" className={'kp-btn ' + (d.tehlike ? 'kp-btn-tehlike' : 'kp-btn-birincil')} onClick={tamam}>{d.tamam || 'Tamam'}</button>
        </div>
      </div>
    </div>)
}

// ---- Bildirim: ekranın altında sabit, ekran okuyucuya duyurulur ----
const OLUMSUZ = /olmadı|okunamadı|yazılamadı|kaydedilemedi|oluşturulamadı|onaylanamadı|gitmedi|reddedildi|bulunamadı|bağlı değil|yanlış|hata|ulaşılamıyor|değil|olmalı|seçin|yazın|eksik|tanıtılamaz|izin/i
export function Bildirim({ msg, kapat, yukari }) {
  const iyi = /✓/.test(msg || ''), kotu = !iyi && OLUMSUZ.test(msg || '')
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(kapat, kotu ? 9000 : 4500)
    return () => clearTimeout(t)
  }, [msg])
  return (
    <div className={'kp-bildirim-yer' + (yukari ? ' yukari' : '')} role="status" aria-live="polite">
      {msg && <div className={'kp-bildirim' + (iyi ? ' iyi' : kotu ? ' kotu' : '')}>
        {iyi && <Ikon ad="onay" boy={18} />}
        <span>{String(msg).replace(/\s*✓\s*/g, ' ').trim()}</span>
        <button type="button" aria-label="Bildirimi kapat" onClick={kapat}><Ikon ad="kapat" boy={16} /></button>
      </div>}
    </div>)
}

// ---- Süreli Aç: tek dokunuşta varsayılan süre, oktan diğer süreler ----
export function AcDugmesi({ ac, etiket = 'Aç', birincil, buyuk }) {
  const [acik, setAcik] = useState(false), [yukari, setYukari] = useState(false), kok = useRef(null)
  useEffect(() => {
    if (!acik) return
    const r = kok.current.getBoundingClientRect()
    setYukari(r.bottom + 230 > window.innerHeight)
    const dis = (e) => { if (!kok.current.contains(e.target)) setAcik(false) }
    const tus = (e) => { if (e.key === 'Escape') setAcik(false) }
    document.addEventListener('mousedown', dis); document.addEventListener('touchstart', dis); document.addEventListener('keydown', tus)
    return () => { document.removeEventListener('mousedown', dis); document.removeEventListener('touchstart', dis); document.removeEventListener('keydown', tus) }
  }, [acik])
  const sinif = 'kp-btn' + (birincil ? ' kp-btn-birincil' : '') + (buyuk ? ' kp-btn-buyuk' : '')
  return (
    <span className="kp-bolunmus" ref={kok} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={sinif} onClick={() => ac(VARSAYILAN_SURE)}>{etiket} · {sureAdi(VARSAYILAN_SURE)}</button>
      <button type="button" className={sinif + ' kp-ok'} aria-label={etiket + ': süre seç'} aria-haspopup="menu" aria-expanded={acik} onClick={() => setAcik(!acik)}><Ikon ad="asagi" boy={16} /></button>
      {acik && <span className={'kp-menu' + (yukari ? ' yukari' : '')} role="menu">
        {SURELER.map(([dk, ad]) => <button type="button" role="menuitem" key={dk} onClick={() => { setAcik(false); ac(dk) }}>{etiket} · {ad}</button>)}
      </span>}
    </span>)
}

export function Bos({ baslik, metin, children }) {
  return <div className="kp-bos"><b>{baslik}</b>{metin && <p>{metin}</p>}{children}</div>
}

export function Imza() {
  return <p className="kp-imza"><b>Kilit-Pano</b><br />by M. KARADENİZ<br />© 2026-2027</p>
}
