// Kilit-Pano: uzaktan ekran (v2.82, kilit 1.0.73+). Açık tahtada "Yardım et" (öğretmen izin verir ya da 60 sn reddetmez), kilitli tahtada
// "Arkada bağlan" (tahtada kilit ekranı durur). Tam ekran açılır; geri tuşu kapatır. Mehmet Karadeniz, 2026-2027
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ikon } from '../Ikon.jsx'
import { bitisYazi, gecDestekli, uzakIste, uzakSebep } from '../../tahta/uzakPanel.js'
import { goruntuDestekli, uzakGoruntu } from '../../tahta/uzakGoruntu.js'

const PROGRAMLAR = [['dosyalar', 'Dosyalar'], ['terminal', 'Terminal'], ['ayarlar', 'Ayarlar']]
const TUSLAR = [['enter', 'Enter'], ['sil', 'Sil'], ['tab', 'Tab'], ['esc', 'Esc'], ['sol', '←', 'Sol ok'], ['yukari', '↑', 'Yukarı ok'], ['asagi', '↓', 'Aşağı ok'], ['sag', '→', 'Sağ ok'], ['kopyala', 'Kopyala'], ['yapistir', 'Yapıştır'], ['hepsi', 'Tümünü seç'], ['geri', 'Geri al']]
const KLAVYE = { Enter: 'enter', Backspace: 'sil', Tab: 'tab', Escape: 'esc', ArrowLeft: 'sol', ArrowRight: 'sag', ArrowUp: 'yukari', ArrowDown: 'asagi', Delete: 'delete', Home: 'home', End: 'end' }
const CTRL = { c: 'kopyala', v: 'yapistir', x: 'kes', z: 'geri', a: 'hepsi' }
const HAT = { baglaniyor: 'Bağlanıyor…', bekliyor: 'Tahta bekleniyor…', koptu: 'Bağlantı koptu, yeniden bağlanıyor…', bagli: 'Görüntü bekleniyor…' }

export function UzakSatir({ t, d, b, kasa, say }) {
  const [kip, setKip] = useState(null), sebep = uzakSebep(d, t), kilitli = d.kilitli !== false
  const ac = () => {
    if (sebep || !b) return say(t.ad + ': ' + (sebep || 'bağlı değil'))
    if (!goruntuDestekli()) return say('Bu tarayıcı görüntüyü açamıyor. Chrome ile ya da tarayıcıyı güncelleyip deneyin.')
    setKip(kilitli ? 'arka' : 'ekran')
  }
  return (<>
    <button type="button" className="kp-satir" onClick={ac}><span className="kp-kutu-ik civit"><Ikon ad="tahta" boy={19} /></span>
      <span className="kp-satir-ad"><b>{kilitli ? 'Arkada bağlan' : 'Yardım et'}</b><small>{sebep || (kilitli ? 'Kilit ekranı durur, arkadaki masaüstünü kullanırsınız' : 'Tahtada sorulur, 60 saniyede reddedilmezse bağlanır' + (gecDestekli(d.surum) ? ', isterseniz beklemezsiniz' : ''))}</small></span>
      <span className="kp-ok-ikon"><Ikon ad="sag" boy={18} /></span></button>
    {kip && <UzakEkran gecilir={gecDestekli(d.surum)} t={t} b={b} gizli={kasa.gizli} kip={kip} kapat={() => setKip(null)} />}
  </>)
}

