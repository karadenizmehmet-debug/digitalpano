// Tahta Kilit yönetimi (yalnızca yönetici). Mehmet Karadeniz, 2026-2027
// Kumanda PeerJS / yedek hat üzerinden gider; Firestore'da yalnızca tahta listesi, ayarlar ve öğretmen başvuruları durur.
import { useEffect, useRef, useState } from 'react'
import { listenTahtalar, saveTahtalar, listenTahtaAyar, tahtaAyarIslem, listenBasvurular, basvuruGuncelle, basvuruOlustur, davetYaz, davetSil, listenDavetler } from '../lib/firebase.js'
import { kasaAc, kasaKilitle, gizliGecerli } from '../tahta/kasa.js'
import { kasaCoz, onayPaketi, sonrakiNo, esitlemeler, anaParmak, acikAnahtar, ekranAyari, kurulumBilgisiCoz } from '../tahta/onay.js'
import { davetOlustur } from '../tahta/davet.js'
import QRCode from 'qrcode'
import { tahtaBaglan } from '../tahta/baglanti.js'
import { anahtarUret } from '../tahta/imza.js'
import { jetonMetni, usbJetonYap, iptalBirlesik, manifestoYap, kalanYazi, acanYazi } from '../tahta/usb.js'
import { sifreOzeti, parmakIzi } from '../tahta/ogretmen.js'

const KASA = 'tk-anahtar'
// "Beni hatırla": kasa parolası bu cihazın tarayıcısında saklanır, panel anahtarı her girişte kendiliğinden açılır.
// Cihazı ele geçiren tahtalara komut gönderebilir; yalnız kişisel cihazda işaretlenmeli. "Panel anahtarını kilitle" unutturur.
const HATIRLA = 'tk-hatirla'
const hatirlaOku = () => { try { return localStorage.getItem(HATIRLA) || '' } catch (e) { return '' } }
const hatirlaYaz = (p) => { try { if (p) localStorage.setItem(HATIRLA, p); else localStorage.removeItem(HATIRLA) } catch (e) {} }
const kasaOku = () => { try { return localStorage.getItem(KASA) } catch (e) { return null } }
const indir = (ad, metin) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([metin], { type: 'application/json' })); a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
const rastgele = (n) => crypto.getRandomValues(new Uint8Array(n))
const tarih = (t) => new Date(t).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })
const SURELER = [[40, '40 dk'], [60, '1 saat'], [120, '2 saat'], [0, 'Süresiz']]
const YOL = { 'qr-internet': 'QR (internet)', 'qr-kod': 'QR kodu', yonetici: 'Yönetici şifresi', usb: 'USB', panel: 'Panel' }

// USB bellek kayıtları (ayarlar.usbler): belge numarası panelde verilir, jetona imzalanır; tahtalara yalnız iptaller gider.
async function usbKaydiAc({ ad, okul, seri, yol }) {
  let no = 0
  await tahtaAyarIslem((a) => {
    no = (a.sonUsbNo || 0) + 1
    return { ...a, sonUsbNo: no, usbler: { ...(a.usbler || {}), [no]: { ad, okul, seri, yol, zaman: Date.now(), iptal: false } } }
  })
  return no
}
const usbKaydiSil = (no) => tahtaAyarIslem((a) => { const u = { ...(a.usbler || {}) }; delete u[no]; return { ...a, usbler: u } })
function usbSor(schools, okul) {
  const ad = (prompt('Bellek kimin? (ör. Ayşe Yılmaz)') || '').trim().slice(0, 60)
  if (!ad) return null
  const okulAdi = (schools.find((s) => s.id === okul) || { ad: okul }).ad
  return { ad, okul: confirm('Bellek bütün okullardaki tahtaları açsın mı?\n\nTamam: bütün okullar\nİptal: yalnız ' + okulAdi) ? '*' : okul }
}

// 1) Anahtar kasası: bu cihazda parolayla şifreli { gizli, ana: { okul: anaAnahtar } }
// Panelin açık anahtarı ayarlarda tutulur: ikinci bir cihazda farklı anahtar oluşturulmasın, yanlış yedek aktarılmasın.
function Kasa({ onAc, say, ayar }) {
  const [var_, setVar] = useState(!!kasaOku())
  const [p1, setP1] = useState(''), [p2, setP2] = useState(''), [dosya, setDosya] = useState('')
  const [yeni, setYeni] = useState(false), [hatirla, setHatirla] = useState(true)
  const acildi = (k, p) => { hatirlaYaz(hatirla ? p : ''); onAc(k, p) }
  // Hatırlanan parolayla kendiliğinden aç
  useEffect(() => {
    const p = hatirlaOku()
    if (!p || !kasaOku()) return
    kasaAc(kasaOku(), p).then((m) => onAc(kasaCoz(m), p), () => hatirlaYaz(''))
  }, [])
  const hatirlaKutu = <label className="p-chk"><input type="checkbox" checked={hatirla} onChange={(e) => setHatirla(e.target.checked)} /> Beni hatırla (bu cihazda parola bir daha sorulmaz)</label>
  const parolaUygun = () => { if (p1.length < 6 || p1 !== p2) { say('Parola en az 6 karakter olmalı ve iki kez aynı yazılmalı.'); return false } return true }
  const olustur = async () => {
    if (!parolaUygun()) return
    if (ayar.panelAcik) return say('Bu panelin anahtarı daha önce başka bir cihazda oluşturulmuş. O cihazdan "Anahtar yedeği"ni indirip burada "Yedekten aktar" ile yükleyin.')
    if (!confirm('Yeni panel anahtarı oluşturulacak ve hemen bir yedek dosyası inecek. Yedeği güvenli bir yerde saklayın: kaybolursa tahtalara komut gönderemezsiniz. Devam?')) return
    try {
      const k = { gizli: anahtarUret().gizli, ana: {} }
      await tahtaAyarIslem((a) => { if (a.panelAcik) throw new Error('Bu arada başka bir cihazda anahtar oluşturulmuş.'); return { ...a, panelAcik: acikAnahtar(k.gizli) } })
      localStorage.setItem(KASA, await kasaKilitle(JSON.stringify(k), p1))
      indir('tahta-kilit-anahtar-yedegi.json', JSON.stringify(k))
      setVar(true); acildi(k, p1)
    } catch (e) { say('Oluşturulamadı: ' + (e.code || e.message)) }
  }
  const ac = async () => { try { acildi(kasaCoz(await kasaAc(kasaOku(), p1)), p1) } catch (e) { say(e.message === 'parola' ? 'Parola yanlış.' : 'Kasa okunamadı.') } }
  const kur = async () => {
    let k
    try { k = kasaCoz(dosya) } catch (e) { return say('Dosya okunamadı.') }
    if (!gizliGecerli(k.gizli)) return say('Bu dosya panel.gizli ya da anahtar yedeği değil.')
    if (ayar.panelAcik && ayar.panelAcik !== acikAnahtar(k.gizli)) return say('Bu yedek bu panelin anahtarı değil. Doğru yedek dosyasını seçin.')
    if (!parolaUygun()) return
    try {
      if (!ayar.panelAcik) await tahtaAyarIslem((a) => (a.panelAcik ? a : { ...a, panelAcik: acikAnahtar(k.gizli) }))
      localStorage.setItem(KASA, await kasaKilitle(JSON.stringify(k), p1)); setVar(true); acildi(k, p1)
    } catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  if (var_) return (
    <div className="p-card p-pad">
      <div className="p-h">🔐 Panel anahtarı</div>
      <div className="p-fld"><label>Parola</label><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ac()} autoFocus /></div>
      {hatirlaKutu}
      <div className="p-btns"><button className="p-pri" onClick={ac}>Aç</button>
        <button className="p-danger" onClick={() => { if (confirm('Anahtar bu cihazdan silinsin mi? Yedeğiniz yoksa tahtalara bir daha komut gönderemezsiniz.')) { localStorage.removeItem(KASA); hatirlaYaz(''); setVar(false) } }}>Bu cihazdan sil</button></div>
    </div>)
  const ilk = !ayar.panelAcik
  return (
    <div className="p-card p-pad">
      <div className="p-h">🔐 Panel anahtarı</div>
      <div className="p-chips">
        <button className={yeni ? 'p-on' : ''} onClick={() => setYeni(true)}>Yeni anahtar oluştur</button>
        <button className={!yeni ? 'p-on' : ''} onClick={() => setYeni(false)}>Yedekten aktar</button>
      </div>
      {yeni
        ? <p className="p-hint">{ilk ? 'İlk kurulum: anahtar bu cihazda oluşturulur, bir yedek dosyası iner. Diğer cihazlarınıza bu yedekle aktarırsınız.' : 'Bu panelin anahtarı zaten var. Yeni anahtar oluşturmak yerine "Yedekten aktar"ı kullanın.'}</p>
        : <>
          <p className="p-hint">Panelden indirdiğiniz <b>anahtar yedeğini</b> (ya da <b>panel.gizli</b>) seçin. Anahtar bu cihazda parolayla şifreli durur, internete gönderilmez.</p>
          <div className="p-fld"><label>Dosya</label><input type="file" onChange={(e) => e.target.files[0] && e.target.files[0].text().then(setDosya)} /></div>
        </>}
      <div className="p-fld"><label>Bu cihaz için parola</label><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} /></div>
      <div className="p-fld"><label>Parola (tekrar)</label><input type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
      {hatirlaKutu}
      <div className="p-btns">{yeni ? <button className="p-pri" disabled={!ilk} onClick={olustur}>Oluştur, yedeği indir</button> : <button className="p-pri" onClick={kur}>Kaydet ve aç</button>}</div>
    </div>)
}

