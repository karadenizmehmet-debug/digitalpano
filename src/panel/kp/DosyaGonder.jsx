// Kilit-Pano: panelden tahtaya dosya gönderme (v2.46). Mehmet Karadeniz, 2026-2027
import { useRef, useState } from 'react'
import { Ikon } from '../Ikon.jsx'
import { dosyaHataYazi, dosyaSebep, panelDosyaGonder } from '../../tahta/panelDosya.js'

export function DosyaGonder({ t, d, b, say }) {
  const girdi = useRef(null), [is, setIs] = useState(null), sebep = dosyaSebep(d, t)
  const gonder = async (l) => {
    setIs({ ad: l[0].name, oran: 0 })
    try { const n = await panelDosyaGonder({ b, t, dosyalar: l, ilerle: (ad, oran) => setIs({ ad, oran }) }); say(t.ad + ': ' + (n === 1 ? l[0].name : n + ' dosya') + ' Gelen klasöründe ✓') } catch (e) { say(t.ad + ': dosya gitmedi, ' + dosyaHataYazi(e)) }
    setIs(null)
  }
  return (<>
    <button type="button" className="kp-satir" disabled={!!is} onClick={() => (sebep || !b ? say(t.ad + ': ' + (sebep || 'bağlı değil')) : girdi.current.click())}>
      <span className="kp-kutu-ik civit"><Ikon ad="yukle" boy={19} /></span><span className="kp-satir-ad"><b>Dosya gönder</b><small>{is ? 'Gönderiliyor, paneli kapatmayın' : sebep || 'Masaüstündeki Gelen klasörüne kaydedilir'}</small></span><span className="kp-ok-ikon"><Ikon ad="sag" boy={18} /></span></button>
    {is && <div className="kp-satir-ic" role="status"><small className="kp-soluk">{is.ad} · %{Math.floor(is.oran * 100)}</small><div className="kp-ilerleme"><i style={{ width: is.oran * 100 + '%' }} /></div></div>}
    <input ref={girdi} type="file" multiple hidden onChange={(e) => { const l = [...e.target.files]; e.target.value = ''; if (l.length) gonder(l) }} />
  </>)
}