export function UzakEkran({ iste, gecilir, t, b, gizli, kip, kapat }) {
  const alan = useRef(null), tuval = useRef(null), g = useRef(null), girdi = useRef(null), kapatRef = useRef(kapat)
  const [yazi, setYazi] = useState('Tahtaya istek gönderiliyor…'), [bekler, setBekler] = useState(false), [son, setSon] = useState(false), [olcum, setOlcum] = useState(null), [klavye, setKlavye] = useState(false), [sag, setSag] = useState(false), [metin, setMetin] = useState('')
  const kutu = useRef(null), [gizle, setGizle] = useState(false), [yan, setYan] = useState(false), parmakli = useRef(window.matchMedia('(pointer: coarse)').matches).current
  kapatRef.current = kapat
  const gir = (m) => g.current && g.current.girdi(m)
  const bitir = () => history.back()   // geri tuşuyla aynı yol: popstate kapatır

  useEffect(() => {
    let iptal = false, uyanik = null, izinBekler = false
    const uyanikTut = async () => { try { if (document.visibilityState === 'visible') uyanik = await navigator.wakeLock.request('screen') } catch (e) {} }
    const geri = () => { iptal = true; kapatRef.current() }
    history.pushState({ ...history.state, uzak: 1 }, ''); window.addEventListener('popstate', geri)
    document.addEventListener('visibilitychange', uyanikTut); uyanikTut()
    const bitti = (y) => { if (iptal) return; setYazi(y); setBekler(false); setSon(true); if (g.current) { g.current.kapat(); g.current = null } }
    const olay = (o) => {
      if (iptal) return
      if (o.tur === 'hat' && !(o.durum === 'bagli' && izinBekler)) setYazi(HAT[o.durum] || '')
      if (o.tur === 'izin-bekliyor') { izinBekler = true; setBekler(true); setYazi('Tahtada izin bekleniyor. 60 saniye içinde reddedilmezse kendiliğinden bağlanır.') }
      if (o.tur === 'basladi') { izinBekler = false; setBekler(false); setYazi('Görüntü bekleniyor…') }
      if (o.tur === 'goruntu') setYazi('')
      if (o.tur === 'olcum') setOlcum(o)
      if (o.tur === 'sag') setSag(o.acik)
      if (o.tur === 'son') bitti(bitisYazi(o.neden))
    }
    ;(async () => {
      try {
        const oturum = await (iste || uzakIste)({ b, t, gizli, kip, iptal: () => iptal, hazirlaniyor: () => setYazi('İlk kullanım: gerekli programlar tahtaya indiriliyor. Bir dakika kadar sürebilir.') })
        if (!oturum || iptal) return
        setYazi(HAT.baglaniyor)
        let Peer = null
        try { Peer = await import('peerjs').then((m) => m.Peer || m.default) } catch (e) {}
        const x = await uzakGoruntu({ alan: alan.current, tuval: tuval.current, oturum, Peer, olay, ...(window.__uzakAyar || {}) })
        if (iptal) x.kapat(); else g.current = x
      } catch (e) { bitti('Bağlanılamadı: ' + e.message + '.') }
    })()
    return () => { iptal = true; window.removeEventListener('popstate', geri); document.removeEventListener('visibilitychange', uyanikTut); if (uyanik) uyanik.release().catch(() => {}); if (g.current) g.current.kapat(); g.current = null }
  }, [])

  // Yan çevir (v2.85): tam ekran olur, telefonda ekran yan kilitlenir, düğmeler gizlenir. iPhone yan kilide izin vermez: orada
  // yalnız düğmeler gizlenir, telefon elle çevrilir. Geri tuşu önce tam ekrandan çıkarır.
  useEffect(() => {
    const degisti = () => { if (!document.fullscreenElement) { setYan(false); setGizle(false) } }
    document.addEventListener('fullscreenchange', degisti)
    return () => { document.removeEventListener('fullscreenchange', degisti); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  }, [])
  const yanCevir = async () => {
    if (yan) { setYan(false); setGizle(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); return }
    setYan(true); setGizle(true); setKlavye(false)
    try { await kutu.current.requestFullscreen({ navigationUI: 'hide' }); if (parmakli) await screen.orientation.lock('landscape') } catch (e) {}
  }
  const sakli = gizle && !son

  // Bilgisayarda klavye doğrudan tahtaya yazar.
  const tusBasildi = (e) => {
    if (yazi || e.altKey || e.metaKey) return
    const k = e.ctrlKey ? CTRL[e.key.toLowerCase()] : KLAVYE[e.key]
    if (k) { e.preventDefault(); gir({ i: 'tus', k }) } else if (!e.ctrlKey && [...e.key].length === 1) { e.preventDefault(); gir({ i: 'metin', m: e.key }) }
  }
  const sagSec = () => { const y = !sag; setSag(y); if (g.current) g.current.sagTik(y) }
  return createPortal(
    <div ref={kutu} className="kp-ui kp-uzak" role="dialog" aria-modal="true" aria-label={t.ad + ' uzaktan ekran'}>
      {!sakli && <header>
        <div><b>{t.ad}</b><small>{olcum && !yazi ? (olcum.yol === 'dogrudan' ? 'yerel ağ' : 'internet') + ' · ' + (olcum.gecikme ?? '-') + ' ms · işlemci %' + (olcum.cpu ?? '-') : kip === 'arka' ? 'Arka masaüstü' : 'Uzaktan yardım'}</small></div>
        {!son && <><button type="button" aria-pressed={yan} onClick={yanCevir}>{parmakli ? (yan ? 'Dik çevir' : 'Yan çevir') : yan ? 'Küçült' : 'Tam ekran'}</button><button type="button" onClick={() => { setGizle(true); setKlavye(false) }}>Gizle</button></>}
        <button type="button" className="kp-uzak-bitir" onClick={bitir}>{son ? 'Kapat' : 'Bitir'}</button>
      </header>}
      <main ref={alan} tabIndex={0} onKeyDown={tusBasildi} aria-label="Tahtanın ekranı"><canvas ref={tuval} />{yazi && <div className="kp-uzak-durum" role="status"><p>{!son && <i className="kp-don" aria-hidden="true" />}{yazi}</p>{bekler && gecilir && <button type="button" className="kp-uzak-gec" onClick={() => { gir({ i: 'gec' }); setBekler(false); setYazi('Bağlanıyor…') }}>Beklemeden bağlan</button>}</div>}</main>
      {sakli && <button type="button" className="kp-uzak-goster" aria-label="Düğmeleri göster" title="Düğmeleri göster" onClick={() => setGizle(false)}><Ikon ad="ayarlar" boy={20} /></button>}
      {!yazi && !sakli && <section>
        {kip === 'arka' && <div className="kp-uzak-sira">{PROGRAMLAR.map(([k, ad]) => <button type="button" key={k} onClick={() => gir({ i: 'ac', p: k })}>{ad}</button>)}</div>}
        <div className="kp-uzak-sira">
          <button type="button" aria-label="Yukarı kaydır" onClick={() => g.current && g.current.kaydir(-3)}>Yukarı</button><button type="button" aria-label="Aşağı kaydır" onClick={() => g.current && g.current.kaydir(3)}>Aşağı</button>
          <button type="button" aria-pressed={sag} onClick={sagSec}>Sağ tık</button><button type="button" aria-expanded={klavye} onClick={() => { setKlavye(!klavye); if (!klavye) setTimeout(() => girdi.current && girdi.current.focus(), 0) }}>Klavye</button></div>
        {klavye && <>
          <form className="kp-uzak-sira" onSubmit={(e) => { e.preventDefault(); if (metin) gir({ i: 'metin', m: metin }); setMetin('') }}><input ref={girdi} value={metin} onChange={(e) => setMetin(e.target.value)} maxLength={500} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="Tahtaya yazılacak metin" aria-label="Tahtaya yazılacak metin" /><button>Gönder</button></form>
          <div className="kp-uzak-sira kay">{TUSLAR.map(([k, ad, uzun]) => <button type="button" key={k} aria-label={uzun} onClick={() => gir({ i: 'tus', k })}>{ad}</button>)}</div></>}
      </section>}
    </div>, document.body)
}
