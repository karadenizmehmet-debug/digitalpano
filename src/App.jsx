import { Component, Suspense, lazy, useEffect, useLayoutEffect, useState } from 'react'
import { listenConfig, fetchServerConfig, okulAyarla, okulDinle, OKUL } from './lib/firebase.js'
import Stage from './Stage.jsx'

// Panel kodu yalnızca #/panel açılınca indirilir; pano ekranı (eski PC) onu hiç yüklemez.
// Yeni sürüm yayınlanınca eski parça dosyası silinir; indirilemezse sayfa bir kez yenilenir.
const Panel = lazy(() => import('./Panel.jsx').then((m) => { try { sessionStorage.removeItem('pnlRetry') } catch {} return m }, (e) => {
  let again = false
  try { again = !sessionStorage.getItem('pnlRetry'); sessionStorage.setItem('pnlRetry', '1') } catch {}
  if (again) { location.reload(); return new Promise(() => {}) }
  throw e
}))

// Panelde beklenmeyen hata: beyaz ekran yerine hatayı ve "Yenile"yi gösterir (sorunu bulabilmek için).
class PanelHata extends Component {
  constructor(p) { super(p); this.state = { hata: null } }
  static getDerivedStateFromError(hata) { return { hata } }
  componentDidCatch(hata, bilgi) { console.error('Panel hatası:', hata, bilgi && bilgi.componentStack) }
  render() {
    const h = this.state.hata
    if (!h) return this.props.children
    return (
      <div className="pnl" style={{ padding: 20 }}>
        <h2 style={{ margin: '0 0 8px' }}>Panel bir hatayla karşılaştı</h2>
        <p>Sayfayı yenileyin. Sorun sürerse bu ekranın görüntüsünü gönderin.</p>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: '#f1f3f5', padding: 10, borderRadius: 6 }}>{String(h && (h.stack || h.message || h)).slice(0, 1500)}</pre>
        <button onClick={() => location.reload()} style={{ padding: '10px 16px' }}>Yenile</button>
      </div>)
  }
}

// Önce adresin hangi okula ait olduğu bulunur (adres değişmiş olabilir), sonra o okulun ayarı dinlenir.
export default function App() {
  const [id, setId] = useState(null)
  // Panel okulu bir kez bulur: açık okulun adresi panelden değiştirilince düzenleme ekranı kapanmasın. Pano canlı dinler.
  useEffect(() => {
    let bitti = false
    const un = okulDinle((x) => { if (bitti) return; if (x) okulAyarla(x); setId(x); if (x && location.hash.startsWith('#/panel')) bitti = true })
    return () => un()
  }, [])
  if (id === '') return <Bekle>{'Bu adreste kayıtlı pano yok: /' + OKUL}</Bekle>
  return id ? <Okul key={id} /> : <Bekle>{location.hash.startsWith('#/panel') ? 'Panel yükleniyor…' : 'Pano yükleniyor…'}</Bekle>
}

const Bekle = ({ children }) => <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888', font: '600 24px sans-serif' }}>{children}</div>

function Okul() {
  const [cfg, setCfg] = useState(null)  // yerleşik varsayılan yok: pano yalnızca Firestore'daki (ya da önbellekteki) ayarla çizilir
  const [loaded, setLoaded] = useState(false)  // ilk veri (önbellek ya da sunucu) geldi
  const [fresh, setFresh] = useState(false)    // sunucudan doğrulanmış güncel ayar
  const [err, setErr] = useState('')
  const [hash, setHash] = useState(location.hash)
  // Pano ekranı (TV) günlerce açık kalır: yeni sürümler gelsin diye gece 03:00'te bir kez sayfayı yeniler
  useEffect(() => {
    const t0 = Date.now()
    const id = setInterval(() => {
      const n = new Date()
      if (!location.hash.startsWith('#/panel') && n.getHours() === 3 && n.getMinutes() < 2 && Date.now() - t0 > 3600e3) location.reload()
    }, 30000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => { const h = () => setHash(location.hash); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, [])
  useEffect(() => {
    const un = listenConfig((d, meta) => {
      if (d) setCfg(d)
      if (d || !meta.fromCache) setLoaded(true)  // boş önbellek "belge yok" der; sunucu doğrulamadan yüklendi sayma
      if (!meta.fromCache) setFresh(true)
    })
    return () => un()
  }, [])
  // Panel için: sunucudan doğrulanana kadar (başarısızsa 5 sn'de bir yeniden deneyerek) bekle
  useEffect(() => {
    if (fresh) return
    let dead = false, id
    const go = () => fetchServerConfig().then((d) => { if (dead) return; if (d) setCfg(d); setLoaded(true); setFresh(true); setErr('') })
      .catch((e) => { if (!dead) { setErr(e.code || e.message || String(e)); id = setTimeout(go, 5000) } })
    go()
    return () => { dead = true; clearTimeout(id) }
  }, [fresh])
  const isPanel = hash.startsWith('#/panel')
  // Tahta kilit ekranında (iframe) pano ayarı gelince ve dakikada bir "hazırım" der; gelmezse tahta sade ekrana geçer.
  useEffect(() => {
    if (isPanel || !cfg || window.parent === window) return
    const de = () => { try { window.parent.postMessage({ tahtaKilit: 'pano-hazir' }, '*') } catch (e) {} }
    de(); const id = setInterval(de, 60000)
    return () => clearInterval(id)
  }, [isPanel, !!cfg])
  // Sayfa modu, ölçek hesabından ÖNCE ayarlanmalı
  useLayoutEffect(() => {
    document.body.classList.toggle('disp', !isPanel)
    document.body.classList.toggle('panelbody', isPanel)
    scrollTo(0, 0)
  }, [isPanel])
  // Ayar gelmeden pano çizilmez: eski/varsayılan tasarım hiç görünmez
  if (!isPanel && !cfg) return <Bekle>{fresh ? 'Bu adreste kayıtlı pano yok' + (OKUL ? ': /' + OKUL : '') : err ? 'Sunucuya bağlanılıyor…' : 'Pano yükleniyor…'}</Bekle>
  return isPanel ? <PanelHata><Suspense fallback={<div className="pnl"><p>Panel yükleniyor…</p></div>}><Panel cfg={cfg} loaded={loaded} fresh={fresh} err={err} /></Suspense></PanelHata> : <Stage key="display" cfg={cfg} />
}
