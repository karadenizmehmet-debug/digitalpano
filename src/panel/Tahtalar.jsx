// Tahta Kilit yönetimi (yalnızca yönetici). Mehmet Karadeniz, 2026-2027
// Kumanda PeerJS / yedek hat üzerinden gider; Firestore'da yalnızca tahta listesi durur.
import { useEffect, useRef, useState } from 'react'
import { listenTahtalar, saveTahtalar } from '../lib/firebase.js'
import { kasaAc, kasaKilitle, gizliGecerli } from '../tahta/kasa.js'
import { tahtaBaglan } from '../tahta/baglanti.js'
import { imzala } from '../tahta/imza.js'
import { pinAnahtari } from '../tahta/ogretmen.js'

const KASA = 'tk-anahtar'
const kasaOku = () => { try { return localStorage.getItem(KASA) } catch (e) { return null } }
const indir = (ad, metin) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([metin], { type: 'application/json' })); a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
const rastgeleHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')

// 1) Anahtar kasası: bu cihazda parolayla şifreli panel anahtarı
function Kasa({ onAc, say }) {
  const [var_, setVar] = useState(!!kasaOku())
  const [p1, setP1] = useState(''), [p2, setP2] = useState(''), [dosya, setDosya] = useState('')
  const ac = async () => { try { onAc(await kasaAc(kasaOku(), p1)) } catch (e) { say(e.message === 'parola' ? 'Parola yanlış.' : 'Kasa okunamadı.') } }
  const kur = async () => {
    if (!gizliGecerli(dosya)) return say('Bu dosya panel.gizli değil.')
    if (p1.length < 6 || p1 !== p2) return say('Parola en az 6 karakter olmalı ve iki kez aynı yazılmalı.')
    try { localStorage.setItem(KASA, await kasaKilitle(dosya.trim(), p1)); setVar(true); onAc(dosya.trim()) } catch (e) { say('Kaydedilemedi: ' + e.message) }
  }
  if (var_) return (
    <div className="p-card p-pad">
      <div className="p-h">🔐 Panel anahtarı</div>
      <div className="p-fld"><label>Parola</label><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ac()} autoFocus /></div>
      <div className="p-btns"><button className="p-pri" onClick={ac}>Aç</button>
        <button className="p-danger" onClick={() => { if (confirm('Anahtar bu cihazdan silinsin mi? Yedek dosyanız yoksa tahtalara bir daha komut gönderemezsiniz.')) { localStorage.removeItem(KASA); setVar(false) } }}>Bu cihazdan sil</button></div>
    </div>)
  return (
    <div className="p-card p-pad">
      <div className="p-h">🔐 Panel anahtarını bu cihaza aktar</div>
      <p className="p-hint">tahta-kilit/tools/anahtar-uret.js ile üretilen <b>panel.gizli</b> dosyasını seçin. Anahtar bu cihazda parolayla şifreli durur, internete gönderilmez.</p>
      <div className="p-fld"><label>panel.gizli</label><input type="file" onChange={(e) => e.target.files[0] && e.target.files[0].text().then(setDosya)} /></div>
      <div className="p-fld"><label>Parola</label><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} /></div>
      <div className="p-fld"><label>Parola (tekrar)</label><input type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
      <div className="p-btns"><button className="p-pri" onClick={kur}>Kaydet ve aç</button></div>
    </div>)
}

