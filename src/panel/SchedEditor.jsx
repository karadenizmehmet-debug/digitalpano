import { useEffect, useState } from 'react'
import { Katman, useDiyalog } from './kp/ortak.jsx'
import { IHO_CLASSES, IHO_LESSONS, ihoProgram } from '../lib/ihoSample.js'
import { nMax, nOf } from '../modules/schedule.jsx'
import { addHazirProg } from '../lib/hazirProg.js'

export function SchedEditor({ data, set }) {
  const dlg = useDiyalog()
  const [sec, setSec] = useState((data.classes || []).length && (data.lessons || []).length ? 'prg' : 'cls'), [c, setC] = useState(''), [ln, setLn] = useState(''), [lk, setLk] = useState('')
  const [pc, setPc] = useState(''), [ask, setAsk] = useState(false), [wk, setWk] = useState(null), [ed, setEd] = useState(-1), [ask5, setAsk5] = useState(false)
  const classes = data.classes || [], lessons = data.lessons || [], N = nMax(data)
  const prog = data.prog || {}
  const load = () => { set({ classes: IHO_CLASSES, lessons: IHO_LESSONS, prog: ihoProgram(N), n: 8 }); setAsk(false) }
  const load5 = () => { set(addHazirProg(data, N)); setAsk5(false) }
  const cur = classes.includes(pc) ? pc : classes[0]
  const addCls = () => {
    const a = c.split(/[,\n]/).map((x) => x.trim()).filter((x) => x && !classes.includes(x))
    if (a.length) set('classes', [...classes, ...a]); setC('')
  }
  const delCls = (x) => { const p = { ...prog }; delete p[x]; set({ classes: classes.filter((y) => y !== x), prog: p }) }
  const resetLes = () => { setLn(''); setLk(''); setEd(-1) }
  const saveLes = () => {
    const n = ln.trim(), k = lk.trim(); if (!n) return
    if (ed < 0) { if (lessons.some((x) => x.n === n)) return; set('lessons', [...lessons, { n, k }]); return resetLes() }
    const old = lessons[ed].n
    if (n !== old && lessons.some((x) => x.n === n)) return
    const p = {}
    for (const c of Object.keys(prog)) p[c] = Object.fromEntries(Object.entries(prog[c] || {}).map(([i, d]) => [i, (d || []).map((x) => (x === old ? n : x))]))
    set({ lessons: lessons.map((x, i) => (i === ed ? { n, k } : x)), prog: p }); resetLes()
  }
  const editLes = (i) => { setEd(i); setLn(lessons[i].n); setLk(lessons[i].k || '') }
  const delLes = (n) => {
    const p = {}
    for (const k of Object.keys(prog)) p[k] = Object.fromEntries(Object.entries(prog[k] || {}).map(([i, d]) => [i, (d || []).map((x) => (x === n ? '' : x))]))
    set({ lessons: lessons.filter((x) => x.n !== n), prog: p })
  }
  const day = (cl, d) => { const x = (prog[cl] || [])[d] || []; return Array.from({ length: N }, (_, i) => x[i] || '') }
  const weekOf = (cl) => { const all = {}; for (let i = 0; i < 5; i++) all[i] = day(cl, i); return all }
  const saved0 = cur ? JSON.stringify(weekOf(cur)) : ''
  useEffect(() => { setWk(cur ? weekOf(cur) : null) }, [cur, saved0])
  const dirtyW = wk && JSON.stringify(wk) !== saved0
  const setCell = (d, h, v) => setWk((w) => ({ ...w, [d]: w[d].map((x, i) => (i === h ? v : x)) }))
  const saveWk = () => { set('prog', { ...prog, [cur]: wk }) }
  const pickCls = async (v) => { if (dirtyW && !(await dlg.onay({ baslik: 'Kaydedilmemiş değişiklikler silinsin mi?', tamam: 'Sil, devam et', tehlike: true }))) return; setPc(v) }
  return (
    <div className="p-sched">
      <div className="p-seg p-seg3">{[['cls', 'Sınıflar'], ['les', 'Dersler'], ['prg', 'Program']].map(([k, l]) => <button key={k} className={sec === k ? 'p-on' : ''} aria-pressed={sec === k} onClick={() => setSec(k)}>{l}</button>)}</div>
      {sec === 'cls' && (
        <div className="p-fld">
          <label>Sınıf ekle</label>
          <div className="p-slr"><input value={c} placeholder="Örn: 5/A (virgülle birden çok)" onChange={(e) => setC(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCls()} /><button className="p-pri" onClick={addCls}>Ekle</button></div>
          <div className="p-chips">{classes.map((x) => <span key={x} className="p-chip">{x}<button onClick={() => delCls(x)}>×</button></span>)}</div>
          {!classes.length && <small>Önce sınıfları ekleyin: 5/A, 5/B, 6/A…</small>}
        </div>
      )}
      {sec === 'les' && (
        <div className="p-fld">
          <div className="p-lf">
            <label>Ders Adı</label>
            <input value={ln} onChange={(e) => setLn(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveLes()} />
            <label>Dersin Kısa Adı</label>
            <input value={lk} maxLength={6} placeholder="Maksimum 6 karakter" onChange={(e) => setLk(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveLes()} />
            <div className="p-btns">
              <button className="p-pri" onClick={saveLes}>{ed < 0 ? 'Dersi kaydet' : 'Güncelle'}</button>
              {ed >= 0 && <button onClick={resetLes}>Vazgeç</button>}
            </div>
          </div>
          {lessons.length > 0 && <table className="p-lt">
            <thead><tr><th>Sıra</th><th>Ders Adı</th><th>Kısa Adı</th><th /></tr></thead>
            <tbody>{lessons.map((x, i) => <tr key={x.n} className={ed === i ? 'p-on' : ''}>
              <td>{i + 1}</td><td>{x.n}</td><td>{x.k}</td>
              <td className="p-la"><button onClick={() => editLes(i)}>Güncelle</button><button className="p-danger" onClick={() => { delLes(x.n); if (ed === i) resetLes() }}>Sil</button></td>
            </tr>)}</tbody>
          </table>}
          <small>Program kutularında ders adının ilk kelimesi görünür; panoda kısa ad görünür.</small>
        </div>
      )}
      {sec === 'prg' && (!classes.length || !lessons.length
        ? <p className="p-hint">Program için önce en az bir sınıf ve bir ders ekleyin.</p>
        : <div className="p-fld">
          <label>Sınıf</label>
          <select value={cur} onChange={(e) => pickCls(e.target.value)}>{classes.map((x) => <option key={x}>{x}</option>)}</select>
          {wk && <>
            <div className="p-wk" style={{ gridTemplateColumns: '38px repeat(5,1fr)' }}>
              <span />{['Pzt', 'Sal', 'Çar', 'Per', 'Cum'].map((d) => <b key={d}>{d}</b>)}
              {Array.from({ length: N }, (_, h) => [
                <b key={'h' + h} className="p-wh">{h + 1}</b>,
                ...[0, 1, 2, 3, 4].map((d) => (
                  h >= nOf(data, d) ? <span key={d + '-' + h} className="p-na">·</span> : <select key={d + '-' + h} value={wk[d][h] || ''} onChange={(e) => setCell(d, h, e.target.value)} className={wk[d][h] ? '' : 'p-em'}>
                    <option value="">—</option>
                    {lessons.map((x) => <option key={x.n} value={x.n}>{x.n.split(/\s+/)[0]}</option>)}
                  </select>))
              ])}
            </div>
            <div className="p-btns">
              <button className={dirtyW ? 'p-pri' : ''} disabled={!dirtyW} onClick={saveWk}>{cur} programını kaydet</button>
              <button disabled={!dirtyW} onClick={() => setWk(weekOf(cur))}>Vazgeç</button>
            </div>
            <small>{dirtyW ? '● Kaydedilmemiş değişiklik var. Kaydet\'e basınca taslağa işlenir; panoya yansıması için üstteki Yayınla\'ya basın.' : 'Her kutuda ders seçin. Listede ders adının ilk kelimesi görünür.'}</small>
          </>}
        </div>)}
      <div className="p-katmanlar p-ic"><Katman ikon="indir" renk="camgobegi" baslik="Hazır program yükle" alt="Önce onay sorar" acik={!classes.length}>
      <div className="p-fld">
        {!ask ? <button className={classes.length || lessons.length ? '' : 'p-pri'} onClick={() => (classes.length || lessons.length ? setAsk(true) : load())}>İmam hatip ortaokulu örneğini yükle</button>
          : <div className="p-btns"><button className="p-danger" onClick={load}>Evet, mevcut sınıf/ders/programın yerine yükle</button><button onClick={() => setAsk(false)}>Vazgeç</button></div>}
        {!ask5 ? <button onClick={() => setAsk5(true)}>Hazır 5–8. sınıf programını ekle</button>
          : <div className="p-btns"><button className="p-danger" onClick={load5}>Evet, 5/A–8/B programını yaz</button><button onClick={() => setAsk5(false)}>Vazgeç</button></div>}
        <small>Hazır program: gerçek 5/A–8/B ders programı (8 şube). Bu sınıfların mevcut programının yerine yazılır. Örnek düğmesi: 5–8. sınıf A/B şubeleri, tüm dersler (kısaltmalı) ve rastgele örnek program.</small>
      </div>
      </Katman></div>
    </div>
  )
}
