import { useState } from 'react'
import { Ikon } from './Ikon.jsx'
import { Mini } from './common.jsx'
import { DESIGNS, DESIGN_META, GROUPS, THEMES } from '../lib/themes.js'

// Tasarım seçimi: "Yayın Ekranı" uygun modülleri açar, diğerlerini kapatır; başka tasarıma geçince eski durum geri gelir
// Yan panelli yeni tasarımda burada hangi modüllerin açılacağını yaz (ARCHITECTURE.md → Yeni tasarım).
const SIDE_KEEP = { 12: ['weather', 'bell', 'duty', 'pray'], 13: ['duty', 'bell', 'pray', 'quote'], 14: ['duty', 'bell', 'pray', 'weather'] }

// Ayarlar → Tema ve renkler: renk paleti ve tasarım seçimi (seçici pencere dahil)
export function ThemeEditor({ draft, set, setDraft }) {
  const [pk, setPk] = useState(null)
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
  const pickTheme = (i) => { const t = THEMES[i]; set({ theme: i, bg: t[1], c1: t[2], c2: t[3], c3: t[4] }) }

  return (
    <>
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
    </>
  )
}
