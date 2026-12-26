import { useState } from 'react'
import { useDiyalog } from './kp/ortak.jsx'
import { Ikon } from './Ikon.jsx'
import { DUR, deadOf, endOf, isoD, trD } from './common.jsx'
import { DurBar } from './Slides.jsx'

export function AnnEditor({ draft, set }) {
  const dlg = useDiyalog()
  const L = Array.isArray(draft.anns) ? draft.anns : String(draft.ticker || '').split('\n').filter((l) => l.trim()).map((l) => { const i = l.lastIndexOf('|'); return i < 0 ? { t: l.trim(), d: 0 } : { t: l.slice(0, i).trim(), d: 0, r: l.slice(i + 1).trim() } })
  const [nt, setNt] = useState(''), [nd, setNd] = useState(7), [op, setOp] = useState(-1)
  const put = (a) => set({ anns: a })
  const upd = (i, p) => put(L.map((x, k) => (k === i ? { ...x, ...p } : x)))
  const eski = L.filter(deadOf).length
  const satir = (x, i) => {
        const e = endOf(x), dead = e && e <= new Date(isoD(new Date()) + 'T00:00:00')
        const sum = (DUR.find(([a]) => a === (x.d || 0)) || [0, 'Süresiz'])[1] + (e ? (dead ? ' · süresi doldu' : ' · ' + trD(new Date(e.getTime() - 86400000)) + ' bitiş') : '')
        return (
          <div key={i} className={'p-slc' + (dead ? ' dead' : '')}>
            <div className="p-slr" onClick={() => setOp(op === i ? -1 : i)} style={{ cursor: 'pointer' }}>
              <span className="p-ttl"><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.t || '(boş)'}</b><small style={{ color: dead ? 'var(--kirmizi-y)' : 'var(--soluk)' }}>{sum}</small></span>
              <span className="p-ac-ok"><Ikon ad={op === i ? 'asagi' : 'sag'} boy={18} /></span>
            </div>
            {op === i && <>
              <textarea rows={2} value={x.t} onChange={(ev) => upd(i, { t: ev.target.value })} />
              <DurBar x={x} upd={(p) => upd(i, p)} />
              <input placeholder="Yalnızca belirli günlerde (ör. 03.11 veya 03.11-07.11)" value={x.r || ''} onChange={(ev) => upd(i, { r: ev.target.value })} />
              <div className="p-btns"><button className="p-danger" aria-label="Duyuruyu sil" onClick={async () => { if (await dlg.onay({ baslik: 'Bu duyuru silinsin mi?', metin: x.t || '', tamam: 'Sil', tehlike: true })) put(L.filter((_, k) => k !== i)) }}><Ikon ad="cop" boy={18} />Sil</button></div>
            </>}
          </div>)
  }
  return (
    <div className="p-duyuru">
      <h2 className="p-dh-baslik">Kayan yazı</h2>
      <div className="p-yaz">
        <textarea rows={2} value={nt} onChange={(e) => setNt(e.target.value)} placeholder="Yeni duyuru yaz" aria-label="Yeni duyuru" />
        <div className="p-yaz-alt">
          <select value={nd} aria-label="Yayın süresi" onChange={(e) => setNd(+e.target.value)}>{DUR.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
          <button className="p-pri" disabled={!nt.trim()} onClick={() => { put([{ t: nt.trim(), d: nd, on: isoD(new Date()) }, ...L]); setNt('') }}>Ekle</button>
        </div>
      </div>
      <div className="p-sl">
        {L.map((x, i) => !deadOf(x) && satir(x, i))}
        {!L.length && <p className="p-bos">Henüz duyuru yok.</p>}
        {eski > 0 && <details className="p-eski"><summary>Süresi dolanlar ({eski})<Ikon ad="asagi" boy={18} /></summary><div className="p-sl">{L.map((x, i) => deadOf(x) && satir(x, i))}</div></details>}
      </div>
    </div>
  )
}
