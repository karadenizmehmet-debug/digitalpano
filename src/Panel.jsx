import { Suspense, lazy, useEffect, useState } from 'react'
import { AlertEditor } from './panel/Account.jsx'
import { AnnEditor } from './panel/AnnEditor.jsx'
import { AutoBackups } from './panel/Backups.jsx'
import { DESIGNS, DESIGN_META, GROUPS, THEMES } from './lib/themes.js'
import { FsaEditor } from './panel/Slides.jsx'
import { Mini, NumIn, Thumb, shrink } from './panel/common.jsx'
import { ModEditor, ModList } from './panel/Modules.jsx'
import { RssEditor } from './panel/RssEditor.jsx'
import { SIDE_DSG, reflow, slideFor } from './lib/reflow.js'
import { SpecialEditor } from './panel/SpecialEditor.jsx'
import { UsersEditor } from './panel/Users.jsx'
import { SchoolsEditor } from './panel/Schools.jsx'
import { userSchools } from './lib/okul.js'
import Stage from './Stage.jsx'
import { CFG_ID, fetchServerConfig, isAdmin, listenMe, listenSchools, listenUsers, schoolUrl, loginGoogle, logout, onUser, removeImage, requestAccess, saveConfig, saveImage, setDisplayName } from './lib/firebase.js'
import { minHOf, registry, wantH } from './lib/registry.js'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import './panel/tema.css'
import './panel.css'
import { Ikon } from './panel/Ikon.jsx'
import { Bildirim, DiyalogSaglayici, UstBant, basHarf, okulSor, useDiyalog } from './panel/kp/ortak.jsx'

// Tahta Kilit ekranı yalnızca açılınca indirilir (PeerJS ve kripto kodu panel yüklemesini büyütmesin)
const TahtalarEditor = lazy(() => import('./panel/Tahtalar.jsx').then((m) => ({ default: m.TahtalarEditor })))

// Diyaloglar (prompt/confirm yerine) Pano panelinde de kullanılır; pencere .pnl dışında çizilir.
export default function Panel(p) {
  return <DiyalogSaglayici><PanelIc {...p} /></DiyalogSaglayici>
}

const SURUM = 'v2.11.4'

