// Tahta Kilit yönetimi (yalnızca yönetici). Mehmet Karadeniz, 2026-2027
// Kumanda PeerJS / yedek hat üzerinden gider; Firestore'da yalnızca tahta listesi, ayarlar ve öğretmen başvuruları durur.
// v2.5 "Sade Kurumsal" arayüz: kabuk + Tahtalar burada; ayrıntı, öğretmenler, USB, ayarlar ve kasa kp/ altında.
import { useEffect, useRef, useState } from 'react'
import { listenTahtalar, saveTahtalar, listenTahtaAyar, listenBasvurular } from '../lib/firebase.js'
import { kasaKilitle } from '../tahta/kasa.js'
import { esitlemeler, ekranAyari, kurulumBilgisiCoz } from '../tahta/onay.js'
import { tahtaBaglan } from '../tahta/baglanti.js'
import { iptalBirlesik, kalanYazi, acanYazi } from '../tahta/usb.js'
import { KASA, hatirlaYaz } from './kp/yardim.js'
import { AcDugmesi, Bildirim, Bos, DiyalogSaglayici, SURELER, acmaVerisi, bagli, durumBilgi, kalanSn, onceYazi, useDiyalog } from './kp/ortak.jsx'
import { Kasa } from './kp/Kasa.jsx'
import { TahtaDetay } from './kp/Detay.jsx'
import { Ogretmenler } from './kp/Ogretmenler.jsx'
import { UsbBellekler } from './kp/Usb.jsx'
import { Ayarlar } from './kp/Ayarlar.jsx'
import { Ikon } from './Ikon.jsx'
import './kilitpano.css'

// Tahta bağlantısı (görünmez): her tahta için bağlantıyı tutar, durumu üst bileşene yazar,
// bağlanınca eksik ayarları (ana anahtar, yönetici şifresi, iptaller, süreler, ekran) kendisi eşitler.
// Bağlantının nereden geçtiği: önce yerel ağ (aynı okul ağı), olmazsa internet; ikisi de olmazsa yedek hat.
const yolYazi = (o) => o.yol === 'role' ? (o.neden === 'sunucu' ? 'Yedek hat (bağlantı sunucusuna ulaşılamadı)' : o.neden === 'dogrudan' ? 'Yedek hat (doğrudan bağlantı kurulamadı)' : 'Yedek hat') : o.ag === 'yerel' ? 'Yerel ağ' : o.ag === 'aktarici' ? 'İnternet (aktarıcı)' : 'İnternet'

function TahtaBag({ t, sira, kasa, ayar, schools, kayit, durumYaz }) {
  const esitleniyor = useRef(false), son = useRef({ ayar, kasa }), b = useRef(null)
  son.current = { ayar, kasa }
  const esitle = async (durum) => {
    if (esitleniyor.current || !b.current) return
    const { ayar: a, kasa: k } = son.current
    const okulAdi = (schools.find((x) => x.id === t.okul) || { ad: '' }).ad
    const l = esitlemeler(durum, { ana: k.ana[t.okul], yonetici: a.yonetici, iptal: iptalBirlesik(a, t.okul), sure: a.sure, ekran: ekranAyari(a, t.id, okulAdi) }, t)
    if (!l.length) return
    esitleniyor.current = true
    for (const [komut, veri] of l) { try { await b.current.komut(komut, veri) } catch (e) {} }
    esitleniyor.current = false
  }
  useEffect(() => {
    // Tahtalar sırayla başlar: hepsi aynı anda yanıt verince yedek hattaki panel kutusunda çakışırlar.
    const k = tahtaBaglan(t, { gizli: kasa.gizli, gecikmeMs: Math.min(sira, 30) * 600, olay: (o) => {
      if (o.tur === 'durum') esitle(o.durum)
      durumYaz(t.id, (x) => {
        if (o.tur === 'baglandi') return { ...x, durum: 'bağlı', yol: yolYazi(o), surum: o.surum }
        if (o.tur === 'durum') return { ...x, durum: 'bağlı', kilitli: o.durum.kilitli, surum: o.durum.surum, anaVar: o.durum.anaVar, kalan: o.durum.kalan ?? null, acan: o.durum.acan || null, alindi: Date.now() }
        if (o.tur === 'koptu') return { ...x, durum: 'yeniden bağlanıyor' }
        if (o.tur === 'hata') return { ...x, durum: o.neden === 'imza' ? 'imza tutmuyor!' : 'ulaşılamıyor' }
        return x
      })
    } })
    b.current = k; kayit(t.id, k)
    return () => { k.kapat(); kayit(t.id, null) }
  }, [t.peerId, t.acikAnahtar, kasa.gizli])
  return null
}

