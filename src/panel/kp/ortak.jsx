// Kilit-Pano ortak arayüz parçaları: diyalog (prompt/confirm yerine), bildirim, süreli Aç düğmesi, durum yardımcıları.
// Mehmet Karadeniz, 2026-2027
import { sadeYazi } from '../../tahta/surumler.js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
  return dk < 1 ? 'az önce' : dk < 60 ? dk + ' dk önce' : dk < 2880 ? Math.floor(dk / 60) + ' sa önce' : Math.floor(dk / 1440) + ' gün önce'
}

// Durum simgesi (tek simge dili): kilit / açık kilit / saat / bağlantı yok
export const DURUM_IKON = { acik: 'kilitAcik', kilitli: 'kilit', bekliyor: 'kilit', baglaniyor: 'saat', yok: 'baglantiYok' }

// Tahtanın tek bakışta durumu: tur = acik | kilitli | bekliyor | baglaniyor | yok
export function durumBilgi(d) {
  if (!bagli(d)) {
    if (d.baslatildi) return { tur: 'baglaniyor', ad: 'Başlatılıyor…' }
    if (d.deneniyor) return { tur: 'baglaniyor', ad: 'Deneniyor…' }
    if (d.kimlik) return { tur: 'yok', ad: 'Yeniden kurulmuş' }
    if (/bağlanıyor/.test(d.durum || '')) return { tur: 'baglaniyor', ad: 'Bağlanıyor…' }
    if (d.durum === 'imza tutmuyor!') return { tur: 'yok', ad: 'İmza tutmuyor' }
    return { tur: 'yok', ad: 'Bağlantısız' }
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
    const k = kutu.current, ilk = k.querySelector('input:checked') || k.querySelector('input,textarea,select') || k.querySelector('.kp-dlg-alt .kp-btn:last-child')
    if (ilk) ilk.focus()
    return () => { try { if (once && once.focus) once.focus() } catch (e) {} }
  }, [])
  const tamam = () => {
    for (const a of d.alanlar) if (a.zorunlu && (Array.isArray(v[a.ad]) ? !v[a.ad].length : !String(v[a.ad] || '').trim())) return setHata((a.etiket || 'Alan') + ' boş bırakılamaz.')
    const h = d.dogrula && d.dogrula(v)
    if (h) return setHata(h)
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
    <div className="kp-ui kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) bitir(null) }}>
      <div className="kp-dlg" role="dialog" aria-modal="true" aria-labelledby="kp-dlg-baslik" ref={kutu} onKeyDown={tus}>
        <h2 id="kp-dlg-baslik">{d.baslik}</h2>
        {d.metin && <p className="kp-dlg-metin">{d.metin}</p>}
        {d.ek}
        {d.alanlar.map((a) => (
          a.tur === 'kutular' ? (
            // Çoklu seçim (v2.15): değer seçilenlerin dizisi.
            <fieldset key={a.ad} className="kp-radyolar">
              {a.etiket && <legend>{a.etiket}</legend>}
              {a.secenekler.map((s) => {
                const var_ = (v[a.ad] || []).includes(s.deger)
                return (
                  <label key={String(s.deger)} className={'kp-radyo' + (var_ ? ' secili' : '')}>
                    <input type="checkbox" checked={var_} onChange={(e) => yaz(a.ad, e.target.checked ? a.secenekler.map((x) => x.deger).filter((x) => x === s.deger || (v[a.ad] || []).includes(x)) : (v[a.ad] || []).filter((x) => x !== s.deger))} />
                    <span><b>{s.ad}</b>{s.alt && <small>{s.alt}</small>}</span>
                  </label>)
              })}
            </fieldset>
          ) : a.tur === 'radyo' ? (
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
              {a.tur === 'liste' ? <select value={v[a.ad]} onChange={(e) => yaz(a.ad, e.target.value)}>{a.secenekler.map((s) => <option key={s.deger} value={s.deger}>{s.ad}</option>)}</select> : a.tur === 'cok'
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
    <div className={'kp-ui kp-bildirim-yer' + (yukari ? ' yukari' : '')} role="status" aria-live="polite">
      {msg && <div className={'kp-bildirim' + (iyi ? ' iyi' : kotu ? ' kotu' : '')}>
        {iyi && <Ikon ad="onay" boy={18} />}
        <span>{String(msg).replace(/\s*✓\s*/g, ' ').trim()}</span>
        <button type="button" aria-label="Bildirimi kapat" onClick={kapat}><Ikon ad="kapat" boy={16} /></button>
      </div>}
    </div>)
}

// ---- Süreli Aç: tek dokunuşta varsayılan süre, oktan diğer süreler ----
export function AcDugmesi({ ac, etiket = 'Aç', birincil, buyuk }) {
  // Menü sayfanın köküne çizilir (fixed): satırın içinde kalsa yatay kayan tablo onu keser, az tahtalı okulda hiç görünmezdi.
  const [yer, setYer] = useState(null), acik = !!yer, kok = useRef(null), menu = useRef(null)
  const menuAc = () => {
    if (acik) return setYer(null)
    const r = kok.current.getBoundingClientRect(), boy = SURELER.length * 46 + 12, altPay = window.innerWidth < 900 ? 84 : 8   // telefonda alt menü
    const yukari = r.bottom + 4 + boy > window.innerHeight - altPay && r.top - 4 - boy > 0
    // Sol sütundaki dar kartta menü sağa hizalanınca ekranın solundan taşar; orada düğmenin soluna hizalanır.
    const yatay = r.right < 260 ? { left: Math.max(8, r.left), right: 'auto' } : { left: 'auto', right: Math.max(8, document.documentElement.clientWidth - r.right) }
    setYer({ position: 'fixed', zIndex: 250, ...yatay, ...(yukari ? { top: 'auto', bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4, bottom: 'auto' }) })
  }
  useEffect(() => {
    if (!acik) return
    const kapat = () => setYer(null)
    const dis = (e) => { if (!kok.current.contains(e.target) && !(menu.current && menu.current.contains(e.target))) kapat() }
    const tus = (e) => { if (e.key === 'Escape') kapat() }
    document.addEventListener('mousedown', dis); document.addEventListener('touchstart', dis); document.addEventListener('keydown', tus)
    window.addEventListener('scroll', kapat, true); window.addEventListener('resize', kapat)
    const ilk = menu.current && menu.current.querySelector('button'); if (ilk) ilk.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('mousedown', dis); document.removeEventListener('touchstart', dis); document.removeEventListener('keydown', tus)
      window.removeEventListener('scroll', kapat, true); window.removeEventListener('resize', kapat)
    }
  }, [acik])
  const sinif = 'kp-btn kp-btn-ac' + (birincil ? ' kp-btn-birincil' : '') + (buyuk ? ' kp-btn-buyuk' : '')
  return (
    <span className="kp-bolunmus" ref={kok} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={sinif} onClick={() => ac(VARSAYILAN_SURE)}>{etiket} · {sureAdi(VARSAYILAN_SURE)}</button>
      <button type="button" className={sinif + ' kp-ok'} aria-label={etiket + ': süre seç'} aria-haspopup="menu" aria-expanded={acik} onClick={menuAc}><Ikon ad="asagi" boy={16} /></button>
      {acik && createPortal(<span className="kp-menu" role="menu" ref={menu} style={yer}>
        {SURELER.map(([dk, ad]) => <button type="button" role="menuitem" key={dk} onClick={() => { setYer(null); ac(dk) }}>{etiket} · {ad}</button>)}
      </span>, kok.current.closest('.kp-ui') || document.body)}
    </span>)
}

export function Bos({ baslik, metin, children }) {
  return <div className="kp-bos"><b>{baslik}</b>{metin && <p>{metin}</p>}{children}</div>
}

// Seyrek kullanılan bölüm (v2.34): kapalı durur, başlığında özet yazar; dokununca açılır.
export function Katman({ ikon, renk = '', baslik, alt, altTur = '', sinif = '', acik = false, children }) {
  const [ilk] = useState(!!acik)   // yalnız ilk çizimde: sonra kullanıcının açıp kapattığı kalır
  return (
    <details className={'kp-katman ' + sinif} open={ilk}>
      <summary><span className={'kp-kutu-ik ' + renk}><Ikon ad={ikon} boy={19} /></span><span className="kp-satir-ad"><b>{baslik}</b>{alt && <small className={altTur} role="status">{alt}</small>}</span><Ikon ad="asagi" boy={18} /></summary>
      <div className="kp-katman-ic">{children}</div>
    </details>)
}

// Tahta ayrıntısının sekmeleri (v2.74, v2.77): Durum (sağlık, kayıtlar), Güncelle, Ayarlar, Kurulum (kilidi kur/kaldır, yeniden kurma, sıfırla, sil). Son açılan sekme öteki tahtaya geçince de kalır.
// Bolum gizlenir, sökülmez: açık tablo ve süren iş sekme değişince kaybolmaz.
const SEKMELER = [['durum', 'Durum'], ['guncelle', 'Güncelle'], ['ayarlar', 'Ayarlar'], ['kurulum', 'Kurulum']], SekmeBag = createContext('durum')
let sonSekme = 'durum'
export function DetaySekmeler({ nokta = {}, children }) {
  const [s, setS] = useState(sonSekme), sec = (k) => { sonSekme = k; setS(k) }
  return (
    <SekmeBag.Provider value={s}>
      <div className="kp-serit kp-detay-sekme" role="group" aria-label="Tahta bölümleri">
        {SEKMELER.map(([k, ad]) => <button type="button" key={k} aria-pressed={s === k} onClick={() => sec(k)}>{ad}{nokta[k] && <i className={nokta[k]} role="img" aria-label={nokta[k] === 'kotu' ? 'sorun var' : 'bakılacak konu var'} />}</button>)}
      </div>
      {children}
    </SekmeBag.Provider>)
}
export function Bolum({ sekme, baslik, not, sinif = '', children }) {
  return <section className={'kp-bolum ' + sinif} hidden={useContext(SekmeBag) !== sekme}>{baslik && <h3>{baslik}{not && <small>{not}</small>}</h3>}{children}</section>
}

export function Imza() {
  return <p className="kp-imza"><b>Kilit-Pano</b><br />by M. KARADENİZ<br />© 2026-2027</p>
}

// ---- Ortak üst bant (Pano paneli ve Kilit-Pano aynı): marka + sürüm, Pano | Tahtalar geçişi, gece/gündüz, paylaş, hesap menüsü ----
export const basHarf = (ad) => String(ad || '?').trim().split(/[\s@.]+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr') || '?'

export function HesapMenu({ kullanici = {}, ogeler = [] }) {
  const [acik, setAcik] = useState(false), kok = useRef(null)
  useEffect(() => {
    if (!acik) return
    const dis = (e) => { if (!kok.current.contains(e.target)) setAcik(false) }
    const tus = (e) => { if (e.key === 'Escape') setAcik(false) }
    document.addEventListener('mousedown', dis); document.addEventListener('touchstart', dis); document.addEventListener('keydown', tus)
    return () => { document.removeEventListener('mousedown', dis); document.removeEventListener('touchstart', dis); document.removeEventListener('keydown', tus) }
  }, [acik])
  return (
    <span className="kp-hesap" ref={kok}>
      <button type="button" className="kp-ikonbtn" aria-label="Hesap menüsü" aria-haspopup="menu" aria-expanded={acik} onClick={() => setAcik(!acik)}>
        <span className="kp-avatar">{kullanici.foto ? <img src={kullanici.foto} alt="" referrerPolicy="no-referrer" /> : basHarf(kullanici.ad || kullanici.eposta)}</span>
      </button>
      {acik && <span className="kp-menu" role="menu">
        {(kullanici.ad || kullanici.eposta) && <span className="kp-menu-bas"><b>{kullanici.ad || 'Hesap'}</b><small>{kullanici.eposta}</small></span>}
        {ogeler.filter(Boolean).map((o) => o.href
          ? <a key={o.ad} role="menuitem" href={o.href} target={o.yeni ? '_blank' : undefined} rel="noopener" onClick={() => setAcik(false)}><Ikon ad={o.ikon} boy={18} />{o.ad}</a>
          : <button type="button" key={o.ad} role="menuitem" onClick={() => { setAcik(false); o.f() }}><Ikon ad={o.ikon} boy={18} />{o.ad}</button>)}
      </span>}
    </span>)
}

// okul: { ad, sec } verilirse okul simgesi çıkar (telefonda yalnız simge, geniş ekranda okulun adıyla).
export function UstBant({ marka, surum, bolum, bolumSec, okul, dark, temaDegistir, paylas, kullanici, menu, ek }) {
  const oteki = bolum === 'pano' ? 'tahtalar' : 'pano'
  return (
    <header className="kp-bas">
      <div className="kp-marka"><b>{marka}</b><small>{surum}</small></div>
      {bolumSec && <div className="kp-orta"><div className="kp-bolum-sec" role="group" aria-label="Bölüm">
        <button type="button" aria-pressed={bolum === 'pano'} onClick={() => bolum !== 'pano' && bolumSec('pano')}>Pano</button>
        <button type="button" aria-pressed={bolum === 'tahtalar'} onClick={() => bolum !== 'tahtalar' && bolumSec('tahtalar')}>Tahtalar</button>
      </div></div>}
      {bolumSec && <button type="button" className="kp-gecis" onClick={() => bolumSec(oteki)} aria-label={oteki === 'pano' ? 'Pano paneline geç' : 'Tahtalara geç'}><Ikon ad="degis" boy={16} /><span>{oteki === 'pano' ? 'Pano' : 'Tahtalar'}</span></button>}
      {okul && <button type="button" className="kp-ikonbtn kp-bas-okul" onClick={okul.sec} aria-label={'Okul: ' + okul.ad + '. Değiştirmek için dokunun'} title="Okul değiştir"><Ikon ad="okul" boy={21} /><span>{okul.ad}</span></button>}
      {ek}
      <button type="button" className="kp-ikonbtn" onClick={temaDegistir} aria-label={dark ? 'Gündüz moduna geç' : 'Gece moduna geç'} title={dark ? 'Gündüz modu' : 'Gece modu'}><Ikon ad={dark ? 'gunes' : 'ay'} boy={20} /></button>
      <button type="button" className="kp-ikonbtn" onClick={paylas} aria-label="Uygulamayı paylaş" title="Paylaş"><Ikon ad="paylas" boy={20} /></button>
      <HesapMenu kullanici={kullanici} ogeler={menu} />
    </header>)
}

// Okul seçimi: üst banttaki okul simgesine dokununca liste (select yerine; uzun adlar kesilmez).
export async function okulSor(dlg, schools, okul) {
  return dlg.sec({ baslik: 'Okul seçin', tamam: 'Seç', deger: okul, secenekler: schools.map((s) => ({ deger: s.id, ad: s.ad })) })
}

// Gönderilen işin durumu (v2.54): bekliyor / uygulanıyor / bitti / hata. v: betikIsDurumu ya da kilitIsDurumu
// Sorunsuz biten iş 1 saat sonra kalkar (v2.79); hata, uyarı ve yeniden başlatma bekleyen iş kalır. Son işlem Kayıtlar > Ayar durumu'nda yazar.
export function IsDurumu({ v, zaman }) {
  if (!v || (v.tur === 'tamam' && zaman && Date.now() - zaman > 3600000 && !/yeniden başlatma/.test(v.alt || ''))) return null
  return (
    <div className={'kp-is ' + v.tur} role="status">
      <b>{v.tur === 'suruyor' && <i className="kp-don" aria-hidden="true" />}{v.baslik}</b>{zaman ? <span className="kp-soluk"> · {onceYazi(zaman)}</span> : null}
      {v.yuzde != null && <div className="kp-ilerleme"><i style={{ width: v.yuzde + '%' }} /></div>}
      {v.alt && <small>{sadeYazi(v.alt)}</small>}
    </div>)
}
