// Kilit-Pano: USB bellekler — tanıtılanların listesi, iptal ve bu bilgisayarda (Chrome/Edge) tanıtma. Mehmet Karadeniz, 2026-2027
// Tarayıcı belleğin seri numarasını okuyamaz ve gizli bölgeye yazamaz: jeton seriye bağlanmaz,
// gizli bölge kopyasını tahta ilk kullanımda kendisi ekler.
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { jetonMetni, usbJetonYap } from '../../tahta/usb.js'
import { usbKaydiAc, usbKaydiSil, usbSor } from './yardim.js'
import { Bos, tarih, useDiyalog } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'

export function UsbBellekler({ gizli, okul, schools, ayar, say }) {
  const dlg = useDiyalog()
  const usbler = ayar.usbler || {}
  const nolar = Object.keys(usbler).map(Number).sort((a, b) => b - a)
  const etkin = nolar.filter((n) => !usbler[n].iptal), iptalli = nolar.filter((n) => usbler[n].iptal)
  const okulAdi = (o) => (o === '*' ? 'Bütün okullar' : (schools.find((s) => s.id === o) || { ad: o }).ad)
  const pcTanit = async () => {
    if (!window.showDirectoryPicker) return say('Bu tarayıcı belleğe yazamıyor. Bilgisayarda Chrome ya da Edge ile açın ya da belleği bir tahtada tanıtın.')
    let klasor
    try { klasor = await window.showDirectoryPicker({ mode: 'readwrite' }) } catch (e) { return }
    const s = await usbSor(dlg, schools, okul)
    if (!s) return
    let no = 0
    try {
      no = await usbKaydiAc({ ad: s.ad, okul: s.okul, seri: '', yol: 'pc' })
      const metin = jetonMetni(usbJetonYap({ okul: s.okul, seri: '', belgeNo: no }, gizli))
      const yaz = async (k, ad) => { const f = await k.getFileHandle(ad, { create: true }); const w = await f.createWritable(); await w.write(metin); await w.close() }
      await yaz(klasor, 'TAHTA-KILIT-ANAHTAR.txt')
      let ikinci = true
      try { await yaz(await klasor.getDirectoryHandle('.tahta-kilit', { create: true }), 'anahtar.txt') } catch (e) { ikinci = false }
      say(s.ad + ' tanıtıldı (USB #' + no + ', ' + (ikinci ? '2' : '1') + ' dosya). Gizli bölge kopyası ilk tahtada eklenir ✓')
    } catch (e) {
      if (no) await usbKaydiSil(no).catch(() => {})
      say('Belleğe yazılamadı: ' + e.message)
    }
  }
  const iptal = async (no) => {
    if (!(await dlg.onay({ baslik: (usbler[no].ad || 'USB #' + no) + ' belleği iptal edilsin mi?', metin: 'Bellek artık tahtaları açmaz. Tahtalar panele bağlandıkça uygulanır.', tamam: 'İptal et', tehlike: true }))) return
    try {
      await tahtaAyarIslem((a) => {
        const u = (a.usbler || {})[no]
        if (!u || u.iptal) return a
        return { ...a, usbIptalSurum: (a.usbIptalSurum || 0) + 1, usbler: { ...a.usbler, [no]: { ...u, iptal: true } } }
      })
      say('İptal edildi. Bağlı tahtalara gönderiliyor.')
    } catch (e) { say('Olmadı: ' + (e.code || e.message)) }
  }
  const tablo = (l, eylem) => (
    <div className="kp-tablo-kap"><table className="kp-tablo">
      <thead><tr><th>Bellek</th><th className="kp-k">Kapsam</th><th className="kp-k">Seri</th><th className="kp-k">Tanıtma</th>{eylem && <th />}</tr></thead>
      <tbody>{l.map((n) => {
        const u = usbler[n]
        return (
          <tr key={n}>
            <td><div className="kp-ad-hucre"><span className={'kp-kutu-ik ' + (u.iptal ? 'kirmizi' : 'mor')}><Ikon ad="usb" boy={18} /></span><span><b>{u.ad}</b> <span className="kp-soluk kp-mono">#{n}</span>
              <small className="kp-mob">{okulAdi(u.okul)} · {u.seri ? 'seri ' + u.seri : 'seriye bağlı değil'} · {tarih(u.zaman)}</small></span></div></td>
            <td className="kp-k">{okulAdi(u.okul)}</td>
            <td className="kp-k">{u.seri ? <span className="kp-mono">{u.seri}</span> : <span className="kp-etiket turuncu">Seriye bağlı değil</span>}</td>
            <td className="kp-k"><span className="kp-mono">{tarih(u.zaman)}</span> <span className="kp-soluk">· {u.yol === 'pc' ? 'bilgisayarda' : 'tahtada'}</span></td>
            {eylem && <td className="kp-c-eylem sag"><button type="button" className="kp-btn kp-btn-sade kp-btn-kirmizi" onClick={() => iptal(n)}>İptal et</button></td>}
          </tr>)
      })}</tbody></table></div>)
  return (
    <div>
      <section className="kp-bolum">
        <div className="kp-bolum-bas"><span className="kp-kutu-ik mor"><Ikon ad="usb" boy={16} /></span><h2>USB bellekler</h2><span className="kp-etiket">{etkin.length}</span>
          <button type="button" className="kp-btn" onClick={pcTanit}><Ikon ad="usb" boy={18} />Bu bilgisayarda tanıt</button></div>
        <details className="kp-nasil"><summary>En güvenli yol hangisi?</summary>
          <p>Belleği bir tahtaya takıp tahta ayrıntısında <b>USB bellek tanıt</b>'a basın: bellek seri numarasına bağlanır, kopyası çalışmaz. Bilgisayarda tanıtılan bellek seriye bağlanmaz (Chrome ya da Edge gerekir).</p></details>
        {etkin.length ? tablo(etkin, true) : <Bos baslik="Tanıtılmış bellek yok" metin="Bir tahtanın ayrıntısından ya da bu bilgisayardan bellek tanıtın." />}
      </section>
      {!!iptalli.length && <details className="kp-katli">
        <summary><Ikon ad="asagi" boy={16} />İptal edilenler ({iptalli.length})</summary>
        {tablo(iptalli, false)}
      </details>}
    </div>)
}