// Tablo satırı: dokununca ayrıntı; sağdaki düğme tek dokunuşla kilitler / 40 dk açar (oktan başka süre). Seçim modunda işaret kutusu.
function TahtaSatir({ t, d, adlar, usbler, secim, secili, sec, detay, hizli, aktif }) {
  const db = durumBilgi(d), ks = kalanSn(d)
  const acan = db.tur === 'acik' && d.acan ? acanYazi(d.acan, t.okul, adlar, usbler) : ''
  const mob = db.tur === 'acik' ? 'Açık · ' + kalanYazi(ks) + (acan ? ' · ' + acan : '')
    : (db.tur === 'yok' || db.tur === 'baglaniyor') && d.alindi ? db.ad + ' · son durum ' + onceYazi(d.alindi) : db.ad
  const tikla = () => (secim ? sec(t.id, !secili) : detay(t.id))
  const dur = (e) => e.stopPropagation()
  return (
    <tr className={(secili ? 'secili' : '') + (aktif ? ' aktif' : '')} onClick={tikla}>
      <td className="kp-c-sec" onClick={dur}><label><input type="checkbox" checked={secili} onChange={(e) => sec(t.id, e.target.checked)} aria-label={t.ad + ' tahtasını seç'} /></label></td>
      <td><div className="kp-ad-hucre"><span className={'kp-kutu-ik ' + db.tur}><Ikon ad={db.tur === 'acik' ? 'kilitAcik' : db.tur === 'kilitli' || db.tur === 'bekliyor' ? 'kilit' : 'tahta'} boy={18} /></span>
        <span><button type="button" className="kp-ad-btn" onClick={(e) => { dur(e); tikla() }}>{t.ad}</button><small className={'kp-mob ' + db.tur}>{mob}</small></span></div></td>
      <td className="kp-k"><span className={'kp-durum kp-d-' + db.tur}><i />{db.ad}</span></td>
      <td className="kp-k kp-mono">{db.tur === 'acik' ? kalanYazi(ks).replace(' kaldı', '') : '—'}</td>
      <td className="kp-k kp-k-ek">{acan || <span className="kp-soluk">—</span>}</td>
      <td className="kp-k kp-k-ek kp-soluk">{bagli(d) ? (d.yol || 'İnternet') : (d.alindi ? onceYazi(d.alindi) : '—')}</td>
      <td className="kp-k kp-k-ek kp-mono kp-soluk">{d.surum ? 'v' + d.surum : '—'}</td>
      <td className="kp-c-eylem sag" onClick={dur}>
        {!bagli(d) ? <button type="button" className="kp-btn kp-btn-sade" onClick={() => detay(t.id)}>Ayrıntı</button>
          : db.tur === 'kilitli' ? <AcDugmesi ac={(dk) => hizli(t, 'ac', dk)} />
            : <button type="button" className="kp-btn" onClick={() => hizli(t, 'kilitle')}><Ikon ad="kilit" boy={17} />Kilitle</button>}
      </td>
    </tr>)
}