// 2) Tek tahta kartı
function TahtaKart({ t, gizli, say, sil, kayit }) {
  const [d, setD] = useState({ durum: 'bağlanıyor' })
  const b = useRef(null), paket = useRef({})
  useEffect(() => {
    const k = tahtaBaglan(t, { gizli, olay: (o) => setD((x) => {
      if (o.tur === 'baglandi') return { ...x, durum: 'bağlı', yol: o.yol === 'role' ? 'yedek hat' : 'doğrudan', surum: o.surum }
      if (o.tur === 'durum') return { ...x, durum: 'bağlı', kilitli: o.durum.kilitli, surum: o.durum.surum }
      if (o.tur === 'koptu') return { ...x, durum: 'koptu' }
      if (o.tur === 'hata') return { ...x, durum: o.neden === 'imza' ? 'imza tutmuyor!' : 'ulaşılamadı' }
      return x
    }) })
    b.current = k; kayit(t.id, k)
    return () => { k.kapat(); kayit(t.id, null) }
  }, [t.peerId, t.acikAnahtar, gizli])
  const kom = async (adi, veri, onay) => {
    if (onay && !confirm(onay)) return
    try { const r = await b.current.komut(adi, veri); say(t.ad + ': ' + (r.ok ? 'tamam ✓' : 'olmadı')) } catch (e) { say(t.ad + ': ' + e.message) }
  }
  const mesaj = () => { const m = prompt('Tahtada gösterilecek mesaj:'); if (m) kom('mesaj', { metin: m.slice(0, 500), sn: 15 }) }
  const guncelle = async () => {
    const { tar, man } = paket.current
    if (!tar || !man) return say('Önce .tar.gz ve .manifesto.json seçin.')
    try {
      const r = await b.current.guncellemeGonder(await tar.arrayBuffer(), JSON.parse(await man.text()), (o) => setD((x) => ({ ...x, ilerleme: Math.round(o * 100) })))
      say(t.ad + ': güncelleme ' + (r.ok ? 'kuruldu, tahta yeniden başlayınca denenecek ✓' : 'reddedildi'))
    } catch (e) { say(t.ad + ': güncelleme gitmedi (' + e.message + ')') }
    setD((x) => ({ ...x, ilerleme: null }))
  }
  const nokta = d.durum === 'bağlı' ? '🟢' : d.durum === 'bağlanıyor' ? '🟡' : '🔴'
  return (
    <div className="p-card p-pad">
      <b>{nokta} {t.ad} {d.kilitli === true ? '🔒' : d.kilitli === false ? '🔓' : ''}</b>
      <small>{d.durum}{d.yol ? ' · ' + d.yol : ''}{d.surum ? ' · v' + d.surum : ''}{d.ilerleme != null ? ' · gönderiliyor %' + d.ilerleme : ''}</small>
      <div className="p-btns">
        <button onClick={() => kom('kilitle')}>🔒 Kilitle</button>
        <button onClick={() => kom('ac')}>🔓 Aç</button>
        <button onClick={() => kom('ekran-kapat')}>🌑 Ekranı kapat</button>
        <button onClick={() => kom('ekran-ac')}>💡 Ekranı aç</button>
        <button onClick={mesaj}>💬 Mesaj</button>
        <button onClick={() => kom('yeniden-baslat', {}, t.ad + ' yeniden başlatılsın mı?')}>🔄 Yeniden başlat</button>
        <button className="p-danger" onClick={() => kom('kapat', {}, t.ad + ' kapatılsın mı? Uzaktan yeniden açılamaz.')}>⏻ Kapat</button>
      </div>
      <details><summary>Güncelleme gönder / sil</summary>
        <div className="p-fld"><label>Paket (.tar.gz)</label><input type="file" accept=".gz" onChange={(e) => { paket.current.tar = e.target.files[0] }} /></div>
        <div className="p-fld"><label>Manifesto (.manifesto.json)</label><input type="file" accept=".json" onChange={(e) => { paket.current.man = e.target.files[0] }} /></div>
        <div className="p-btns"><button className="p-pri" onClick={guncelle}>Bu tahtaya gönder</button>
          <button className="p-danger" onClick={() => confirm(t.ad + ' listeden silinsin mi?') && sil(t.id)}>Listeden sil</button></div>
      </details>
    </div>)
}

// 3) Ana ekran
export function TahtalarEditor({ schools, say }) {
  const [gizli, setGizli] = useState(null)
  const [liste, setListe] = useState(null)
  const [okul, setOkul] = useState((schools[0] && schools[0].id) || 'pano')
  const baglar = useRef({})
  useEffect(() => listenTahtalar(setListe, (e) => say('Tahta listesi okunamadı: ' + e)), [])
  if (!gizli) return <div className="p-body"><Kasa onAc={setGizli} say={say} /></div>

  const buOkul = (liste || []).filter((t) => t.okul === okul)
  const kayit = (id, k) => { if (k) baglar.current[id] = k; else delete baglar.current[id] }
  const kaydet = (yeni) => saveTahtalar(yeni).then(() => say('Kaydedildi ✓')).catch((e) => say('Kaydedilemedi: ' + (e.code || e.message)))
  const herkese = async (adi, veri) => {
    const r = await Promise.all(buOkul.map((t) => (baglar.current[t.id] ? baglar.current[t.id].komut(adi, veri).then((x) => x.ok, () => false) : false)))
    say(r.filter(Boolean).length + ' / ' + buOkul.length + ' tahtada tamam')
    return r
  }
  return (
    <div className="p-body">
      <div className="p-chips">{schools.map((s) => <button key={s.id} className={okul === s.id ? 'p-on' : ''} onClick={() => setOkul(s.id)}>{s.ad}</button>)}</div>
      {liste === null ? <p className="p-hint">Liste yükleniyor…</p> : !buOkul.length && <p className="p-hint">Bu okulda kayıtlı tahta yok. Aşağıdan ekleyin.</p>}
      {!!buOkul.length && <div className="p-btns"><button onClick={() => herkese('kilitle')}>🔒 Hepsini kilitle</button><button onClick={() => herkese('ac')}>🔓 Hepsini aç</button></div>}
      {buOkul.map((t) => <TahtaKart key={t.id} t={t} gizli={gizli} say={say} kayit={kayit} sil={(id) => kaydet(liste.filter((x) => x.id !== id))} />)}
      <TahtaEkle okul={okul} liste={liste || []} kaydet={kaydet} say={say} />
      <PinDegistir herkese={herkese} say={say} />
      <UsbAnahtar gizli={gizli} okul={okul} schools={schools} />
    </div>)
}