// 2) Tahta bağlantısı (görünmez): her tahta için bağlantıyı tutar, durumu üst bileşene yazar,
// bağlanınca eksik ayarları (ana anahtar, yönetici şifresi, iptaller, süreler, ekran) kendisi eşitler.
function TahtaBag({ t, kasa, ayar, schools, kayit, durumYaz }) {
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
    const k = tahtaBaglan(t, { gizli: kasa.gizli, olay: (o) => {
      if (o.tur === 'durum') esitle(o.durum)
      durumYaz(t.id, (x) => {
        if (o.tur === 'baglandi') return { ...x, durum: 'bağlı', yol: o.yol === 'role' ? 'yedek hat' : 'doğrudan', surum: o.surum }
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

// Son durumdan bu yana geçen süre düşülür (durum 15–30 sn'de bir gelir).
const kalanSn = (d) => (d.kalan === null || d.kalan === undefined ? null : Math.max(0, d.kalan - Math.floor((Date.now() - (d.alindi || Date.now())) / 1000)))
const bagli = (d) => d.durum === 'bağlı'

// Liste satırı: dokununca detay, sağdaki düğme tek dokunuşla kilitler/açar. Seçim modunda işaret kutusu.
function TahtaSatir({ t, d, adlar, usbler, secim, secili, sec, detay, hizli }) {
  const alt = !bagli(d) ? d.durum : d.kilitli ? 'Kilitli' : kalanYazi(kalanSn(d)) + (d.acan ? ' · ' + acanYazi(d.acan, t.okul, adlar, usbler) : '')
  const renk = bagli(d) ? '#2f9e44' : /bağlanıyor/.test(d.durum) ? '#f59f00' : '#e03131'
  return (
    <div className="kp-satir" onClick={() => (secim ? sec(t.id, !secili) : detay(t.id))}>
      {secim && <input type="checkbox" checked={secili} readOnly />}
      <span className="kp-nokta" style={{ background: renk }} />
      <span className="kp-ad"><b>{t.ad}</b><small>{alt}</small></span>
      {!secim && <button className={'kp-kilit' + (bagli(d) && d.kilitli === false ? ' acik' : '')} disabled={!bagli(d)} aria-label={d.kilitli ? 'Aç' : 'Kilitle'}
        onClick={(e) => { e.stopPropagation(); hizli(t, d.kilitli ? 'ac' : 'kilitle') }}>{!bagli(d) ? '⋯' : d.kilitli ? '🔒' : '🔓'}</button>}
    </div>)
}

// Tahta detayı: bütün işlemler tek sayfada, uygulama gibi.
function TahtaDetay({ t, d, b, kasa, ayar, adlar, schools, say, geri, sil, acmaSure, setAcmaSure, durumYaz }) {
  const [kayitlar, setKayitlar] = useState(null), [guncelAcik, setGuncelAcik] = useState(false), paket = useRef({})
  const kom = async (adi, veri, onay) => {
    if (onay && !confirm(onay)) return
    if (!b) return say(t.ad + ': bağlı değil')
    try { const r = await b.komut(adi, veri); say(t.ad + ': ' + (r.ok ? 'tamam ✓' : 'olmadı')) } catch (e) { say(t.ad + ': ' + e.message) }
  }
  const acmaVeri = acmaSure ? { sureDk: acmaSure } : {}
  const mesaj = () => { const m = prompt('Tahtada gösterilecek mesaj:'); if (m) kom('mesaj', { metin: m.slice(0, 500), sn: 15 }) }
  const kayitGetir = async () => {
    if (kayitlar) return setKayitlar(null)
    try { const r = await b.komut('kayitlar'); setKayitlar(r.ok && r.veri ? r.veri.kayitlar.slice().reverse() : []) } catch (e) { say(t.ad + ': ' + e.message) }
  }
  // Manifesto panelde imzalanır: yalnız paket seçilir, sürüm dosya adından (tahta-kilit-1.2.3.tar.gz) okunur.
  const guncelle = async () => {
    const { tar } = paket.current
    if (!tar) return say('Önce paketi (.tar.gz) seçin.')
    const m = /(\d+\.\d+\.\d+)\.tar\.gz$/.exec(tar.name)
    const surum = m ? m[1] : (prompt('Paketin sürümü (ör. 1.2.3):') || '').trim()
    if (!/^\d+\.\d+\.\d+$/.test(surum)) return say('Sürüm X.Y.Z olmalı.')
    if (!confirm(t.ad + ' tahtasına v' + surum + ' gönderilsin mi?')) return
    try {
      const buf = await tar.arrayBuffer()
      const r = await b.guncellemeGonder(buf, await manifestoYap(buf, surum, kasa.gizli), (o) => durumYaz(t.id, (x) => ({ ...x, ilerleme: Math.round(o * 100) })))
      say(t.ad + ': güncelleme ' + (r.ok ? 'kuruldu, tahta yeniden başlayınca denenecek ✓' : 'reddedildi'))
    } catch (e) { say(t.ad + ': güncelleme gitmedi (' + e.message + ')') }
    durumYaz(t.id, (x) => ({ ...x, ilerleme: null }))
  }
  // Belleği bu tahtaya takın: tahta serisini okur, panel jetonu imzalar, tahta üç yere yazar.
  const usbTanit = async () => {
    if (!b) return say(t.ad + ': bağlı değil')
    try {
      const r = await b.komut('usb-bilgi')
      const l = (r.ok && r.veri && r.veri.aygitlar) || []
      if (!l.length) return say(t.ad + ': takılı USB bellek bulunamadı.')
      let a = l[0]
      if (l.length > 1) {
        const i = Number(prompt('Birden çok bellek takılı. Hangisi?\n' + l.map((x, j) => (j + 1) + ') ' + x.baglanti.split('/').pop() + (x.seri ? ' · seri ' + x.seri : ' · serisiz')).join('\n'), '1')) - 1
        a = l[i]
        if (!a) return
        if (!a.seri) return say('Birden çok bellek takılıyken serisiz bellek tanıtılamaz. Yalnız onu takın.')
      }
      if (!a.seri && !confirm('Bu bellek seri numarası vermiyor: kopyalanırsa kopyası da açar. Kaybolursa listeden iptal edersiniz. Devam?')) return
      const s = usbSor(schools, t.okul)
      if (!s) return
      const no = await usbKaydiAc({ ad: s.ad, okul: s.okul, seri: a.seri, yol: 'tahta' })
      const y = await b.komut('usb-tanit', { jeton: usbJetonYap({ okul: s.okul, seri: a.seri, belgeNo: no }, kasa.gizli) })
      if (!y.ok) { await usbKaydiSil(no); return say(t.ad + ': belleğe yazılamadı.') }
      say(s.ad + ' tanıtıldı (USB #' + no + ': ' + y.veri.dosya + ' dosya' + (y.veri.sektor ? ' + gizli bölge' : '') + ') ✓')
    } catch (e) { say(t.ad + ': ' + e.message) }
  }
  // Kilit ekranı: genel ayarı izle ya da bu tahtaya özel pano/sade (§7.12)
  const ekranOzel = (ayar.ekran && ayar.ekran.ozel && ayar.ekran.ozel[t.id]) || ''
  const ekranSec = (mod) => tahtaAyarIslem((a) => {
    const e = a.ekran || { surum: 0, varsayilan: 'pano', ozel: {} }, ozel = { ...(e.ozel || {}) }
    if (mod) ozel[t.id] = mod; else delete ozel[t.id]
    return { ...a, ekran: { ...e, surum: (e.surum || 0) + 1, ozel } }
  }).then(() => say(t.ad + ': kilit ekranı ' + (mod || 'genel ayar') + ' ✓'), (e) => say('Olmadı: ' + (e.code || e.message)))
  const kimAdi = (k) => {
    if (k && k.indexOf('no:') === 0) return adlar[t.okul + ':' + k.slice(3)] || 'Öğretmen ' + k.slice(3)
    const u = k && k.indexOf('USB #') === 0 && ayar.usbler && ayar.usbler[k.slice(5)]
    return u ? u.ad + ' (' + k + ')' : k || ''
  }
  const acik = bagli(d) && d.kilitli === false
  return (
    <div>
      <div className="kp-ust"><button className="kp-geri" onClick={geri} aria-label="Geri">←</button><b>{t.ad}</b>
        <small style={{ color: bagli(d) ? '#2f9e44' : '#e03131' }}>{d.durum}{d.yol && bagli(d) ? ' · ' + d.yol : ''}{d.surum ? ' · v' + d.surum : ''}</small></div>
      <div className="kp-durum">
        <div className="kp-buyuk">{!bagli(d) ? '⋯' : acik ? '🔓' : '🔒'}</div>
        <b>{!bagli(d) ? 'Bağlantı yok' : acik ? kalanYazi(kalanSn(d)) : 'Kilitli'}</b>
        {acik && d.acan && <small>{acanYazi(d.acan, t.okul, adlar, ayar.usbler)}</small>}
        {d.anaVar === false && <small style={{ color: '#b3262e' }}>{t.yardimciAcik ? 'Ana anahtar yükleniyor…' : 'Ana anahtar yok: kurulum bilgisinde kutu anahtarı eksik'}</small>}
        {d.ilerleme != null && <small>Güncelleme gönderiliyor %{d.ilerleme}</small>}
      </div>
      <div className="kp-iki"><button onClick={() => kom('kilitle')}>🔒 Kilitle</button><button className="p-pri" onClick={() => kom('ac', acmaVeri)}>🔓 Aç</button></div>
      <div className="p-chips kp-orta">{SURELER.map(([dk, ad]) => <button key={dk} className={acmaSure === dk ? 'p-on' : ''} onClick={() => setAcmaSure(dk)}>{ad}</button>)}</div>
      <div className="kp-liste">
        <button className="kp-satir" onClick={mesaj}><span className="kp-ikon">💬</span><span className="kp-ad"><b>Mesaj gönder</b></span><span className="kp-ok">›</span></button>
        <button className="kp-satir" onClick={usbTanit}><span className="kp-ikon">💽</span><span className="kp-ad"><b>USB tanıt</b><small>Belleği önce bu tahtaya takın</small></span><span className="kp-ok">›</span></button>
        <button className="kp-satir" onClick={kayitGetir}><span className="kp-ikon">📋</span><span className="kp-ad"><b>Açılış kaydı</b></span><span className="kp-ok">{kayitlar ? '▴' : '›'}</span></button>
        {kayitlar && <div className="kp-ic">{!kayitlar.length ? <small>Kayıt yok.</small> : kayitlar.slice(0, 30).map((k, i) => <small key={i}>{tarih(k.zaman)} · {YOL[k.yol] || k.yol}{k.kim ? ' · ' + kimAdi(k.kim) : ''}</small>)}</div>}
        <div className="kp-satir"><span className="kp-ikon">🖼️</span><span className="kp-ad"><b>Kilit ekranı</b></span>
          <span className="kp-mini">{[['', 'Genel'], ['pano', 'Pano'], ['sade', 'Sade']].map(([m, ad]) => <button key={m} className={ekranOzel === m ? 'p-on' : ''} onClick={() => ekranSec(m)}>{ad}</button>)}</span></div>
        <div className="kp-satir"><span className="kp-ikon">🌙</span><span className="kp-ad"><b>Ekran</b></span>
          <span className="kp-mini"><button onClick={() => kom('ekran-kapat')}>Kapat</button><button onClick={() => kom('ekran-ac')}>Aç</button></span></div>
        <button className="kp-satir" onClick={() => kom('yeniden-baslat', {}, t.ad + ' yeniden başlatılsın mı?')}><span className="kp-ikon">🔄</span><span className="kp-ad"><b>Yeniden başlat</b></span></button>
        <button className="kp-satir" onClick={() => setGuncelAcik(!guncelAcik)}><span className="kp-ikon">⬆️</span><span className="kp-ad"><b>Güncelleme gönder</b></span><span className="kp-ok">{guncelAcik ? '▴' : '›'}</span></button>
        {guncelAcik && <div className="kp-ic"><input type="file" accept=".gz" onChange={(e) => { paket.current.tar = e.target.files[0] }} /><div className="p-btns"><button className="p-pri" onClick={guncelle}>Bu tahtaya gönder</button></div></div>}
        <button className="kp-satir kp-kirmizi" onClick={() => kom('kapat', {}, t.ad + ' kapatılsın mı? Uzaktan yeniden açılamaz.')}><span className="kp-ikon">⏻</span><span className="kp-ad"><b>Kapat</b></span></button>
        <button className="kp-satir kp-kirmizi" onClick={() => { if (confirm(t.ad + ' listeden silinsin mi?')) { sil(t.id); geri() } }}><span className="kp-ikon">🗑️</span><span className="kp-ad"><b>Listeden sil</b></span></button>
      </div>
    </div>)
}

// 3) Ana ekran: üstte okul ve sekmeler (Tahtalar, Öğretmenler, USB, Ayarlar), telefon uygulaması düzeni.
const SEKMELER = [['tahta', '🖥️', 'Tahtalar'], ['ogretmen', '👩‍🏫', 'Öğretmenler'], ['usb', '💽', 'USB'], ['ayar', '⚙️', 'Ayarlar']]
export function TahtalarEditor({ schools, say }) {
  const [kasa, setKasaDurum] = useState(null), parola = useRef('')
  const [liste, setListe] = useState(null), [ayar, setAyar] = useState({}), [basvurular, setBasvurular] = useState([])
  const [okul, setOkul] = useState((schools[0] && schools[0].id) || 'pano')
  const baglar = useRef({})
  const [acmaSure, setAcmaSure] = useState(40), [secili, setSecili] = useState({}), [secim, setSecim] = useState(false)
  const [sekme, setSekme] = useState('tahta'), [detayId, setDetayId] = useState(null), [durumlar, setDurumlar] = useState({}), [, setTik] = useState(0)
  useEffect(() => listenTahtalar(setListe, (e) => say('Tahta listesi okunamadı: ' + e)), [])
  useEffect(() => listenTahtaAyar(setAyar, (e) => say('Ayarlar okunamadı: ' + e)), [])
  useEffect(() => listenBasvurular(setBasvurular, (e) => say('Başvurular okunamadı: ' + e)), [])
  useEffect(() => { const z = setInterval(() => setTik((x) => x + 1), 10000); return () => clearInterval(z) }, [])
  if (!kasa) return <div className="p-body"><Kasa onAc={(k, p) => { parola.current = p; setKasaDurum(k) }} say={say} ayar={ayar} /></div>

  const kasaKaydet = async (k) => { localStorage.setItem(KASA, await kasaKilitle(JSON.stringify(k), parola.current)); setKasaDurum(k) }
  const tumu = liste || [], buOkul = tumu.filter((t) => t.okul === okul)
  const adlar = {}
  basvurular.forEach((b) => { if (b.no) adlar[b.okul + ':' + b.no] = b.ad })
  const bekleyenSayi = basvurular.filter((b) => b.okul === okul && b.durum === 'bekliyor').length
  const kayit = (id, k) => { if (k) baglar.current[id] = k; else delete baglar.current[id] }
  const durumYaz = (id, f) => setDurumlar((x) => ({ ...x, [id]: f(x[id] || { durum: 'bağlanıyor' }) }))
  const dur = (id) => durumlar[id] || { durum: 'bağlanıyor' }
  const kaydet = (yeni) => saveTahtalar(yeni).then(() => say('Kaydedildi ✓')).catch((e) => say('Kaydedilemedi: ' + (e.code || e.message)))
  const acmaVeri = acmaSure ? { sureDk: acmaSure } : {}
  const secililer = buOkul.filter((t) => secili[t.id])
  const herkese = async (adi, veri, hedef = buOkul) => {
    const r = await Promise.all(hedef.map((t) => (baglar.current[t.id] ? baglar.current[t.id].komut(adi, veri).then((x) => x.ok, () => false) : false)))
    say(r.filter(Boolean).length + ' / ' + hedef.length + ' tahtada tamam')
  }
  const hizli = (t, adi) => { const k = baglar.current[t.id]; if (k) k.komut(adi, adi === 'ac' ? acmaVeri : {}).then((r) => say(t.ad + ': ' + (r.ok ? (adi === 'ac' ? 'açıldı' : 'kilitlendi') + ' ✓' : 'olmadı')), (e) => say(t.ad + ': ' + e.message)) }
  const sec = (id, v) => setSecili((x) => ({ ...x, [id]: v }))
  const detay = detayId && tumu.find((t) => t.id === detayId)
  const acikSayi = buOkul.filter((t) => bagli(dur(t.id)) && dur(t.id).kilitli === false).length
  const bagliSayi = buOkul.filter((t) => bagli(dur(t.id))).length
  return (
    <div className="p-body kp">
      {tumu.map((t) => <TahtaBag key={t.id} t={t} kasa={kasa} ayar={ayar} schools={schools} kayit={kayit} durumYaz={durumYaz} />)}
      {detay ? (
        <TahtaDetay t={detay} d={dur(detay.id)} b={baglar.current[detay.id]} kasa={kasa} ayar={ayar} adlar={adlar} schools={schools} say={say}
          geri={() => setDetayId(null)} sil={(id) => kaydet(tumu.filter((x) => x.id !== id))} acmaSure={acmaSure} setAcmaSure={setAcmaSure} durumYaz={durumYaz} />
      ) : <>
        <div className="kp-ust"><b>Kilit-Pano</b>
          {schools.length > 1 && <select value={okul} onChange={(e) => { setOkul(e.target.value); setSecili({}) }}>{schools.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}</select>}</div>
        <div className="kp-sekmeler">{SEKMELER.map(([k, i, l]) => <button key={k} className={sekme === k ? 'p-on' : ''} onClick={() => setSekme(k)}>
          <span>{i}</span>{l}{k === 'ogretmen' && bekleyenSayi ? <em>{bekleyenSayi}</em> : null}</button>)}</div>

        {sekme === 'tahta' && <>
          <div className="kp-ozet"><div><small>Açık</small><b>{acikSayi} / {buOkul.length}</b></div><div><small>Bağlı</small><b>{bagliSayi} / {buOkul.length}</b></div></div>
          {liste === null ? <p className="p-hint">Liste yükleniyor…</p> : !buOkul.length && <p className="p-hint">Bu okulda kayıtlı tahta yok. Aşağıdan ekleyin.</p>}
          {!!buOkul.length && <>
            <div className="kp-arac">
              <span className="kp-etiket">Açma süresi</span>
              <span className="kp-mini">{SURELER.map(([dk, ad]) => <button key={dk} className={acmaSure === dk ? 'p-on' : ''} onClick={() => setAcmaSure(dk)}>{ad}</button>)}</span>
            </div>
            <div className="kp-liste">{buOkul.map((t) => <TahtaSatir key={t.id} t={t} d={dur(t.id)} adlar={adlar} usbler={ayar.usbler} secim={secim} secili={!!secili[t.id]} sec={sec} detay={setDetayId} hizli={hizli} />)}</div>
            {secim ? (
              <div className="kp-iki">
                <button onClick={() => herkese('kilitle', {}, secililer)} disabled={!secililer.length}>🔒 Kilitle ({secililer.length})</button>
                <button className="p-pri" onClick={() => herkese('ac', acmaVeri, secililer)} disabled={!secililer.length}>🔓 Aç ({secililer.length})</button>
                <button onClick={() => { setSecim(false); setSecili({}) }}>Bitti</button>
              </div>) : (
              <div className="kp-iki">
                <button onClick={() => herkese('kilitle')}>🔒 Hepsini kilitle</button>
                <button onClick={() => herkese('ac', acmaVeri)}>🔓 Hepsini aç</button>
                <button onClick={() => setSecim(true)}>☑ Seç</button>
              </div>)}
          </>}
          <TahtaEkle okul={okul} liste={tumu} kaydet={kaydet} say={say} />
        </>}
        {sekme === 'ogretmen' && <Ogretmenler okul={okul} kasa={kasa} kasaKaydet={kasaKaydet} basvurular={basvurular} say={say} />}
        {sekme === 'usb' && <UsbBellekler gizli={kasa.gizli} okul={okul} schools={schools} ayar={ayar} say={say} />}
        {sekme === 'ayar' && <>
          <Sureler ayar={ayar} say={say} />
          <KilitEkrani ayar={ayar} say={say} />
          <YoneticiSifre ayar={ayar} say={say} />
          <details className="p-card p-pad"><summary className="p-h">💾 Anahtar yedeği</summary>
            <p className="p-hint">Panel anahtarı ve okul ana anahtarları. Yeni bir cihaza aktarmak için gerekir. <b>Şifresiz bir dosyadır:</b> güvenli bir yerde saklayın, kimseyle paylaşmayın.</p>
            <div className="p-fld"><label>Panelin açık anahtarı (tahta kurulumunda kullanılır, gizli değildir)</label><input readOnly value={acikAnahtar(kasa.gizli)} onFocus={(e) => e.target.select()} /></div>
            <div className="p-btns"><button onClick={() => indir('tahta-kilit-anahtar-yedegi.json', JSON.stringify(kasa))}>Yedeği indir</button></div>
          </details>
          <div className="p-btns"><button onClick={() => { hatirlaYaz(''); setKasaDurum(null) }}>🔐 Panel anahtarını kilitle (bu cihaz unutur)</button></div>
          <p className="kp-imza"><b>Kilit-Pano</b><br />by M. KARADENİZ<br />© 2026-2027</p>
        </>}
      </>}
    </div>)
}

// 4) Öğretmen başvuruları ve onaylı öğretmenler
// Onaydan önce panelde görünen parmak izi öğretmenin telefonundakiyle yüz yüze karşılaştırılır
// (QR'ı her öğrenci görebildiği için başkası öğretmen adıyla başvurabilir).
// Öğretmene numara verir; okulun ana anahtarı yoksa oluşturur (başka cihazdakiyle çakışmasın diye işlemle).
async function numaraVer(okul, kasa, kasaKaydet, say) {
  let k = kasa, yeniAna = null, no = 0
  if (!k.ana[okul]) yeniAna = b64(rastgele(32))
  await tahtaAyarIslem(async (a) => {
    const kayitli = a.anaParmak && a.anaParmak[okul]
    const iz = await anaParmak(yeniAna || k.ana[okul])
    if (kayitli && kayitli !== iz) throw new Error(yeniAna ? 'Bu okulun ana anahtarı başka bir cihazda oluşturulmuş. O cihazdan anahtar yedeğini indirip bu cihaza yükleyin.' : 'Bu cihazdaki ana anahtar okulun kayıtlı anahtarından farklı. Doğru anahtar yedeğini yükleyin.')
    no = sonrakiNo(a, okul)
    return { ...a, sonNo: { ...(a.sonNo || {}), [okul]: no }, anaParmak: { ...(a.anaParmak || {}), [okul]: iz } }
  })
  if (yeniAna) {
    k = { ...k, ana: { ...k.ana, [okul]: yeniAna } }
    await kasaKaydet(k)
    say('Bu okul için ana anahtar oluşturuldu. Anahtar yedeğini yeniden indirin.')
  }
  return { no, k }
}

// Davet bağlantısı: yalnız oluşturulduğu anda gösterilir (kod hiçbir yerde saklanmaz). Kaybolursa yenisi üretilir.
function DavetGoster({ d, kapat, say }) {
  const [qr, setQr] = useState(null)
  useEffect(() => { QRCode.toDataURL(d.adres, { margin: 1, width: 260 }).then(setQr, () => {}) }, [d.adres])
  const paylas = async () => {
    const metin = d.ad + ' için Kilit-Pano bağlantısı (yalnız size özel, bir kez açılır):\n' + d.adres
    if (navigator.share) { try { await navigator.share({ title: 'Kilit-Pano', text: metin }) } catch (e) {} } else { try { await navigator.clipboard.writeText(metin); say('Kopyalandı ✓') } catch (e) {} }
  }
  return (
    <div className="p-fld"><label>🔗 {d.ad} için davet bağlantısı</label>
      <p className="p-hint">Bu bağlantıyı yalnız {d.ad} ile paylaşın. Telefonunda bir kez açınca hazır olur, bağlantı bir daha çalışmaz. Bu ekranı kapatınca bağlantı bir daha gösterilmez.</p>
      {qr && <img src={qr} alt="Davet QR" style={{ width: 200, height: 200, background: '#fff', borderRadius: 10 }} />}
      <input readOnly value={d.adres} onFocus={(e) => e.target.select()} />
      <div className="p-btns"><button className="p-pri" onClick={paylas}>Paylaş / kopyala</button><button onClick={kapat}>Kapat</button></div>
    </div>)
}

function Ogretmenler({ okul, kasa, kasaKaydet, basvurular, say }) {
  const [mesgul, setMesgul] = useState(false), [izler, setIzler] = useState({})
  const [davetAd, setDavetAd] = useState(''), [yeniDavet, setYeniDavet] = useState(null), [bekleyenDavet, setBekleyenDavet] = useState(new Set()), [acik, setAcik] = useState(null)
  useEffect(() => listenDavetler(setBekleyenDavet, (e) => say('Davetler okunamadı: ' + e)), [])
  // Davetle ekle: numara + anahtarlar panelde; kayıt basvurular'a, şifreli paket davetler'e.
  const davetEt = async (ad, eski) => {
    ad = String(ad || '').trim().replace(/\s+/g, ' ')
    if (ad.length < 3) return say('Ad soyad yazın.')
    setMesgul(true)
    try {
      // Yeni bağlantıda eski numara iptal edilir: eski bağlantıyla kurulmuş bir telefon varsa o da çalışmaz.
      if (eski) await iptalEkle(eski.no)
      const { no, k } = await numaraVer(okul, kasa, kasaKaydet, say)
      const d = await davetOlustur({ ad, okul, no, gizli: k.gizli, ana: k.ana[okul] })
      await davetYaz(d.id, d.belge)
      if (eski) {
        await basvuruGuncelle(eski.id, { no, imzaAcik: d.kayit.imzaAcik, davet: true, davetId: d.id, karar: d.kayit.karar })
        if (eski.davetId) await davetSil(eski.davetId).catch(() => {})
      } else await basvuruOlustur('davet-' + d.id.slice(0, 24), d.kayit)
      setYeniDavet({ ad, adres: d.adres }); setDavetAd('')
    } catch (e) { say('Davet oluşturulamadı: ' + (e.code || e.message)) }
    setMesgul(false)
  }
  const buOkul = basvurular.filter((b) => b.okul === okul).sort((a, b) => (a.zaman || 0) - (b.zaman || 0))
  const bekleyen = buOkul.filter((b) => b.durum === 'bekliyor'), onayli = buOkul.filter((b) => b.durum === 'onayli')
  useEffect(() => { let iptal = false; Promise.all(bekleyen.map((b) => parmakIzi(b.imzaAcik).then((p) => [b.id, p]))).then((l) => { if (!iptal) setIzler(Object.fromEntries(l)) }); return () => { iptal = true } }, [bekleyen.map((b) => b.id).join()])
  const onayla = async (b) => {
    const iz = await parmakIzi(b.imzaAcik)
    if (!confirm(b.ad + ' onaylansın mı?\n\nÖğretmenin telefonundaki kod: ' + iz + '\nBu kodu öğretmenin kendi telefonunda gördünüz mü?')) return
    setMesgul(true)
    try {
      const { no, k } = await numaraVer(okul, kasa, kasaKaydet, say)
      const { paket } = await onayPaketi({ basvuru: b, okul, no, gizli: k.gizli, ana: k.ana[okul] })
      await basvuruGuncelle(b.id, { durum: 'onayli', no, paket, karar: Date.now() })
      say(b.ad + ' onaylandı (no ' + no + ') ✓')
    } catch (e) { say('Onaylanamadı: ' + (e.code || e.message)) }
    setMesgul(false)
  }
  const reddet = (b) => basvuruGuncelle(b.id, { durum: 'red', karar: Date.now() }).then(() => say('Reddedildi.'), (e) => say('Olmadı: ' + (e.code || e.message)))
  const iptalEkle = (no) => tahtaAyarIslem((a) => {
    const eski = (a.iptal && a.iptal[okul]) || { surum: 0, nolar: [] }
    if (eski.nolar.indexOf(no) >= 0) return a
    return { ...a, iptal: { ...(a.iptal || {}), [okul]: { surum: eski.surum + 1, nolar: eski.nolar.concat(no) } } }
  })
  const iptal = async (b) => {
    if (!confirm(b.ad + ' için erişim kapatılsın mı? Telefonu artık tahtaları açamaz (tahtalar bağlanınca uygulanır).')) return
    try {
      await iptalEkle(b.no)
      await basvuruGuncelle(b.id, { durum: 'iptal', karar: Date.now() })
      if (b.davetId) await davetSil(b.davetId).catch(() => {})
      say(b.ad + ' iptal edildi. Bağlı tahtalara gönderiliyor.')
    } catch (e) { say('Olmadı: ' + (e.code || e.message)) }
  }
  return (
    <div>
      <div className="kp-kart"><h3>➕ Öğretmen davet et</h3>
        <div className="kp-satirform"><input value={davetAd} maxLength={60} placeholder="Ad soyad" onChange={(e) => setDavetAd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && davetEt(davetAd)} />
          <button className="p-pri" disabled={mesgul} onClick={() => davetEt(davetAd)}>Oluştur</button></div>
        <small className="p-hint" style={{ display: 'block' }}>Çıkan bağlantıyı öğretmene gönderin; açınca telefonu hazır olur, onay beklemez.</small>
        {yeniDavet && <DavetGoster d={yeniDavet} kapat={() => setYeniDavet(null)} say={say} />}
      </div>
      {!!bekleyen.length && <>
        <div className="kp-baslik">ONAY BEKLEYENLER ({bekleyen.length})</div>
        <div className="kp-liste">{bekleyen.map((b) => (
          <div key={b.id} className="kp-satir" style={{ cursor: 'default' }}><span className="kp-ikon">⏳</span>
            <span className="kp-ad"><b>{b.ad}</b><small>Telefondaki kod: <code>{izler[b.id] || '…'}</code> · {tarih(b.zaman)}</small></span>
            <span className="kp-mini"><button className="p-on" disabled={mesgul} onClick={() => onayla(b)}>Onayla</button><button onClick={() => reddet(b)}>Reddet</button></span>
          </div>))}</div>
        <small className="p-hint" style={{ display: 'block', margin: '-4px 4px 10px' }}>Onaylamadan önce öğretmenin telefonundaki kodu buradakiyle yüz yüze karşılaştırın.</small>
      </>}
      <div className="kp-baslik">ÖĞRETMENLER ({onayli.length})</div>
      <div className="kp-liste">
        {onayli.map((b) => (
          <div key={b.id}>
            <button className="kp-satir" onClick={() => setAcik(acik === b.id ? null : b.id)}>
              <span className="kp-ikon">{b.davet && bekleyenDavet.has(b.davetId) ? '📨' : '👤'}</span>
              <span className="kp-ad"><b>{b.ad}</b><small>no {b.no}{b.davet ? (bekleyenDavet.has(b.davetId) ? ' · davet henüz açılmadı' : ' · davetle') : ''}</small></span>
              <span className="kp-ok">{acik === b.id ? '▴' : '›'}</span></button>
            {acik === b.id && <div className="kp-ic">
              <small>Telefonu değiştiyse ya da tarayıcı verisi silindiyse yeni bağlantı gönderin. Eski bağlantı ve onunla kurulmuş telefon çalışmaz olur, yeni numara verilir.</small>
              <div className="p-btns"><button className="p-pri" disabled={mesgul} onClick={() => confirm(b.ad + ' için yeni bağlantı oluşturulsun mu?') && davetEt(b.ad, b)}>🔗 Bağlantıyı yeniden gönder</button>
                <button className="p-danger" onClick={() => iptal(b)}>Erişimi kapat</button></div></div>}
          </div>))}
        {!onayli.length && <div className="kp-satir" style={{ cursor: 'default' }}><span className="kp-ad"><small>Henüz öğretmen yok. Yukarıdan davet edin.</small></span></div>}
      </div>
    </div>)
}

function TahtaEkle({ okul, liste, kaydet, say }) {
  const [metin, setMetin] = useState('')
  const [tara, setTara] = useState(false)
  const ekle = (m) => {
    const r = kurulumBilgisiCoz(m, okul)
    if (r.hata) return say(r.hata)
    if (liste.some((t) => t.id === r.tahta.id)) return say('Bu tahta zaten listede.')
    kaydet(liste.concat(r.tahta))
    setMetin(''); say('✓ ' + r.tahta.ad + ' eklendi.')
  }
  return (
    <details className="p-card p-pad"><summary className="p-h">➕ Tahta ekle</summary>
      <p className="p-hint">Tahtadaki kurulumun sonunda çıkan QR'ı okutun ya da bellekteki kurulum-bilgi dosyasının içeriğini yapıştırın.</p>
      <div className="p-btns"><button className="p-pri" onClick={() => setTara(true)}>📷 QR okut</button></div>
      {tara && <QrOkuyucu kapat={() => setTara(false)} bulundu={(m) => { setTara(false); ekle(m) }} />}
      <div className="p-fld"><label>Kurulum bilgisi (JSON)</label><textarea rows={3} value={metin} onChange={(e) => setMetin(e.target.value)} placeholder='{"tahtaId":"…","peerId":"…","acikAnahtar":"…","yardimciAcik":"…","ad":"6-A"}' /></div>
      <div className="p-btns"><button onClick={() => ekle(metin)}>Seçili okula ekle</button></div>
    </details>)
}

// Kamera ile QR okuma: önce tarayıcının BarcodeDetector'ı (Android Chrome), yoksa jsQR (yalnız gerekince indirilir).
function QrOkuyucu({ bulundu, kapat }) {
  const video = useRef(null)
  const [not, setNot] = useState('Kamera açılıyor…')
  useEffect(() => {
    let akis = null, dur = false
    ;(async () => {
      try { akis = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }) } catch (e) { setNot('Kamera açılamadı. İzin verin ya da metni yapıştırın.'); return }
      if (dur) { akis.getTracks().forEach((t) => t.stop()); return }
      const v = video.current; v.srcObject = akis; await v.play().catch(() => {})
      setNot('QR\'ı çerçeveye getirin')
      let bul
      if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).indexOf('qr_code') >= 0) {
        const d = new window.BarcodeDetector({ formats: ['qr_code'] })
        bul = async () => { const r = await d.detect(v); return r[0] && r[0].rawValue }
      } else {
        const jsQR = (await import('jsqr')).default, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })
        bul = async () => {
          if (!v.videoWidth) return null
          c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0)
          const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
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
    <div className="p-fld">
      <video ref={video} playsInline muted style={{ width: '100%', maxWidth: 360, borderRadius: 10, background: '#000' }} />
      <small>{not}</small>
      <div className="p-btns"><button onClick={kapat}>Kapat</button></div>
    </div>)
}

// Bütün tahtaların kilit ekranı: pano ya da sade (okul adı + saat). Tahta kartında tek tahtaya özel seçilebilir.
function KilitEkrani({ ayar, say }) {
  const e = ayar.ekran || { varsayilan: 'pano', ozel: {} }, ozelSayi = Object.keys(e.ozel || {}).length
  const sec = (mod) => tahtaAyarIslem((a) => {
    const x = a.ekran || { surum: 0, ozel: {} }
    return { ...a, ekran: { ...x, surum: (x.surum || 0) + 1, varsayilan: mod } }
  }).then(() => say('Kilit ekranı: ' + (mod === 'sade' ? 'sade' : 'pano') + '. Tahtalar bağlanınca uygulanır.'), (er) => say('Olmadı: ' + (er.code || er.message)))
  return (
    <div className="p-card p-pad"><div className="p-h">🖥️ Kilit ekranı</div>
      <p className="p-hint">Pano: kilitliyken dijital pano görünür; pano açılamazsa (internet ya da Firebase sorunu) tahta kendiliğinden sade ekrana geçer. Sade: yalnız okul adı, saat ve tarih; Firebase hiç okunmaz.</p>
      <div className="p-chips">{[['pano', 'Pano'], ['sade', 'Sade']].map(([m, ad]) => <button key={m} className={(e.varsayilan || 'pano') === m ? 'p-on' : ''} onClick={() => sec(m)}>{ad}</button>)}</div>
      {!!ozelSayi && <small>{ozelSayi} tahtada özel ayar var (tahta kartından değiştirilir).</small>}
    </div>)
}

// QR / kodla açılışta tahtadaki varsayılan süre ve öğretmenin seçebileceği en uzun süre (bütün okullar).
function Sureler({ ayar, say }) {
  const s = ayar.sure || { varsayilan: 40, azami: 120 }
  const [v, setV] = useState(String(s.varsayilan)), [a, setA] = useState(String(s.azami))
  useEffect(() => { setV(String(s.varsayilan)); setA(String(s.azami)) }, [s.varsayilan, s.azami])
  const kaydet = async () => {
    const vs = Number(v), az = Number(a)
    if (!Number.isInteger(vs) || !Number.isInteger(az) || az < 5 || az > 480 || vs < 5 || vs > az) return say('Süreler 5–480 dk arasında olmalı; varsayılan en uzun süreyi geçmemeli.')
    try { await tahtaAyarIslem((x) => ({ ...x, sure: { surum: ((x.sure && x.sure.surum) || 0) + 1, varsayilan: vs, azami: az } })); say('Süreler kaydedildi. Tahtalar bağlanınca uygulanır.') }
    catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  return (
    <details className="p-card p-pad"><summary className="p-h">⏱️ Açık kalma süreleri</summary>
      <p className="p-hint">Öğretmen QR ya da kodla açınca tahta, QR'ın altında seçilen süre kadar açık kalır. USB ile açılan tahta bellek çekilince kilitlenir; yönetici şifresi süresiz açar.</p>
      <div className="p-fld"><label>Varsayılan süre (dk)</label><input inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} /></div>
      <div className="p-fld"><label>Öğretmenin seçebileceği en uzun süre (dk)</label><input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} /></div>
      <div className="p-btns"><button className="p-pri" onClick={kaydet}>Kaydet</button></div>
    </details>)
}

function YoneticiSifre({ ayar, say }) {
  const [s1, setS1] = useState(''), [s2, setS2] = useState('')
  const kaydet = async () => {
    if (!/^\d{10,12}$/.test(s1) || s1 !== s2) return say('Şifre 10–12 rakam olmalı ve iki kez aynı yazılmalı.')
    const tuz = b64(rastgele(16)), ozet = await sifreOzeti(s1, tuz)
    try { await tahtaAyarIslem((a) => ({ ...a, yonetici: { surum: ((a.yonetici && a.yonetici.surum) || 0) + 1, tuz, ozet } })); setS1(''); setS2(''); say('Yönetici şifresi kaydedildi. Tahtalar bağlanınca yüklenir.') }
    catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  return (
    <details className="p-card p-pad"><summary className="p-h">🔑 Yönetici şifresi {ayar.yonetici ? '(tanımlı)' : ''}</summary>
      <p className="p-hint">Tahtadaki tuş takımına yazınca her tahtayı açar. Yalnızca siz bilin; kalabalıkta yazmayın.</p>
      <div className="p-fld"><label>Yeni şifre (10–12 rakam)</label><input inputMode="numeric" type="password" value={s1} onChange={(e) => setS1(e.target.value)} /></div>
      <div className="p-fld"><label>Tekrar</label><input inputMode="numeric" type="password" value={s2} onChange={(e) => setS2(e.target.value)} /></div>
      <div className="p-btns"><button className="p-pri" onClick={kaydet}>Kaydet</button></div>
    </details>)
}

// USB bellekler: tanıtılanların listesi, iptal ve bu bilgisayarda (Chrome/Edge) tanıtma.
// Tarayıcı belleğin seri numarasını okuyamaz ve gizli bölgeye yazamaz: jeton seriye bağlanmaz,
// gizli bölge kopyasını tahta ilk kullanımda kendisi ekler.
function UsbBellekler({ gizli, okul, schools, ayar, say }) {
  const usbler = ayar.usbler || {}
  const nolar = Object.keys(usbler).map(Number).sort((a, b) => b - a)
  const okulAdi = (o) => (o === '*' ? 'bütün okullar' : (schools.find((s) => s.id === o) || { ad: o }).ad)
  const pcTanit = async () => {
    if (!window.showDirectoryPicker) return say('Bu tarayıcı belleğe yazamıyor. Bilgisayarda Chrome ya da Edge ile açın ya da belleği bir tahtada tanıtın.')
    let klasor
    try { klasor = await window.showDirectoryPicker({ mode: 'readwrite' }) } catch (e) { return }
    const s = usbSor(schools, okul)
    if (!s) return
    let no = 0
    try {
      no = await usbKaydiAc({ ad: s.ad, okul: s.okul, seri: '', yol: 'pc' })
      const metin = jetonMetni(usbJetonYap({ okul: s.okul, seri: '', belgeNo: no }, gizli))
      const yaz = async (k, ad) => { const f = await k.getFileHandle(ad, { create: true }); const w = await f.createWritable(); await w.write(metin); await w.close() }
      await yaz(klasor, 'TAHTA-KILIT-ANAHTAR.txt')
      let ikinci = true
      try { await yaz(await klasor.getDirectoryHandle('.tahta-kilit', { create: true }), 'anahtar.txt') } catch (e) { ikinci = false }
      say(s.ad + ' tanıtıldı (USB #' + no + ', ' + (ikinci ? '2' : '1') + ' dosya). Gizli bölge kopyası ilk tahtada eklenir ✓')
    } catch (e) {
      if (no) await usbKaydiSil(no).catch(() => {})
      say('Belleğe yazılamadı: ' + e.message)
    }
  }
  const iptal = async (no) => {
    if (!confirm((usbler[no].ad || 'USB #' + no) + ' belleği iptal edilsin mi? Tahtalar panele bağlandıkça uygulanır.')) return
    try {
      await tahtaAyarIslem((a) => {
        const u = (a.usbler || {})[no]
        if (!u || u.iptal) return a
        return { ...a, usbIptalSurum: (a.usbIptalSurum || 0) + 1, usbler: { ...a.usbler, [no]: { ...u, iptal: true } } }
      })
      say('İptal edildi. Bağlı tahtalara gönderiliyor.')
    } catch (e) { say('Olmadı: ' + (e.code || e.message)) }
  }
  return (
    <div className="p-card p-pad"><div className="p-h">💽 USB bellekler {nolar.length ? '(' + nolar.filter((n) => !usbler[n].iptal).length + ')' : ''}</div>
      <p className="p-hint"><b>Tahtada tanıt</b> (önerilen): belleği bir tahtaya takın, tahta kartında "USB tanıt"a basın. Bellek seri numarasına bağlanır, kopyası çalışmaz.</p>
      <p className="p-hint"><b>Bu bilgisayarda tanıt</b>: Chrome ya da Edge'de belleği seçin (izin vermezse bellekte bir klasör seçin). Seriye bağlanmaz; kaybolursa buradan iptal edin.</p>
      <div className="p-btns"><button className="p-pri" onClick={pcTanit}>Bu bilgisayarda tanıt</button></div>
      {nolar.map((n) => {
        const u = usbler[n]
        return (
          <div key={n} className="p-fld"><label>{u.iptal ? '⛔' : '💽'} {u.ad} <small>· #{n} · {okulAdi(u.okul)} · {u.seri ? 'seri ' + u.seri : 'seriye bağlı değil'}</small></label>
            <small>{tarih(u.zaman)} · {u.yol === 'pc' ? 'bilgisayarda' : 'tahtada'} tanıtıldı{u.iptal ? ' · iptal' : ''}</small>
            {!u.iptal && <div className="p-btns"><button className="p-danger" onClick={() => iptal(n)}>İptal et</button></div>}
          </div>)
      })}
      {!nolar.length && <small>Henüz tanıtılmış bellek yok.</small>}
    </div>)
}
