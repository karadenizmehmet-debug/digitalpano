import { useState } from 'react'
import { Field } from './Field.jsx'
import { MOD_IKON, NumIn } from './common.jsx'
import { Ikon } from './Ikon.jsx'
import { registry } from '../lib/registry.js'

export function Tiles({ mods, go }) {
  return <div className="p-tiles">{mods.map((m) => (
    <button key={m.id} className={'p-tile' + (m.active ? '' : ' p-qoff')} onClick={() => go(m.id)}>
      <span className="p-ti"><Ikon ad={MOD_IKON[m.type] || 'modul'} boy={26} /></span>
      <b>{m.title || registry[m.type]?.label}</b>
      {!m.active && <small>Kapalı</small>}
    </button>))}</div>
}

// v2.35: açık olanlar üstte, kapalılar ayrı grupta. Anahtar panoda gösterir, karta dokununca ayarı açılır.
export function ModList({ mods, go, toggle, pre = [] }) {
  const kart = (m, i) => (
    <div key={m.id} className={'p-mt' + (m.active ? '' : ' p-off')} onClick={() => go(m.id)}>
      <span className="p-mti"><Ikon ad={MOD_IKON[m.type] || 'modul'} boy={22} /></span>
      <label className="p-sw" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={m.active} aria-label={(m.title || registry[m.type]?.label) + ': panoda göster'} onChange={(e) => toggle(i, e.target.checked)} /><i />
      </label>
      <button type="button" className="p-mt-ad" onClick={(e) => { e.stopPropagation(); go(m.id) }}>{m.title || registry[m.type]?.label}</button>
    </div>)
  const grup = (ad, acik) => { const l = mods.map((m, i) => [m, i]).filter(([m]) => !!m.active === acik); return !!l.length && <><p className="p-grup">{ad}</p><div className="p-mgrid">{l.map(([m, i]) => kart(m, i))}</div></> }
  return <>{grup('Panoda görünen', true)}{grup('Kapalı', false)}
    {!!pre.length && <div className="p-ayar-liste p-ek-ayar">{pre.map((r) => <button type="button" key={r.t} className="p-ayar-satir" onClick={r.go}><span className="p-ayar-ik"><Ikon ad={r.i} boy={20} /></span><span className="p-ayar-ad">{r.t}</span><Ikon ad="sag" boy={18} /></button>)}</div>}</>
}

export function ModEditor({ m, upd, del, move, say, root, setRoot, open, setOpen, noBack }) {
  const R = registry[m.type]
  const [ask, setAsk] = useState(false)
  const setData = (k, v) => upd({ data: { ...m.data, ...(typeof k === 'object' ? k : { [k]: v }) } })
  return (
    <div className={open ? 'p-detail' : 'p-card' + (m.active ? '' : ' p-off')} id={'mod-' + m.id}>
      {!open ? (
        <div className="p-row" onClick={() => setOpen(m.id)}>
          <span className="p-nm"><b>{m.title || R?.label}</b><small>{R?.label || m.type}</small></span>
          <label className="p-sw" onClick={(e) => e.stopPropagation()}>
            <input type="checkbox" checked={m.active} onChange={(e) => upd({ active: e.target.checked })} /><i />
          </label>
          <span className="p-ar">›</span>
        </div>
      ) : (
        <div className="p-dh">
          {noBack ? <h2 className="p-dh-baslik">Manşet</h2> : <button className="p-back" onClick={() => setOpen(null)}><Ikon ad="geri" boy={16} />Modüller</button>}
          <span className="p-on-off"><small>Panoda göster</small><label className="p-sw"><input type="checkbox" aria-label="Panoda göster" checked={m.active} onChange={(e) => upd({ active: e.target.checked })} /><i /></label></span>
        </div>
      )}
      {open && (
        <div className="p-body p-dbody">
          {!noBack && <><div className="p-fld"><label>Başlık</label><input value={m.title || ''} onChange={(e) => upd({ title: e.target.value })} /></div>
          <label className="p-chk"><input type="checkbox" checked={m.showTitle !== false && (m.type !== 'slides' || m.showTitle)} onChange={(e) => upd({ showTitle: e.target.checked })} /> Başlığı göster</label></>}
          {!noBack && m.type !== 'slides' && <><label className="p-chk"><input type="checkbox" checked={!!m.fsFull} onChange={(e) => upd({ fsFull: e.target.checked })} /> Aralıklı tam ekran göster (Öne Çıkan ayarlarıyla)</label>
          {m.fsFull && <div className="p-fld"><label>Tam ekranda kalma süresi (sn) — boşsa Öne Çıkan'daki süre</label><NumIn min="2" value={m.fsSec || ''} onChange={(e) => upd({ fsSec: +e.target.value || 0 })} /></div>}</>}
          {(R?.fields || []).filter((f) => !(noBack && m.type === 'slides' && f[1] !== 'slides')).map((f) => <Field key={f[0]} f={f} data={m.data} set={setData} say={say} root={root} setRoot={setRoot} />)}
          {!noBack && <details className="p-adv"><summary>Gelişmiş (boyut, renk, konum)</summary>
          <label className="p-chk" style={{ marginTop: 10 }}><input type="checkbox" checked={!!m.fixH} onChange={(e) => upd({ fixH: e.target.checked })} /> Yüksekliği sabitle (otomatik yerleşim değiştirmesin)</label>
          <div className="p-fld"><label>Yazı boyutu (%)</label><NumIn value={m.fs || 100} onChange={(e) => upd({ fs: +e.target.value })} /></div>
          <div className="p-fld"><label>Renk</label><input type="color" value={m.color || '#0f9b8e'} onChange={(e) => upd({ color: e.target.value })} /></div>
          <div className="p-pos">
            {['x', 'y', 'w', 'h'].map((k) => <div key={k} className="p-fld"><label>{k.toUpperCase()}</label><NumIn value={m[k]} onChange={(e) => upd({ [k]: +e.target.value })} /></div>)}
          </div>
          </details>}
          {!noBack && <div className="p-btns p-delrow">
            {!ask ? <button className="p-danger" onClick={() => setAsk(true)}>Modülü sil</button>
              : <><button className="p-danger" onClick={() => { del(); setOpen(null) }}>Evet, sil</button><button onClick={() => setAsk(false)}>Vazgeç</button></>}
          </div>}
        </div>
      )}
    </div>
  )
}