// Tahta ekleme: kurulumun sonunda çıkan QR okutulur ya da kurulum-bilgi dosyasının içeriği yapıştırılır.
function TahtaEkle({ okul, okulAdi, liste, kaydet, say, kapat }) {
  const dlg = useDiyalog()
  const [metin, setMetin] = useState('')
  const [tara, setTara] = useState(false)
  const ekle = async (m) => {
    const r = kurulumBilgisiCoz(m, okul)
    if (r.hata) return say(r.hata)
    const eski = liste.find((t) => t.id === r.tahta.id)
    if (eski) {
      // Tahta kaldırılıp yeniden kurulduysa anahtarları ve bağlantı adı değişir: eski kayıtla bağlanılamaz.
      if (eski.peerId === r.tahta.peerId && eski.acikAnahtar === r.tahta.acikAnahtar && eski.yardimciAcik === r.tahta.yardimciAcik) return say(eski.ad + ' zaten listede, bilgisi aynı.')
      const ok = await dlg.onay({ baslik: eski.ad + ' güncellensin mi?', metin: 'Bu tahta listede var ama kurulum bilgisi farklı (tahta yeniden kurulmuş). Eski bilgiyle bağlanılamaz; yenisiyle değiştirilsin mi?', tamam: 'Güncelle' })
      if (!ok) return
      kaydet(liste.map((t) => (t.id === eski.id ? { ...t, ...r.tahta, ad: r.tahta.ad || t.ad } : t)))
      setMetin(''); say('✓ ' + r.tahta.ad + ' güncellendi, yeniden bağlanıyor.'); kapat()
      return
    }
    kaydet(liste.concat(r.tahta))
    setMetin(''); say('✓ ' + r.tahta.ad + ' eklendi.'); kapat()
  }
  const dosyaSec = async (e) => {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 20000) return say('Bu dosya kurulum bilgisi değil (çok büyük).')
    ekle(await f.text())
  }
  return (
    <div className="kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) kapat() }}>
      <div className="kp-dlg" role="dialog" aria-modal="true" aria-labelledby="kp-ekle-baslik" onKeyDown={(e) => { if (e.key === 'Escape') kapat() }}>
        <h2 id="kp-ekle-baslik">Tahta ekle</h2>
        <p className="kp-dlg-metin">{okulAdi} okuluna eklenecek. Tahtadaki kurulumun sonunda çıkan QR'ı okutun ya da bellekteki kurulum bilgisi dosyasını seçin. Yeniden kurulan tahtayı da buradan güncelleyin.</p>
        {tara ? <QrOkuyucu kapat={() => setTara(false)} bulundu={(m) => { setTara(false); ekle(m) }} />
          : <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" style={{ width: '100%' }} autoFocus onClick={() => setTara(true)}><Ikon ad="qr" boy={20} />QR okut</button>}
        <label className="kp-btn kp-btn-buyuk" style={{ width: '100%', marginTop: 8, position: 'relative', cursor: 'pointer' }}>
          <Ikon ad="usb" boy={20} />Dosyadan ekle
          <input type="file" accept=".json,application/json,text/plain" onChange={dosyaSec} style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
        </label>
        <details className="kp-gelismis">
          <summary>Kurulum bilgisini yapıştır</summary>
          <p className="kp-ipucu" style={{ margin: '6px 0 8px' }}>Bellekteki <span className="kp-mono">kurulum-bilgi-….json</span> dosyasının içeriği.</p>
          <textarea rows={3} value={metin} onChange={(e) => setMetin(e.target.value)} aria-label="Kurulum bilgisi (JSON)" className="kp-mono" placeholder='{"tahtaId":"…","peerId":"…","acikAnahtar":"…","yardimciAcik":"…","ad":"6-A"}' />
          <div className="kp-eylemler" style={{ marginTop: 8 }}><button type="button" className="kp-btn" onClick={() => ekle(metin)}>Ekle</button></div>
        </details>
        <div className="kp-dlg-alt"><button type="button" className="kp-btn" onClick={kapat}>Kapat</button></div>
      </div>
    </div>)
}