function TahtaEkle({ okul, liste, kaydet, say }) {
  const [metin, setMetin] = useState('')
  const ekle = () => {
    let k
    try { k = JSON.parse(metin) } catch (e) { return say('Tahtanın kurulum sonunda verdiği metni yapıştırın.') }
    if (!k || !k.tahtaId || !k.peerId || !gizliGecersizDegil(k.acikAnahtar)) return say('Eksik bilgi: tahtaId, peerId, acikAnahtar gerekli.')
    if (liste.some((t) => t.id === k.tahtaId)) return say('Bu tahta zaten listede.')
    kaydet(liste.concat({ id: k.tahtaId, okul, ad: k.ad || k.tahtaId, peerId: k.peerId, acikAnahtar: k.acikAnahtar }))
    setMetin('')
  }
  return (
    <div className="p-card p-pad">
      <div className="p-h">➕ Tahta ekle</div>
      <div className="p-fld"><label>Kurulum bilgisi (JSON)</label><textarea rows={3} value={metin} onChange={(e) => setMetin(e.target.value)} placeholder='{"tahtaId":"…","peerId":"…","acikAnahtar":"…","ad":"6-A"}' /></div>
      <div className="p-btns"><button className="p-pri" onClick={ekle}>Seçili okula ekle</button></div>
    </div>)
}
const gizliGecersizDegil = (s) => { try { return atob(String(s)).length === 32 } catch (e) { return false } }

function PinDegistir({ herkese, say }) {
  const [p1, setP1] = useState(''), [p2, setP2] = useState('')
  const degistir = async () => {
    if (!/^\d{4,8}$/.test(p1) || p1 !== p2) return say('PIN 4–8 rakam olmalı ve iki kez aynı yazılmalı.')
    if (!confirm('Bu okulun bağlı tahtalarında öğretmen PIN\'i değişecek. Bağlı olmayan tahtalar eski PIN ile kalır. Devam?')) return
    const anahtar = b64(await pinAnahtari(p1))
    await herkese('pin-degistir', { anahtar }); setP1(''); setP2('')
  }
  return (
    <details className="p-card p-pad"><summary className="p-h">🔢 Öğretmen PIN'ini değiştir</summary>
      <p className="p-hint">PIN yalnızca doğrudan bağlı (yedek hatta olmayan) tahtalara gider; yedek hat herkese açık olduğu için anahtar oradan gönderilmez.</p>
      <div className="p-fld"><label>Yeni PIN</label><input inputMode="numeric" type="password" value={p1} onChange={(e) => setP1(e.target.value)} /></div>
      <div className="p-fld"><label>Yeni PIN (tekrar)</label><input inputMode="numeric" type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
      <div className="p-btns"><button className="p-pri" onClick={degistir}>Bağlı tahtalara gönder</button></div>
    </details>)
}

function UsbAnahtar({ gizli, okul, schools }) {
  const [hepsi, setHepsi] = useState(false), [tarih, setTarih] = useState('')
  const uret = () => {
    const z = imzala({ t: 'usb', okul: hepsi ? '*' : okul, gecerlilik: tarih || null, seri: rastgeleHex(6) }, gizli)
    indir('tahta-kilit.anahtar', JSON.stringify(z))
  }
  const ad = (schools.find((s) => s.id === okul) || { ad: okul }).ad
  return (
    <details className="p-card p-pad"><summary className="p-h">🔑 USB anahtarı oluştur</summary>
      <p className="p-hint">İnen <b>tahta-kilit.anahtar</b> dosyasını USB belleğin içine kopyalayın. Bellek takılınca kilit açılır. Kaybolursa son tarihe kadar geçerli kalır; kısa tarih verin.</p>
      <label className="p-chk"><input type="checkbox" checked={hepsi} onChange={(e) => setHepsi(e.target.checked)} /> Bütün okullarda geçerli (yoksa yalnızca {ad})</label>
      <div className="p-fld"><label>Son geçerlilik tarihi (boş: süresiz)</label><input type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} /></div>
      <div className="p-btns"><button className="p-pri" onClick={uret}>Dosyayı indir</button></div>
    </details>)
}