function PanelIc({ cfg, loaded, fresh, err }) {
  const dlg = useDiyalog()
  const [user, setUser] = useState(undefined), [uname, setUname] = useState('')
  const [draft, setDraft] = useState(null)
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState('news')
  const [sub, setSub] = useState(null)
  // Yönetici girişte seçer: Pano mu, Tahtalar (Kilit-Pano) mı; içeriden öbürüne geçilebilir.
  const [bolum, setBolum] = useState('secim')
  const [openId, setOpenId] = useState(null)
  const [saved, setSaved] = useState('')
  const [slow, setSlow] = useState(false)
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('dpano-panel-tema') === 'dark' } catch (e) { return false } })
  // Koyu mod yalnızca yönetim panelinde (giriş yapılmışken) uygulanır; pano ekranına dokunmaz
  useEffect(() => {
    const on = !!user && dark
    document.documentElement.classList.toggle('p-dark', on)
    return () => document.documentElement.classList.remove('p-dark')
  }, [user, dark])
  const toggleDark = () => { const n = !dark; setDark(n); try { localStorage.setItem('dpano-panel-tema', n ? 'dark' : 'light') } catch (e) {} }
  const sharePanel = async () => {
    const u = location.href.split(/[?#]/)[0]
    if (navigator.share) { try { await navigator.share({ title: document.title, url: u }) } catch (e) {} return }
    try { await navigator.clipboard.writeText(u); setMsg('Adres kopyalandı ✓') } catch (e) { setMsg('Adres: ' + u) }
  }
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t) }, [])
  const [sel, setSel] = useState(null), [showPv, setShowPv] = useState(false), [pk, setPk] = useState(null)

  useEffect(() => onUser((u) => { setUser(u); setUname((u && u.displayName) || '') }), [])
  // Yetki: yönetici sabit; diğerleri kullanicilar/{uid} kaydına bakar. Kayıt yoksa (sunucu doğruladıysa) başvuru açılır.
  const [me, setMe] = useState(undefined), [users, setUsers] = useState(null)
  const admin = isAdmin(user)
  useEffect(() => {
    setMe(undefined)
    if (!user || admin) return
    let asked = false
    return listenMe(user.uid, (d, fromCache) => {
      if (d === null && fromCache) return  // önbellek "yok" diyebilir; sunucuyu bekle
      if (d === null && !asked) { asked = true; requestAccess(user).catch((e) => setMsg('Başvuru gönderilemedi: ' + (e.code || e.message))) }
      setMe(d)
    })
  }, [user, admin])
  useEffect(() => { if (admin) return listenUsers(setUsers, (e) => setMsg('Kullanıcılar okunamadı: ' + e)); setUsers(null) }, [admin])
  // Okullar: ana okul (config/pano) listede kayıtlı olmasa da her zaman vardır
  const [okl, setOkl] = useState([])
  useEffect(() => (user ? listenSchools(setOkl) : undefined), [user])
  const schools = (okl.some((x) => x.id === 'pano') ? [] : [{ id: 'pano', yol: '', ad: (CFG_ID === 'pano' && cfg && cfg.name) || 'Ana okul', zaman: 0 }])
    .concat(okl).sort((a, b) => (a.id === 'pano' ? -1 : b.id === 'pano' ? 1 : (a.zaman || 0) - (b.zaman || 0)))
  const mine = admin ? schools : schools.filter((x) => me && me.durum === 'onayli' && userSchools(me).indexOf(x.id) >= 0)
  const here = schools.find((x) => x.id === CFG_ID)
  const ok = !!user && (admin || (!!me && me.durum === 'onayli' && userSchools(me).indexOf(CFG_ID) >= 0))
  const pend = (users || []).filter((u) => u.durum === 'bekliyor').length
  useEffect(() => { if (ok && fresh && !draft) { const d0 = JSON.parse(JSON.stringify(cfg || { name: '', mods: [], sd: [], al: { on: false } }))  /* belge yoksa boş başla */; (d0.mods || []).forEach((m) => { if (m.type === 'slides' && m.title === 'Hoş Geldiniz') m.title = 'Manşet Haber' }); const off = new Set(d0.offered || []);  // yeni hazır modüller bir kez, KAPALI olarak listeye eklenir
      ['word', 'task', 'history'].forEach((t) => { if (off.has(t)) return; off.add(t); const R = registry[t]; if (R && !(d0.mods || []).some((m) => m.type === t)) d0.mods.push({ id: 'm' + t, type: t, title: R.label, active: false, x: 380, y: 124, w: 440, h: R.minH || 150, color: '#0f9b8e', fs: 100, data: JSON.parse(JSON.stringify(R.def || {})) }) })
      d0.offered = [...off]; setDraft(d0); setSaved(JSON.stringify(cfg || {})) } }, [ok, cfg, draft, fresh])

  const doGoogle = async () => {
    setMsg('')
    try { try { sessionStorage.setItem('dpHosgeldin', '1') } catch (e) {} await loginGoogle() }
    catch (e) {
      const c = e.code || ''
      if (/popup-closed|cancelled-popup/.test(c)) return
      setMsg(c.includes('account-exists') ? 'Bu e-posta başka bir giriş yöntemiyle kayıtlı. Yöneticiyle görüşün.'
        : c.includes('unauthorized-domain') ? 'Bu adres Firebase\'de yetkili değil (Authentication > Settings > Authorized domains).'
        : c.includes('operation-not-allowed') ? 'Google ile giriş Firebase\'de henüz açılmamış.'
        : 'Giriş yapılamadı: ' + (c || e.message))
    }
  }
  const publish = async () => {
    try {
      const d = { ...draft }
      if (d.al && d.al.on && d.al.pend) d.al = { ...d.al, at: Date.now(), pend: 0 }  // başlangıç anı yayın anıdır
      const sv = await fetchServerConfig().catch(() => null)   // başka cihazdan yapılmış yayını yanlışlıkla ezme
      if (sv && sv.rev && sv.rev !== draft.rev && !(await dlg.onay({ baslik: 'Başka cihazdan daha yeni yayın var', metin: 'Bu ayarlar başka bir cihazdan (ör. telefon/bilgisayar) daha yeni yayınlanmış. Yine de buradakilerle üzerine yazılsın mı?\n\nVazgeçerseniz sayfayı yenileyip güncel hâli açın.', tamam: 'Üzerine yaz', tehlike: true }))) return
      d.rev = Date.now()
      await saveConfig(d); setDraft(d); setSaved(JSON.stringify(d)); setMsg('Yayınlandı ✓ Pano birkaç saniye içinde güncellenir.') }
    catch (e) { setMsg('Kaydedilemedi: ' + e.message) }
  }
  const set = (p) => setDraft((d) => ({ ...d, ...p }))
  // Tasarım seçimi: "Yayın Ekranı" uygun modülleri açar, diğerlerini kapatır; başka tasarıma geçince eski durum geri gelir
  const SIDE_KEEP = { 12: ['weather', 'bell', 'duty', 'pray'], 13: ['duty', 'bell', 'pray', 'quote'], 14: ['duty', 'bell', 'pray', 'weather'] }
  const chooseDesign = (i) => setDraft((d) => {
    const cur = d.design || 0
    if (i === cur) return d
    const o = { ...d, design: i }
    let ms = d.mods
    if (SIDE_KEEP[cur] && d.dsgBak) { ms = ms.map((m) => (m.id in d.dsgBak ? { ...m, active: d.dsgBak[m.id] } : m)); o.dsgBak = null; o.mods = ms }
    if (SIDE_KEEP[i]) {
      const keep = SIDE_KEEP[i]
      o.dsgBak = Object.fromEntries(ms.map((m) => [m.id, m.active !== false]))
      o.mods = ms.map((m) => (m.type === 'slides' || m.type === 'clock' ? m : { ...m, active: keep.includes(m.type) }))
      o.sideOrder = keep.map((t) => o.mods.find((m) => m.type === t)).filter(Boolean).map((m) => m.id)
    }
    return o
  })
  const updMod = (i, p) => setDraft((d) => {
    const mods = d.mods.map((m, k) => (k === i ? { ...m, ...p } : { ...m }))
    if ('showTitle' in p) {  // başlık açılınca modül içeriğe yetecek kadar büyür
      const m = mods[i]; m.h = Math.max(m.h, minHOf(m))
      if (d.autoFlow !== false) reflow(mods, m, minHOf, wantH)
    }
    return { ...d, mods }
  })
  const addMod = (type) => {
    const R = registry[type]
    setDraft((d) => {
      const mods = [...d.mods, { id: 'm' + Date.now().toString(36), type, title: R.label, active: true, x: 380, y: 124, w: 840, h: Math.max(R.minH || 100, 120), color: '#0f9b8e', fs: 100, data: JSON.parse(JSON.stringify(R.def || {})) }].map((m) => ({ ...m }))
      if (d.autoFlow !== false) reflow(mods, mods[mods.length - 1], minHOf, wantH)
      return { ...d, mods }
    })
  }
  const delMod = (i) => setDraft((d) => ({ ...d, mods: d.mods.filter((_, k) => k !== i) }))
  const moveMod = (i, s) => setDraft((d) => {
    const a = [...d.mods], j = i + s
    if (j < 0 || j >= a.length) return d
    ;[a[i], a[j]] = [a[j], a[i]]
    return { ...d, mods: a }
  })
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 1)], { type: 'application/json' }))
    a.download = 'pano-yedek-' + new Date().toISOString().slice(0, 10) + '.json'
    a.click()
  }
  const upload = (e) => {
    const f = e.target.files[0]; if (!f) return
    f.text().then((t) => { try { setDraft(JSON.parse(t)); setMsg('Yedek yüklendi. Yayınlamayı unutmayın.') } catch { setMsg('Dosya okunamadı.') } })
  }
  const pickTheme = (i) => { const t = THEMES[i]; set({ theme: i, bg: t[1], c1: t[2], c2: t[3], c3: t[4] }) }

  const dirty = !!draft && JSON.stringify(draft) !== saved
  const view = tab === 'set' ? sub : tab
  // Girişten sonra bir kez "Hoş geldin" karşılaması (sayfa yenilemelerinde tekrar çıkmaz)
  const [hg, setHg] = useState(false)
  useEffect(() => {
    if (!ok || !draft) return
    let on = false
    try { on = sessionStorage.getItem('dpHosgeldin') === '1'; sessionStorage.removeItem('dpHosgeldin') } catch (e) {}
    if (!on) return
    setHg(true)
    const t = setTimeout(() => setHg(false), 2200)
    return () => clearTimeout(t)
  }, [ok, !!draft])
  const SETT = ['set', 'mods', 'lay']
  const goMod = (id) => { setTab('mods'); setOpenId(id); window.scrollTo(0, 0) }

  const marka = (alt) => (
    <div className="p-lgm"><div className="p-lgi"><Ikon ad={alt || 'tv'} boy={30} /></div>
      <h1>Dijital Pano <small>{SURUM}</small></h1></div>)
  const imza = <div className="p-lgf">Mehmet Karadeniz tarafından geliştirilmiştir<br /><span>© 2026-2027 · Dijital Pano Sistemi</span></div>
  if (user === undefined) return <div className="pnl p-lg"><p className="p-lgs">Yükleniyor…</p></div>
  if (!user) return (
    <div className="pnl p-lg">
      <div className="p-lgc">
        {marka()}
        <p className="p-lgs">Okul panosunu yönetmek için giriş yapın</p>
        <button className="p-gbtn" onClick={doGoogle}>
          <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" /><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.2C6.6 42.6 14.6 48 24 48z" /></svg>
          Google ile giriş yap
        </button>
        {msg && <p className="p-err">{msg}</p>}
        <a className="p-lgb" href="#/"><Ikon ad="geri" boy={16} />Panoya dön</a>
      </div>
      {imza}
    </div>
  )
  if (!ok) return (
    <div className="pnl p-lg">
      <div className="p-lgc">
        {marka(me && me.durum === 'red' ? 'yasak' : 'saat')}
        {me === undefined ? <p className="p-lgs">Yetki kontrol ediliyor…</p>
          : me && me.durum === 'red' ? <><p className="p-lgs">Başvurunuz onaylanmadı</p><p>Panel erişimi için yöneticiyle görüşün.</p></>
          : me && me.durum === 'onayli' ? <><p className="p-lgs">Bu okul için yetkiniz yok</p><p>Düzenleyebildiğiniz okullar:</p>{mine.map((x) => <p key={x.id}><a href={schoolUrl(x.yol) + '#/panel'}>{x.ad} paneline geç</a></p>)}</>
          : me && me.durum === 'hata' ? <p className="p-err">Yetki okunamadı ({me.msg}). İnternet bağlantınızı kontrol edin.</p>
          : <><p className="p-lgs">Onay bekleniyor</p><p>Başvurunuz yöneticiye iletildi. Onaylandığında bu sayfa kendiliğinden açılır.</p></>}
        <small className="p-lgo">{user.displayName ? user.displayName + ' · ' : ''}{user.email}<br />Kullanıcı kodu: <code style={{ userSelect: 'all' }}>{user.uid}</code></small>
        {msg && <p className="p-err">{msg}</p>}
        <button className="p-gbtn" onClick={logout}>Çıkış yap / başka hesap seç</button>
        <a className="p-lgb" href="#/"><Ikon ad="geri" boy={16} />Panoya dön</a>
      </div>
      {imza}
    </div>
  )
  if (admin && bolum === 'secim') return (
    <div className="pnl p-lg">
      <div className="p-lgc">
        {marka()}
        <p className="p-lgs">Hoş geldiniz{uname ? ', ' + uname.split(' ')[0] : ''}. Ne yapmak istiyorsunuz?</p>
        <div className="p-secim">
          <button onClick={() => setBolum('pano')}><span className="p-sc-ik"><Ikon ad="tv" boy={26} /></span><span className="p-sc-yz"><b>Pano</b><small>Manşet, duyuru, tasarım</small></span><span className="p-sc-ok"><Ikon ad="sag" boy={20} /></span></button>
          <button className="p-sc-tahta" onClick={() => setBolum('tahtalar')}><span className="p-sc-ik"><Ikon ad="tahta" boy={26} /></span><span className="p-sc-yz"><b>Tahtalar</b><small>Kilit-Pano: kilitle, aç, öğretmenler</small></span><span className="p-sc-ok"><Ikon ad="sag" boy={20} /></span></button>
        </div>
        <a className="p-lgb" href="#/panel" onClick={logout}><Ikon ad="cikis" boy={16} />Çıkış yap</a>
      </div>
      {imza}
    </div>
  )
  const kullanici = { ad: uname || user.displayName || '', eposta: user.email, foto: user.photoURL }
  // Kilit-Pano kendi kabuğuyla çizilir (.kp-app); Pano panelinin stillerine dokunmaz.
  if (admin && bolum === 'tahtalar') return (
    <Suspense fallback={<div className="kp-app kp-ui"><div className="kp-bekle">Kilit-Pano yükleniyor…</div></div>}>
      <TahtalarEditor schools={schools} say={setMsg} msg={msg} surum={SURUM} dark={dark} temaDegistir={toggleDark} paylas={sharePanel} kullanici={kullanici}
        panoyaGec={() => { setMsg(''); setBolum('pano'); window.scrollTo(0, 0) }} cikis={() => { logout(); location.hash = '#/panel' }} />
    </Suspense>
  )
  if (!draft) return <div className="pnl p-lg"><p className="p-lgs">Ayarlar sunucudan alınıyor…</p>{slow && <p className="p-err">Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin. Kayıtlı ayarlarınız bozulmaması için bağlantı gelene kadar düzenleme açılmaz.{err ? ' (Hata: ' + err + ')' : ''}</p>}</div>

  const adDegistir = async () => {
    const n = await dlg.sor({ baslik: 'Adınız', etiket: 'Ad soyad', deger: uname, max: 60, tamam: 'Kaydet' })
    if (n && n.trim()) setDisplayName(n.trim()).then(() => { setUname(n.trim()); setMsg('Ad kaydedildi ✓') }).catch(() => setMsg('Ad kaydedilemedi.'))
  }
  const okulDegistir = async () => {
    const o = await okulSor(dlg, mine, CFG_ID)
    const x = o && o !== CFG_ID && schools.find((k) => k.id === o)
    if (!x) return
    if (dirty && !(await dlg.onay({ baslik: 'Okul değiştirilsin mi?', metin: 'Yayınlanmamış değişiklikler kaybolacak.', tamam: 'Değiştir', tehlike: true }))) return
    location.href = schoolUrl(x.yol) + '#/panel'
  }
  const git = (k) => {
    if (k === 'thk') { setBolum('tahtalar'); window.scrollTo(0, 0); return }
    if (['news', 'duy', 'fsa', 'al'].includes(k)) setTab(k)
    else if (k === 'set') { setTab('set'); setSub(null); setOpenId(null) }
    else if (k === 'mods' || k === 'lay') { setTab(k); setOpenId(null) }
    else { setTab('set'); setSub(k) }
    window.scrollTo(0, 0)
  }
  const ANA = [['news', 'manset', 'Manşet', 'civit'], ['duy', 'duyuru', 'Duyuru', 'gok'], ['fsa', 'yildiz', 'Öne çıkan', 'mor'], ['al', 'acil', 'Acil', 'kirmizi'], ['set', 'ayarlar', 'Ayarlar', 'arduvaz']]
  const PANO_AYAR = [['gen', 'okul', 'Genel'], ['thm', 'tema', 'Tema ve renkler'], ['mods', 'modul', 'Modüller'], ['lay', 'duzen', 'Düzen'], ['sd', 'takvim', 'Özel günler']]
  const YONETIM = (admin ? [['usr', 'kisiler', 'Kullanıcılar', pend], ['okl', 'okul', 'Okullar']] : []).concat([['bak', 'yedek', 'Yedek']]).concat(admin ? [['thk', 'tahta', 'Kilit-Pano (Tahtalar)']] : [])
  const secili = (k) => (k === 'set' ? tab === 'set' && !sub : k === 'mods' || k === 'lay' ? tab === k : ['news', 'duy', 'fsa', 'al'].includes(k) ? tab === k : tab === 'set' && sub === k)
  const anaSecili = (k) => (k === 'set' ? SETT.includes(tab) : tab === k)
  const navOge = ([k, i, l, sayi], renk) => (
    <button key={k} className={'p-nav-oge' + (secili(k) ? ' p-on' : '')} data-renk={renk || 'arduvaz'} onClick={() => git(k)} aria-current={secili(k) ? 'page' : undefined}>
      <span className="p-nav-ik"><Ikon ad={i} boy={18} /></span><span className="p-nav-ad">{l}</span>{sayi ? <span className="p-nav-rozet">{sayi}</span> : null}</button>)
  const ayarSatir = ([k, i, l, sayi]) => (
    <button key={k} className="p-ayar-satir" onClick={() => git(k)}><span className={'p-ayar-ik' + (k === 'thk' ? ' civit' : '')}><Ikon ad={i} boy={20} /></span><span className="p-ayar-ad">{l}</span>{sayi ? <span className="p-nav-rozet">{sayi}</span> : null}<Ikon ad="sag" boy={18} /></button>)

  return (
    <div className="kp-ui p-kok">
      <UstBant marka="Pano" surum={SURUM} bolum="pano" bolumSec={admin ? (b) => { if (b === 'tahtalar') { setMsg(''); setBolum('tahtalar'); window.scrollTo(0, 0) } } : null}
        dark={dark} temaDegistir={toggleDark} paylas={sharePanel} kullanici={kullanici}
        menu={[{ ad: 'Adımı değiştir', ikon: 'kalem', f: adDegistir }, { ad: 'Panoyu yeni sekmede aç', ikon: 'tv', href: '#/', yeni: true }, { ad: 'Çıkış yap', ikon: 'cikis', f: () => { logout(); location.hash = '#/panel' } }]}
        ek={<>
          <span className={'kp-bas-durum' + (dirty ? '' : ' temiz')}><i />{dirty ? 'Yayınlanmamış değişiklik var' : 'Pano güncel'}</span>
          <button type="button" className="kp-ikonbtn" aria-label="Yayınlamadan önce önizle" title="Önizle" onClick={() => setShowPv(true)}><Ikon ad="goz" boy={20} /></button>
          <button type="button" className="kp-btn kp-btn-birincil kp-bas-yayinla" disabled={!dirty} onClick={publish}><Ikon ad="yukle" boy={18} />Yayınla</button>
        </>} />
      <div className="pnl p-cerceve">
      <nav className="p-nav" aria-label="Pano paneli bölümleri">
        {ANA.map(([k, i, l, r]) => <button key={k} className={'p-nav-ana' + (anaSecili(k) ? ' p-on' : '')} data-renk={r} onClick={() => git(k)} aria-current={anaSecili(k) ? 'page' : undefined}><span className="p-nav-ik"><Ikon ad={i} boy={20} /></span><span className="p-nav-ad">{l}</span></button>)}
        <div className="p-nav-genis">
          {ANA.slice(0, 4).map(([k, i, l, r]) => navOge([k, i, l], r))}
          <p className="p-nav-grup">Pano ayarları</p>
          {PANO_AYAR.map((x) => navOge(x))}
          <p className="p-nav-grup">Yönetim</p>
          {YONETIM.map((x) => navOge(x, x[0] === 'thk' ? 'civit' : null))}
        </div>
      </nav>
      <main className="p-icerik">
      <div className="kp-sayfa-bas p-sayfa-bas">
        <div style={{ flex: 1, minWidth: 240 }}>
          {mine.length > 1
            ? <button type="button" className="kp-okul-dugme" onClick={okulDegistir} aria-label={'Okul: ' + ((here && here.ad) || '') + '. Değiştirmek için dokunun'}><span>{(here && here.ad) || draft.name || 'Okul'}</span><Ikon ad="asagi" boy={20} /></button>
            : <h1 className="kp-okul-dugme">{(here && here.ad) || String(draft.name || 'Okul').replace(/\n/g, ' ')}</h1>}
          <span className="kp-sayfa-alt">Panoyu düzenliyorsunuz · <a href="#/" target="_blank" rel="noopener">panoyu yeni sekmede aç</a></span>
        </div>
      </div>
      {pk && (
        <div className="p-modal" onClick={() => setPk(null)}>
          <div className="p-mbox" onClick={(e) => e.stopPropagation()}>
            <div className="p-h">{pk === 'pal' ? 'Renk paleti seçin' : 'Tasarım seçin'}</div>
            {pk === 'pal' ? (
              <div className="p-themes">{THEMES.map((t, i) => (
                <button key={t[0]} className={(draft.theme || 0) === i ? 'p-on' : ''} onClick={() => { pickTheme(i); setPk(null) }}>
                  <i style={{ background: t[1] }} /><i style={{ background: t[2] }} /><i style={{ background: t[3] }} />{t[0]}
                </button>))}
              </div>
            ) : <>
              {GROUPS.map((g) => {
                const ids = DESIGNS.map((_, i) => i).filter((i) => DESIGN_META[i] && DESIGN_META[i][0] === g)
                return ids.length ? <div key={g}><div className="p-h2">{g}</div>
                  {ids.map((i) => (
                    <button key={i} className={'p-dsg' + ((draft.design || 0) === i ? ' p-on' : '')} onClick={() => { chooseDesign(i); setPk(null) }}>
                      <Mini i={i} /><span><b>{DESIGNS[i][0]}</b><small>{DESIGNS[i][1]}</small></span>
                    </button>))}
                </div> : null
              })}
            </>}
            <button onClick={() => setPk(null)}>Kapat</button>
          </div>
        </div>)}
      {showPv && (
        <div className="p-modal p-big" onClick={() => setShowPv(false)}>
          <div className="p-mbox" onClick={(e) => e.stopPropagation()}>
            <div className="p-h">Yayınlanmadan önce önizleme</div>
            <div className="stg-pv"><Stage preview cfg={draft} /></div>
            <small>{dirty ? 'Henüz yayınlanmamış değişikliklerle böyle görünür.' : 'Şu an yayındaki hâli.'} Acil duyuru ve özel gün efektleri burada gösterilmez; özel günlerin kendi Önizle düğmesi vardır.</small>
            <div className="p-btns">{dirty && <button className="p-pri" onClick={() => { setShowPv(false); publish() }}>Yayınla</button>}<button onClick={() => setShowPv(false)}>Kapat</button></div>
          </div>
        </div>
      )}
      {hg && <div className="p-hg" onClick={() => setHg(false)}><div className="p-hgc">
        {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : <i>{basHarf(uname || user.email)}</i>}
        <small>Hoş geldin</small><b>{uname || user.displayName || user.email}</b>
        {here && schools.length > 1 ? <span>{here.ad}</span> : null}
      </div></div>}
      {tab === 'news' && (() => { const i = draft.mods.findIndex((x) => x.type === 'slides'); const m = draft.mods[i]; return (
        <div className="p-body">
          <p className="p-hint"><Ikon ad="resim" boy={18} />Manşet alanı sabit boyuttadır: <b>{slideFor(draft.design).w} × {slideFor(draft.design).h} piksel</b>. Görselleri bu ölçüde hazırlarsanız tam oturur.</p>
          {m ? <ModEditor key={m.id} m={m} upd={(p) => updMod(i, p)} del={() => delMod(i)} move={(sd) => moveMod(i, sd)} say={setMsg} root={draft} setRoot={set} open setOpen={() => {}} noBack />
            : <div className="p-card p-pad">Manşet haber modülü yok. Ayarlar > Modüller'den "Manşet haber" ekleyin.</div>}
        </div>) })()}
      {tab === 'fsa' && <div className="p-body"><FsaEditor draft={draft} set={set} say={setMsg} /></div>}
      {tab === 'duy' && (
        <div className="p-body">
          <AnnEditor draft={draft} set={set} />
        </div>
      )}
      {tab === 'set' && !sub && (
        <div className="p-body p-ayarlar">
          <p className="p-ayar-grup">Pano ayarları</p>
          <div className="p-ayar-liste">{PANO_AYAR.map(ayarSatir)}</div>
          <p className="p-ayar-grup">Yönetim</p>
          <div className="p-ayar-liste">{YONETIM.map(ayarSatir)}</div>
        </div>
      )}
      {SETT.includes(tab) && !(tab === 'set' && !sub) && !(tab === 'mods' && openId) && <div className="p-sub"><button onClick={() => git('set')}><Ikon ad="geri" boy={16} />Ayarlar</button></div>}
      {view === 'gen' && (
        <div className="p-body">
          <div className="p-fld"><label>Okul adı</label><textarea rows={2} value={draft.name || ''} onChange={(e) => set({ name: e.target.value })} placeholder={'Karahüyük Ali Akkanat\nOrtaokulu'} />
            <small>Enter ile alt satıra geçin: üst satır okul adı büyük, alt satır okul türü daha küçük yazılır.</small></div>
          <div className="p-fld"><label>Okul logosu</label>
            <div className="p-slr">
              {(draft.logoId || draft.logo) ? <><Thumb x={{ src: draft.logo, img: draft.logoId }} /><button onClick={() => { if (draft.logoId) removeImage(draft.logoId).catch(() => {}); set({ logoId: '', logo: '' }) }}>Kaldır</button></>
                : <label className="p-fbtn">+ Logo yükle<input type="file" accept="image/*" hidden onChange={async (e) => {
                  const f = e.target.files[0]; e.target.value = ''
                  if (!f) return
                  try {
                    setMsg('Logo hazırlanıyor…')
                    const src = await shrink(f, 300, 'image/png', 250000, true), id = 'logo' + Date.now().toString(36)
                    await saveImage(id, src)
                    set({ logoId: id, logo: '' })
                    setMsg('Logo yüklendi. Yayınla düğmesine basmayı unutmayın.')
                  } catch (er) { setMsg('Logo yüklenemedi: ' + er.message) }
                }} /></label>}
            </div>
            <small>Başlığın solunda görünür, otomatik küçültülür.</small>
          </div>
          <div className="p-fld"><label>Slogan</label><input value={draft.slogan || ''} onChange={(e) => set({ slogan: e.target.value })} /></div>
          <div className="p-fld"><label>Gece modu</label>
            <select value={draft.nmMode || 'auto'} onChange={(e) => set({ nmMode: e.target.value })}>
              <option value="auto">Otomatik (ders saatlerine göre)</option>
              <option value="day">Her zaman normal</option>
              <option value="night">Her zaman gece modu</option>
            </select>
            <small>Otomatik: ilk dersten önce ve son dersten sonra ekran kararır, yalnızca saat görünür. Acil duyuru ve özel gün "şimdi aç" bunun üstünde görünür.</small>
          </div>
          {(draft.nmMode || 'auto') === 'auto' && (
            <div className="p-pos">
              <div className="p-fld"><label>İlk dersten önce (dk)</label><NumIn value={draft.nmPre ?? 60} onChange={(e) => set({ nmPre: +e.target.value })} /></div>
              <div className="p-fld"><label>Son dersten sonra (dk)</label><NumIn value={draft.nmPost ?? 60} onChange={(e) => set({ nmPost: +e.target.value })} /></div>
              <label className="p-chk"><input type="checkbox" checked={draft.nmWe !== false} onChange={(e) => set({ nmWe: e.target.checked })} /> Hafta sonu gece modu</label>
            </div>
          )}
        </div>
      )}
      {view === 'thm' && (
        <div className="p-body"><div className="p-card p-pad">
          <div className="p-h">Tema ve renkler</div>
          <div className="p-fld"><label>Renk paleti</label>
            <button className="p-pick" onClick={() => setPk('pal')}>
              <span className="p-sw">{[1, 2, 3].map((n) => <i key={n} style={{ background: THEMES[draft.theme || 0][n] }} />)}</span>
              <b>{THEMES[draft.theme || 0][0]}</b><em>Değiştir ›</em>
            </button>
          </div>
          <div className="p-btns"><button onClick={() => { chooseDesign(0); set({ theme: 0 }) }}>Varsayılana dön (Klasik tasarım, Sade palet)</button></div>
          <div className="p-fld"><label>Tasarım</label>
            <button className="p-pick" onClick={() => setPk('dsg')}>
              <span className="p-sw"><Ikon ad="resim" boy={20} /></span><b>{DESIGNS[draft.design || 0][0]}</b><em>Değiştir ›</em>
            </button>
            <small>Tasarım yalnızca görünümü değiştirir, bilgileriniz aynen kalır. İstediğiniz zaman eskisine dönebilirsiniz.</small>
          </div>
        </div></div>
      )}
      {view === 'mods' && (
        <div className="p-body">
          {!openId && <><ModList pre={[{ i: 'duyuru', t: 'Duyurular', s: 'Kayan yazı', go: () => { setTab('duy'); window.scrollTo(0, 0) } }, { i: 'acil', t: 'Acil duyuru', s: 'Tam ekran uyarı', go: () => { setTab('al'); window.scrollTo(0, 0) } }, { i: 'manset', t: 'RSS', s: 'Kayan yazı haberleri', go: () => { setOpenId('news'); window.scrollTo(0, 0) } }]} mods={draft.mods} go={setOpenId} toggle={(i, v) => updMod(i, { active: v })} /></>}
          {openId === 'news' && <RssEditor draft={draft} set={set} back={() => setOpenId(null)} />}
          {draft.mods.map((m, i) => openId === m.id && <ModEditor key={m.id} m={m} upd={(p) => updMod(i, p)} del={() => delMod(i)} move={(s) => moveMod(i, s)} say={setMsg} root={draft} setRoot={set} open={openId === m.id} setOpen={setOpenId} />)}
          {!openId && <div className="p-card p-pad"><div className="p-h">Yeni modül ekle</div>
            <select value="" onChange={(e) => { if (e.target.value) { addMod(e.target.value); window.scrollTo(0, 0) } }}>
              <option value="">Seçin…</option>
              {Object.values(registry).map((R) => <option key={R.type} value={R.type}>{R.label}</option>)}
            </select>
          </div>}
        </div>
      )}
      {view === 'lay' && (
        <div className="p-body">
          {SIDE_DSG[draft.design] && (() => {
            const hasStrip = SIDE_DSG[draft.design].strip
            const stripM = !hasStrip || draft.stripId === 'none' ? null : draft.mods.find((m) => (draft.stripId ? m.id === draft.stripId : m.type === 'quote'))
            const side = draft.mods.filter((m) => m.type !== 'slides' && m.type !== 'clock' && m !== stripM)
            const ord = draft.sideOrder || []
            const list = [...side].sort((a, b) => { const ia = ord.indexOf(a.id), ib = ord.indexOf(b.id); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) })
            const ids = list.map((m) => m.id)
            const mv = (i, d) => { const j = i + d; if (j < 0 || j >= ids.length) return; const a = [...ids]; [a[i], a[j]] = [a[j], a[i]]; set({ sideOrder: a }) }
            const tg = (id, on) => set({ mods: draft.mods.map((m) => (m.id === id ? { ...m, active: on } : m)), sideOrder: ids })
            const pickStrip = (id) => { if (id === 'none') set({ stripId: 'none' }); else set({ stripId: id, mods: draft.mods.map((m) => (m.id === id ? { ...m, active: true } : m)) }) }
            return (
              <div className="p-card p-pad">{hasStrip && <><div className="p-h">Manşet altı şeridi</div>
                <small>Manşetin altındaki boşlukta görünecek modül:</small>
                <select value={stripM ? stripM.id : 'none'} onChange={(e) => pickStrip(e.target.value)}>
                  <option value="none">(Boş bırak)</option>
                  {draft.mods.filter((m) => m.type !== 'slides' && m.type !== 'clock').map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                </select></>}
                <div className="p-h" style={{ marginTop: hasStrip ? 14 : 0 }}>Yan panel modülleri</div>
                <small>İşaretlediğiniz modüller yan panelde yukarıdan aşağıya bu sırayla görünür. Çok modül seçerseniz birbirine sıkışır.</small>
                {list.map((m, i) => (
                  <div key={m.id} className="p-slr" style={{ padding: '6px 0' }}>
                    <label className="p-chk" style={{ flex: 1 }}><input type="checkbox" checked={m.active !== false} onChange={(e) => tg(m.id, e.target.checked)} /> {m.title}</label>
                    <button onClick={() => mv(i, -1)} disabled={i === 0}>▲</button><button onClick={() => mv(i, 1)} disabled={i === list.length - 1}>▼</button>
                  </div>))}
              </div>)
          })()}
          <div className="p-pvwrap">
            <Stage preview cfg={draft}
              edit={SIDE_DSG[draft.design] ? undefined : { sel, onSelect: setSel, onChange: (mods) => set({ mods }) }} />
          </div>
          {SIDE_DSG[draft.design] ? <p className="p-hint">Bu tasarımda yerleşim otomatiktir: yukarıdaki önizleme panoda göründüğü gibidir. Modülleri üstteki kutudan açıp kapatın ve ▲▼ ile sıralayın. Elle sürükleme için başka bir tasarım seçin (Klasik gibi).</p> : <>
          <p className="p-hint">Modülü sürükleyip taşıyın, sağ alt köşedeki turuncu kareden boyutlandırın (boyutlandırdığınız modülün yüksekliği korunur). Bırakınca sütuna oturur{draft.autoFlow === false ? '' : ' ve boşluklar otomatik düzenlenir'}.</p>
          <label className="p-chk"><input type="checkbox" checked={draft.autoFlow !== false} onChange={(e) => set({ autoFlow: e.target.checked })} /> Otomatik yerleşim</label>
          <div className="p-btns">
            <button onClick={() => { const mods = draft.mods.map((m) => { const c = { ...m }; delete c.fixH; return c }); reflow(mods, null, minHOf, wantH); set({ mods }) }}>Hepsini otomatik düzenle</button>
            <button onClick={() => { const mods = draft.mods.map((m) => { const c = { ...m }; delete c.fixH; if (c.type !== 'slides' && c.type !== 'clock') c.showTitle = true; return c }); reflow(mods, null, minHOf, wantH); set({ mods }) }}>Tüm başlıkları göster</button>
          </div>
          {sel && draft.mods.find((m) => m.id === sel) && (
            <div className="p-btns">
              <b>{draft.mods.find((m) => m.id === sel).title}</b>
              <button onClick={() => { const m = draft.mods.find((x) => x.id === sel); set({ mods: draft.mods.map((x) => (x.id === sel ? { ...x, active: !m.active } : x)) }) }}>
                {draft.mods.find((m) => m.id === sel).active ? 'Gizle' : 'Göster'}
              </button>
            </div>
          )}
          </>}
        </div>
      )}
      {view === 'sd' && <SpecialEditor list={draft.sd} set={(sd) => set({ sd })} say={setMsg} cfg={draft} />}
      {view === 'al' && <AlertEditor draft={draft} al={draft.al} set={(al) => set({ al })} />}
      {view === 'usr' && admin && <UsersEditor list={users} schools={schools} cur={CFG_ID} say={setMsg} />}
      {view === 'okl' && admin && <SchoolsEditor schools={schools} say={setMsg} />}
      {view === 'bak' && (
        <div className="p-body">
          <p>Ayarları dosya olarak indirip saklayabilir, gerektiğinde geri yükleyebilirsiniz.</p>
          <div className="p-btns"><button onClick={download}>Yedeği indir</button>
            <label className="p-fbtn">Yedeği yükle<input type="file" accept="application/json" hidden onChange={upload} /></label></div>
          <AutoBackups say={setMsg} onLoad={(c) => { setDraft(c); setMsg('Yedek taslağa yüklendi. Kontrol edin, sonra Yayınla\'ya basın.') }} />
        </div>
      )}
      </main>
      </div>
      {dirty && <div className="p-yayin-cubuk" role="region" aria-label="Yayınlanmamış değişiklik">
        <i /><span><b>Yayınlanmamış değişiklik</b> var</span>
        <button type="button" className="kp-btn" onClick={() => setShowPv(true)}>Önizle</button>
        <button type="button" className="kp-btn kp-btn-birincil" onClick={publish}>Yayınla</button>
      </div>}
      <Bildirim msg={msg} kapat={() => setMsg('')} yukari={dirty} />
    </div>
  )
}