// Kamera ile QR okuma: önce tarayıcının BarcodeDetector'ı (Android Chrome), yoksa jsQR (yalnız gerekince indirilir).
function QrOkuyucu({ bulundu, kapat }) {
  const video = useRef(null)
  const [not, setNot] = useState('Kamera açılıyor…')
  useEffect(() => {
    let akis = null, dur = false
    ;(async () => {
      // Kurulum QR'ı yoğundur: düşük çözünürlükte (varsayılan 640×480) modüller seçilmez, yüksek iste.
      const iste = (v) => navigator.mediaDevices.getUserMedia({ video: v, audio: false })
      try { akis = await iste({ facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, focusMode: 'continuous' }) }
      catch (e) { try { akis = await iste({ facingMode: 'environment' }) } catch (e2) { setNot('Kamera açılamadı. İzin verin ya da kurulum bilgisini yapıştırın.'); return } }
      if (dur) { akis.getTracks().forEach((t) => t.stop()); return }
      const v = video.current; v.srcObject = akis; await v.play().catch(() => {})
      setNot('QR\'ı çerçeveye getirin')
      let bul
      if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).indexOf('qr_code') >= 0) {
        const d = new window.BarcodeDetector({ formats: ['qr_code'] })
        bul = async () => { const r = await d.detect(v); return r[0] && r[0].rawValue }
      } else {
        const jsQR = (await import('jsqr')).default, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })
        // Sırayla tam kare ve ortadaki kare (QR çerçevenin ortasındaysa daha çok piksel düşer); en çok 1000 px.
        let sira = 0
        bul = async () => {
          if (!v.videoWidth) return null
          const W = v.videoWidth, H = v.videoHeight, kenar = Math.min(W, H) * 0.7
          const [sx, sy, sw, sh] = sira++ % 2 ? [(W - kenar) / 2, (H - kenar) / 2, kenar, kenar] : [0, 0, W, H]
          const o = Math.min(1, 1000 / Math.max(sw, sh)); c.width = Math.round(sw * o); c.height = Math.round(sh * o)
          x.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height)
          const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' })
          return r && r.data
        }
      }
      while (!dur) {
        let m = null
        try { m = await bul() } catch (e) {}
        if (m && m.indexOf('tahta-kurulum') >= 0) { dur = true; bulundu(m); return }
        if (m) setNot('Bu bir tahta kurulum QR\'ı değil')
        await new Promise((r) => setTimeout(r, 250))
      }
    })()
    return () => { dur = true; if (akis) akis.getTracks().forEach((t) => t.stop()) }
  }, [])
  return (
    <div className="kp-qr">
      <video ref={video} playsInline muted />
      <small className="kp-soluk" aria-live="polite">{not}</small>
      <div><button type="button" className="kp-btn" onClick={kapat}>Kamerayı kapat</button></div>
    </div>)
}

const SEKMELER = [['tahta', 'tahta', 'Tahtalar'], ['ogretmen', 'kisiler', 'Öğretmenler'], ['usb', 'usb', 'USB'], ['ayar', 'ayar', 'Ayarlar']]
const FILTRELER = [['tumu', 'Tümü'], ['acik', 'Açık'], ['kilitli', 'Kilitli'], ['yok', 'Bağlantı yok']]
const filtreUyar = (f, tur) => f === 'tumu' || (f === 'acik' ? tur === 'acik' : f === 'kilitli' ? (tur === 'kilitli' || tur === 'bekliyor') : (tur === 'yok' || tur === 'baglaniyor'))

