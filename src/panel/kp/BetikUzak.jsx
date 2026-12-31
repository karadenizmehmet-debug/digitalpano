// Kilit-Pano: kilitsiz (betikli) tahtada uzaktan ekran satırları (v2.90, betik 2.30.0+). Mehmet Karadeniz, 2026-2027
import { useState } from 'react'
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { paketKimligi } from '../../tahta/betikOkul.js'
import { betikUzakIste, betikUzakSebep, uzakPaketi } from '../../tahta/betikUzak.js'
import { goruntuDestekli } from '../../tahta/uzakGoruntu.js'
import { Ikon } from '../Ikon.jsx'
import { UzakEkran } from './Uzak.jsx'
import { useDiyalog } from './ortak.jsx'

export function BetikUzak({ x, ad, okul, acik, depo, surumler, kasa, ayar, say }) {
  const dlg = useDiyalog(), [kip, setKip] = useState(null), paket = uzakPaketi(surumler), sebep = betikUzakSebep({ betik: x.betik, acik, depo, paket }), kimlik = paketKimligi(okul, x.tahta)
  const ac = (k) => () => {
    if (sebep) return say(ad + ': ' + sebep)
    if (!goruntuDestekli()) return say('Bu tarayıcı görüntüyü açamıyor. Chrome ile ya da tarayıcıyı güncelleyip deneyin.')
    setKip(k)
  }
  const iste = (o) => betikUzakIste({ ...o, okul, tahta: x.tahta, gizli: kasa.gizli, paket, kayitli: (ayar.betikKutular || {})[kimlik] || null,
    anahtarYaz: (acikAnahtar) => tahtaAyarIslem((a) => ({ ...a, betikKutular: { ...(a.betikKutular || {}), [kimlik]: acikAnahtar } })),
    degistiSor: () => dlg.onay({ baslik: ad + ': tahtanın anahtarı değişmiş', tamam: 'Yeni anahtarı kabul et', tehlike: true,
      metin: 'Pardus ya da betik baştan kurulduysa bu olağandır. Kurulmadıysa kabul etmeyin: bağlantıya başkası girmeye çalışıyor olabilir.' }) })
  const satir = (k, baslik, alt, ikon) => <button type="button" className="kp-satir" onClick={ac(k)}><span className="kp-kutu-ik civit"><Ikon ad={ikon} boy={19} /></span>
    <span className="kp-satir-ad"><b>{baslik}</b><small>{sebep || alt}</small></span><span className="kp-ok-ikon"><Ikon ad="sag" boy={18} /></span></button>
  return (<>
    <div className="kp-satirlar" style={{ marginBottom: 14 }}>
      {satir('ekran', 'Yardım et', 'Tahtadaki ekran. Tahtada sorulur, isterseniz beklemezsiniz', 'tahta')}
      {satir('arka', 'Arkada bağlan', 'Tahtadaki ekran değişmez, arkada ayrı masaüstü açılır', 'duzen')}
    </div>
    {kip && <UzakEkran key={kip} iste={iste} gecilir t={{ ad }} kip={kip} kapat={() => setKip(null)} />}
  </>)
}
