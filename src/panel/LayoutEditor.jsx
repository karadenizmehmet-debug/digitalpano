import Stage from '../Stage.jsx'
import { SIDE_DSG, reflow } from '../lib/reflow.js'
import { minHOf, wantH } from '../lib/registry.js'

// Ayarlar → Düzen: yan panel modül sırası, sürükle-bırak önizleme, otomatik yerleşim.
// Seçili modül (sel) Panel'de tutulur; ekrandan çıkıp dönünce seçim korunur.
export function LayoutEditor({ draft, set, sel, setSel }) {
  return (
    <div className="p-body">
      {SIDE_DSG[draft.design] && (() => {
        const hasStrip = SIDE_DSG[draft.design].strip
        const stripM = !hasStrip || draft.stripId === 'none' ? null : draft.mods.find((m) => (draft.stripId ? m.id === draft.stripId : m.type === 'quote'))
        const side = draft.mods.filter((m) => m.type !== 'slides' && m.type !== 'clock' && m !== stripM)
        const ord = draft.sideOrder || []
        const list = [...side].sort((a, b) => { const ia = ord.indexOf(a.id), ib = ord.indexOf(b.id); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) })
        const ids = list.map((m) => m.id)
        const mv = (i, d) => { const j = i + d; if (j < 0 || j >= ids.length) return; const a = [...ids]; [a[i], a[j]] = [a[j], a[i]]; set({ sideOrder: a }) }
        const tg = (id, on) => set({ mods: draft.mods.map((m) => (m.id === id ? { ...m, active: on } : m)), sideOrder: ids })
        const pickStrip = (id) => { if (id === 'none') set({ stripId: 'none' }); else set({ stripId: id, mods: draft.mods.map((m) => (m.id === id ? { ...m, active: true } : m)) }) }
        return (
          <div className="p-card p-pad">{hasStrip && <><div className="p-h">Manşet altı şeridi</div>
            <small>Manşetin altındaki boşlukta görünecek modül:</small>
            <select value={stripM ? stripM.id : 'none'} onChange={(e) => pickStrip(e.target.value)}>
              <option value="none">(Boş bırak)</option>
              {draft.mods.filter((m) => m.type !== 'slides' && m.type !== 'clock').map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select></>}
            <div className="p-h" style={{ marginTop: hasStrip ? 14 : 0 }}>Yan panel modülleri</div>
            <small>İşaretlediğiniz modüller yan panelde yukarıdan aşağıya bu sırayla görünür. Çok modül seçerseniz birbirine sıkışır.</small>
            {list.map((m, i) => (
              <div key={m.id} className="p-slr" style={{ padding: '6px 0' }}>
                <label className="p-chk" style={{ flex: 1 }}><input type="checkbox" checked={m.active !== false} onChange={(e) => tg(m.id, e.target.checked)} /> {m.title}</label>
                <button onClick={() => mv(i, -1)} disabled={i === 0}>▲</button><button onClick={() => mv(i, 1)} disabled={i === list.length - 1}>▼</button>
              </div>))}
          </div>)
      })()}
      <div className="p-pvwrap">
        <Stage preview cfg={draft}
          edit={SIDE_DSG[draft.design] ? undefined : { sel, onSelect: setSel, onChange: (mods) => set({ mods }) }} />
      </div>
      {SIDE_DSG[draft.design] ? <p className="p-hint">Bu tasarımda yerleşim otomatiktir: yukarıdaki önizleme panoda göründüğü gibidir. Modülleri üstteki kutudan açıp kapatın ve ▲▼ ile sıralayın. Elle sürükleme için başka bir tasarım seçin (Klasik gibi).</p> : <>
      <p className="p-hint">Modülü sürükleyip taşıyın, sağ alt köşedeki turuncu kareden boyutlandırın (boyutlandırdığınız modülün yüksekliği korunur). Bırakınca sütuna oturur{draft.autoFlow === false ? '' : ' ve boşluklar otomatik düzenlenir'}.</p>
      <label className="p-chk"><input type="checkbox" checked={draft.autoFlow !== false} onChange={(e) => set({ autoFlow: e.target.checked })} /> Otomatik yerleşim</label>
      <div className="p-btns">
        <button onClick={() => { const mods = draft.mods.map((m) => { const c = { ...m }; delete c.fixH; return c }); reflow(mods, null, minHOf, wantH); set({ mods }) }}>Hepsini otomatik düzenle</button>
        <button onClick={() => { const mods = draft.mods.map((m) => { const c = { ...m }; delete c.fixH; if (c.type !== 'slides' && c.type !== 'clock') c.showTitle = true; return c }); reflow(mods, null, minHOf, wantH); set({ mods }) }}>Tüm başlıkları göster</button>
      </div>
      {sel && draft.mods.find((m) => m.id === sel) && (
        <div className="p-btns">
          <b>{draft.mods.find((m) => m.id === sel).title}</b>
          <button onClick={() => { const m = draft.mods.find((x) => x.id === sel); set({ mods: draft.mods.map((x) => (x.id === sel ? { ...x, active: !m.active } : x)) }) }}>
            {draft.mods.find((m) => m.id === sel).active ? 'Gizle' : 'Göster'}
          </button>
        </div>
      )}
      </>}
    </div>
  )
}
