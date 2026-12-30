// Kilit-Pano: tahta sağlığı (v2.64). Tek tahta (ayrıntıda) ve okulun açık tahtaları. Yalnız istenince sorulur, Firestore kullanılmaz.
// Mehmet Karadeniz, 2026-2027
import { useEffect, useRef, useState } from 'react'
import { acilisYazi, boyYazi, olayYazi, saglikYorum } from '../../tahta/saglik.js'
import { Katman } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'

// Uzun liste: ilk 8 satır, gerisi istenince
function Kayitlar({ baslik, l, bos }) {
  const [hepsi, setHepsi] = useState(false)
  return <><h4>{baslik}</h4>
    {l.length ? <ol>{(hepsi ? l : l.slice(0, 8)).map((o, i) => <li key={i}><small>{o.zaman}</small><b>{o.ad}</b>{o.alt && <span>{o.alt}</span>}</li>)}</ol> : <p className="kp-soluk" style={{ margin: 0 }}>{bos}</p>}
    {l.length > 8 && !hepsi && <button type="button" className="kp-btn" onClick={() => setHepsi(true)}>Hepsini göster ({l.length})</button>}</>
}

export function SaglikSonuc({ v }) {
  const y = saglikYorum(v), olay = (v.olaylar || []).map(olayYazi).filter(Boolean)
  return (
    <div className="kp-saglik">
      <ul>{y.satirlar.map((s) => <li key={s.ad} className={s.tur}><i aria-hidden="true" /><span><b>{s.ad}</b>{s.alt && <small>{s.alt}</small>}</span></li>)}</ul>
      <Kayitlar baslik="Son 7 günün takılmaları" l={olay} bos={v.izleniyor ? 'Kayıt yok.' : 'Günlük henüz başlamadı.'} />
      {Array.isArray(v.acilislar) && <Kayitlar baslik="Açılış ve kapanışlar" l={v.acilislar.map(acilisYazi).filter(Boolean)} bos="Kayıt yok." />}
      {!!(v.prog || []).length && <><h4>Bellekte en çok yer tutanlar</h4>
        <table className="kp-tablo sabit"><tbody>{v.prog.slice(0, 6).map((p) => <tr key={p.ad}><th scope="row">{p.ad}</th><td>{boyYazi(p.mb || 0)}</td><td>%{p.cpu || 0} işlemci</td></tr>)}</tbody></table></>}
    </div>)
}

// getir: ölçümü ister, veri ya da null döner (hatayı kendisi bildirir). sebep: neden istenemez.
export function SaglikBolum({ getir, sebep }) {
  const [v, setV] = useState(null), [surer, setSurer] = useState(false)
  const bak = async () => { setSurer(true); try { const r = await getir(); if (r) setV(r) } finally { setSurer(false) } }
  const y = v && saglikYorum(v)
  return (
    <Katman ikon="acil" renk="yesil" baslik="Sağlık" alt={y ? y.baslik : 'Şimdiki durum, takılma ve kapanma kayıtları'} altTur={y && y.tur !== 'iyi' ? 'kp-oz-uyari' : ''}>
      <div className="kp-saglik-ust">
        <button type="button" className="kp-btn kp-btn-birincil" disabled={surer || !!sebep} onClick={bak}>{surer ? <><i className="kp-don" aria-hidden="true" />Ölçülüyor, 10 sn kadar…</> : <><Ikon ad="yenile" boy={17} />{v ? 'Yeniden kontrol et' : 'Şimdi kontrol et'}</>}</button>
        {sebep && <small className="kp-soluk">{sebep}</small>}
      </div>
      {v && <SaglikSonuc v={v} />}
    </Katman>)
}

// tahtalar: [{ id, ad, kat, sebep, getir }]. Aynı anda 4 tahta ölçülür; sorunlular üstte.
export function TopluSaglik({ tahtalar, kapat }) {
  const [s, setS] = useState({}), kutu = useRef(null), sorulan = tahtalar.filter((t) => !t.sebep)
  useEffect(() => {
    let bitti = false
    const k = sorulan.slice(), isci = async () => { while (k.length && !bitti) { const t = k.shift(), v = await t.getir().catch(() => null); if (!bitti) setS((x) => ({ ...x, [t.id]: v || 'yok' })) } }
    for (let i = 0; i < 4; i++) isci()
    const once = document.activeElement; if (kutu.current) kutu.current.querySelector('button').focus()
    return () => { bitti = true; if (once && once.isConnected) once.focus() }
  }, [])
  const SIRA = { kotu: 0, uyari: 1, bekliyor: 2, iyi: 3, yok: 4 }
  const l = tahtalar.map((t) => { const v = s[t.id], y = v && v !== 'yok' ? saglikYorum(v) : null; return { t, v, tur: y ? y.tur : t.sebep || v === 'yok' ? 'yok' : 'bekliyor', yazi: y ? y.baslik : t.sebep || (v === 'yok' ? 'Yanıt vermedi' : 'Ölçülüyor…') } }).sort((a, b) => SIRA[a.tur] - SIRA[b.tur])
  const biten = Object.keys(s).length
  return (
    <div className="kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) kapat() }} onKeyDown={(e) => { if (e.key === 'Escape') kapat() }}>
      <div className="kp-dlg kp-diger" role="dialog" aria-modal="true" aria-labelledby="kp-saglik-baslik" ref={kutu}>
        <div className="kp-diger-bas"><h2 id="kp-saglik-baslik">Tahtaların sağlığı</h2><button type="button" className="kp-ikonbtn" aria-label="Kapat" onClick={kapat}><Ikon ad="kapat" boy={20} /></button></div>
        <p className="kp-soluk" role="status">{!sorulan.length ? 'Şu an açık ve güncel tahta yok.' : biten < sorulan.length ? biten + ' / ' + sorulan.length + ' tahta ölçüldü…' : sorulan.length + ' açık tahta ölçüldü.'}</p>
        {l.map(({ t, v, tur, yazi }) => (
          <details key={t.id} className={'kp-saglik-tahta ' + tur}>
            <summary><i aria-hidden="true" /><b>{t.ad}{t.kat && <small> {t.kat}</small>}</b><span>{yazi}</span></summary>
            {v && v !== 'yok' && <SaglikSonuc v={v} />}
          </details>))}
      </div>
    </div>)
}