function Uygulama({ schools, say, msg, surum, dark, temaDegistir, paylas, panoyaGec, cikis }) {
  const dlg = useDiyalog()
  const [kasa, setKasaDurum] = useState(null), parola = useRef('')
  const [liste, setListe] = useState(null), [ayar, setAyar] = useState({}), [basvurular, setBasvurular] = useState([])
  const [okul, setOkul] = useState((schools[0] && schools[0].id) || 'pano')
  const baglar = useRef({})
  const [secili, setSecili] = useState({}), [secim, setSecim] = useState(false), [filtre, setFiltre] = useState('tumu'), [ekle, setEkle] = useState(false)
  const [sekme, setSekme] = useState('tahta'), [detayId, setDetayId] = useState(null), [durumlar, setDurumlar] = useState({}), [, setTik] = useState(0), [yenileTur, setYenileTur] = useState(0)
  useEffect(() => listenTahtalar(setListe, (e) => say('Tahta listesi okunamadı: ' + e)), [])
  useEffect(() => listenTahtaAyar(setAyar, (e) => say('Ayarlar okunamadı: ' + e)), [])
  useEffect(() => listenBasvurular(setBasvurular, (e) => say('Başvurular okunamadı: ' + e)), [])
  useEffect(() => { const z = setInterval(() => setTik((x) => x + 1), 10000); return () => clearInterval(z) }, [])
  // Sekmeye dönünce ya da internet gelince bağlı olmayan tahtalar beklemeden yeniden denenir.
  useEffect(() => {
    const dene = () => { if (document.visibilityState === 'visible') Object.values(baglar.current).forEach((b) => b.yenidenDene()) }
    document.addEventListener('visibilitychange', dene); window.addEventListener('online', dene)
    return () => { document.removeEventListener('visibilitychange', dene); window.removeEventListener('online', dene) }
  }, [])

  const ust = (
    <header className="kp-bas">
      <div className="kp-marka"><b>Kilit-Pano</b><small>{surum}</small></div>
      <button type="button" className="kp-ikonbtn" onClick={temaDegistir} aria-label={dark ? 'Gündüz moduna geç' : 'Gece moduna geç'} title={dark ? 'Gündüz modu' : 'Gece modu'}><Ikon ad={dark ? 'gunes' : 'ay'} boy={20} /></button>
      <button type="button" className="kp-ikonbtn" onClick={paylas} aria-label="Uygulamayı paylaş" title="Paylaş"><Ikon ad="paylas" boy={20} /></button>
      <button type="button" className="kp-ikonbtn kp-yalniz-ikon" onClick={panoyaGec} aria-label="Pano paneline geç" title="Pano paneline geç"><Ikon ad="tv" boy={20} /></button>
      <button type="button" className="kp-btn kp-btn-sade kp-etiketli" onClick={panoyaGec}><Ikon ad="tv" boy={18} />Pano</button>
      <button type="button" className="kp-ikonbtn" onClick={cikis} aria-label="Çıkış yap" title="Çıkış"><Ikon ad="cikis" boy={20} /></button>
    </header>)
  const bildirim = <Bildirim msg={msg} kapat={() => say('')} />
  if (!kasa) return <>{ust}<main className="kp-govde"><Kasa onAc={(k, p) => { parola.current = p; setKasaDurum(k) }} say={say} ayar={ayar} /></main>{bildirim}</>

  const kasaKaydet = async (k) => { localStorage.setItem(KASA, await kasaKilitle(JSON.stringify(k), parola.current)); setKasaDurum(k) }
  const tumu = liste || [], buOkul = tumu.filter((t) => t.okul === okul)
  const okulAdi = (schools.find((s) => s.id === okul) || { ad: okul }).ad
  const adlar = {}
  basvurular.forEach((b) => { if (b.no) adlar[b.okul + ':' + b.no] = b.ad })
  const bekleyenSayi = basvurular.filter((b) => b.okul === okul && b.durum === 'bekliyor').length
  const kayit = (id, k) => { if (k) baglar.current[id] = k; else delete baglar.current[id] }
  const durumYaz = (id, f) => setDurumlar((x) => ({ ...x, [id]: f(x[id] || { durum: 'bağlanıyor' }) }))
  const dur = (id) => durumlar[id] || { durum: 'bağlanıyor' }
  const kaydet = (yeni) => saveTahtalar(yeni).then(() => say('Kaydedildi ✓')).catch((e) => say('Kaydedilemedi: ' + (e.code || e.message)))
  const secililer = buOkul.filter((t) => secili[t.id])
  const herkese = async (adi, veri, hedef = buOkul) => {
    const r = await Promise.all(hedef.map((t) => (baglar.current[t.id] ? baglar.current[t.id].komut(adi, veri).then((x) => x.ok, () => false) : false)))
    say(r.filter(Boolean).length + ' / ' + hedef.length + ' tahtada tamam')
  }
  const hizli = (t, adi, dk) => {
    const k = baglar.current[t.id]
    if (!k) return say(t.ad + ': bağlı değil')
    k.komut(adi, adi === 'ac' ? acmaVerisi(dk) : {}).then((r) => say(t.ad + ': ' + (r.ok ? (adi === 'ac' ? 'açıldı' : 'kilitlendi') + ' ✓' : 'olmadı')), (e) => say(t.ad + ': ' + e.message))
  }
  // Hepsini aç: süre ve onay tek pencerede (kilitlemek güvenli yön olduğu için onaysız).
  const hepsiniAc = async (hedef) => {
    const dk = await dlg.sec({ baslik: hedef.length + ' tahta açılsın mı?', metin: okulAdi + ' okulundaki ' + (hedef === buOkul ? 'bütün tahtalar' : 'seçili tahtalar') + ' açılacak.', etiket: 'Açık kalma süresi', tamam: 'Aç', deger: SURELER[0][0],
      secenekler: SURELER.map(([d, a]) => ({ deger: d, ad: a, alt: d ? undefined : 'Elle kilitlenene kadar açık kalır' })) })
    if (dk !== null) herkese('ac', acmaVerisi(dk), hedef)
  }
  const sec = (id, v) => setSecili((x) => ({ ...x, [id]: v }))
  const detay = detayId && tumu.find((t) => t.id === detayId)
  const detayAc = (id) => { setDetayId(id); if (window.innerWidth < 1200) window.scrollTo(0, 0) }
  const sekmeSec = (k) => { setSekme(k); setDetayId(null); setSecim(false); setSecili({}); window.scrollTo(0, 0) }
  const sekmeTus = (e) => {
    const i = SEKMELER.findIndex((s) => s[0] === sekme), y = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!y) return
    e.preventDefault()
    const k = SEKMELER[(i + y + SEKMELER.length) % SEKMELER.length][0]
    sekmeSec(k)
    const d = e.currentTarget.querySelector('[data-sekme="' + k + '"]'); if (d) d.focus()
  }
  const turler = buOkul.map((t) => durumBilgi(dur(t.id)).tur)
  const sayi = (f) => turler.filter((x) => filtreUyar(f, x)).length
  const gorunen = buOkul.filter((t, i) => filtreUyar(filtre, turler[i]))
  const hepsiSecili = gorunen.length > 0 && gorunen.every((t) => secili[t.id])

  return (
    <>
      {ust}
      {tumu.map((t, i) => <TahtaBag key={t.id + ':' + yenileTur} t={t} sira={i} kasa={kasa} ayar={ayar} schools={schools} kayit={kayit} durumYaz={durumYaz} />)}
      <div className="kp-cerceve">
        <nav className="kp-nav" role="tablist" aria-label="Kilit-Pano bölümleri" onKeyDown={sekmeTus}>
          {SEKMELER.map(([k, i, l]) => (
            <button type="button" key={k} role="tab" data-sekme={k} aria-selected={sekme === k} tabIndex={sekme === k ? 0 : -1} onClick={() => sekmeSec(k)}>
              <Ikon ad={i} boy={22} /><span>{l}</span>
              {k === 'ogretmen' && bekleyenSayi ? <span className="kp-rozet" aria-label={bekleyenSayi + ' onay bekliyor'}>{bekleyenSayi}</span> : null}
            </button>))}
        </nav>
        <main className={'kp-govde' + (secililer.length && sekme === 'tahta' ? ' cubuklu' : '')} role="tabpanel">
          <div className="kp-okul-satir">
            <span className="kp-kutu-ik"><Ikon ad="okul" boy={22} /></span>
            <div className="kp-okul-yz">
            {schools.length > 1
              ? <select className="kp-okul" aria-label="Okul" value={okul} onChange={(e) => { setOkul(e.target.value); setSecili({}); setDetayId(null) }}>{schools.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}</select>
              : <h1 className="kp-okul">{okulAdi}</h1>}
            <small>{buOkul.length} tahta · {basvurular.filter((b) => b.okul === okul && b.durum === 'onayli').length} öğretmen</small>
            </div>
          </div>

          {sekme === 'tahta' && <div className={'kp-ikili' + (detay ? ' detayli' : '')}>
            <div className="kp-liste-alani">
              {liste === null ? (
                <div className="kp-tablo-kap"><table className="kp-tablo kp-iskelet" aria-label="Tahtalar yükleniyor"><tbody>
                  {[0, 1, 2].map((i) => <tr key={i}><td style={{ height: 52 }}><span style={{ width: 80 }} /></td><td><span style={{ width: '60%' }} /></td></tr>)}</tbody></table></div>
              ) : !buOkul.length ? (
                <Bos baslik="Bu okulda tahta yok" metin="Tahtadaki kurulumun sonunda çıkan QR'ı okutarak ekleyin.">
                  <button type="button" className="kp-btn kp-btn-birincil" onClick={() => setEkle(true)}><Ikon ad="arti" boy={18} />Tahta ekle</button></Bos>
              ) : <>
                <div className="kp-serit" role="group" aria-label="Duruma göre süz">
                  {FILTRELER.map(([f, ad]) => <button type="button" key={f} aria-pressed={filtre === f} className={'f-' + f + (f === 'yok' && sayi('yok') ? ' uyari' : '')} onClick={() => setFiltre(f)}><b>{sayi(f)}</b><small>{ad}</small></button>)}
                </div>
                <div className="kp-arac">
                  <button type="button" className="kp-btn kp-yalniz-mobil" aria-pressed={secim} onClick={() => { setSecim(!secim); setSecili({}) }}><Ikon ad="kutu" boy={18} />{secim ? 'Bitir' : 'Seç'}</button>
                  <span className="kp-bosluk" />
                  <button type="button" className="kp-btn" title="Bağlantıları yenile" onClick={() => { setDurumlar({}); setYenileTur((x) => x + 1) }}><Ikon ad="yenile" boy={18} />Yenile</button>
                  <button type="button" className="kp-btn" onClick={() => herkese('kilitle')}><Ikon ad="kilit" boy={18} />Hepsini kilitle</button>
                  <button type="button" className="kp-btn" onClick={() => hepsiniAc(buOkul)}><Ikon ad="kilitAcik" boy={18} />Hepsini aç</button>
                </div>
                <div className="kp-tablo-kap">
                  <table className={'kp-tablo kp-tahta-tablo' + (secim ? ' secimde' : '')}>
                    <thead><tr>
                      <th className="kp-c-sec"><label><input type="checkbox" checked={hepsiSecili} aria-label="Görünen tahtaların hepsini seç" onChange={(e) => setSecili((x) => { const y = { ...x }; gorunen.forEach((t) => { y[t.id] = e.target.checked }); return y })} /></label></th>
                      <th>Tahta</th><th className="kp-k">Durum</th><th className="kp-k">Kalan</th><th className="kp-k kp-k-ek">Açan</th><th className="kp-k kp-k-ek">Bağlantı</th><th className="kp-k kp-k-ek">Sürüm</th><th className="sag">İşlem</th>
                    </tr></thead>
                    <tbody>
                      {gorunen.map((t) => <TahtaSatir key={t.id} t={t} d={dur(t.id)} adlar={adlar} usbler={ayar.usbler} secim={secim} secili={!!secili[t.id]} sec={sec} detay={detayAc} hizli={hizli} aktif={detayId === t.id} />)}
                      {!gorunen.length && <tr><td colSpan={8} className="kp-soluk" style={{ padding: 20 }}>Bu filtrede tahta yok.</td></tr>}
                    </tbody>
                  </table>
                </div>
                {!!secililer.length && (
                  <div className="kp-secim-cubuk" role="region" aria-label="Seçili tahtalar için işlemler">
                    <b>{secililer.length} seçili</b>
                    <button type="button" className="kp-btn" onClick={() => herkese('kilitle', {}, secililer)}><Ikon ad="kilit" boy={17} />Kilitle</button>
                    <AcDugmesi birincil ac={(dk) => herkese('ac', acmaVerisi(dk), secililer)} />
                    <button type="button" className="kp-btn kp-btn-sade" onClick={() => { setSecili({}); setSecim(false) }}>Temizle</button>
                  </div>)}
                <div style={{ marginTop: 12 }}><button type="button" className="kp-btn kp-btn-sade" onClick={() => setEkle(true)}><Ikon ad="arti" boy={18} />Tahta ekle</button></div>
              </>}
            </div>
            {detay && <TahtaDetay key={detay.id} t={detay} d={dur(detay.id)} b={baglar.current[detay.id]} kasa={kasa} ayar={ayar} adlar={adlar} schools={schools} say={say}
              geri={() => setDetayId(null)} sil={(id) => kaydet(tumu.filter((x) => x.id !== id))} durumYaz={durumYaz} />}
          </div>}
          {sekme === 'ogretmen' && <Ogretmenler okul={okul} kasa={kasa} kasaKaydet={kasaKaydet} basvurular={basvurular} say={say} />}
          {sekme === 'usb' && <UsbBellekler gizli={kasa.gizli} okul={okul} schools={schools} ayar={ayar} say={say} />}
          {sekme === 'ayar' && <Ayarlar ayar={ayar} kasa={kasa} kasaKaydet={kasaKaydet} schools={schools} say={say} kilitle={() => { hatirlaYaz(''); setKasaDurum(null) }} />}
        </main>
      </div>
      {ekle && <TahtaEkle okul={okul} okulAdi={okulAdi} liste={tumu} kaydet={kaydet} say={say} kapat={() => setEkle(false)} />}
      <Bildirim msg={msg} kapat={() => say('')} yukari={!!secililer.length && sekme === 'tahta'} />
    </>)
}

export function TahtalarEditor(p) {
  return <div className="kp-app"><DiyalogSaglayici><Uygulama {...p} /></DiyalogSaglayici></div>
}
