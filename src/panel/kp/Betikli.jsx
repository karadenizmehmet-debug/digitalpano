// Kilit-Pano: kilitsiz (yalnız betikli) okul, v2.19. Mehmet Karadeniz, 2026-2027
// Bu okulda kilit yok; Tahta Ayar betiği (2.5.0+) açılışta panelin imzalı okul paketini bir kez okur ve uygular.
// 1) Kurulum dosyası: seçilen betiğe okul ve panelin açık anahtarı gömülür, USB'den kurulur.
// 2) Okul paketi: adımlar, yer imleri, sistem güncellemesi, isteğe bağlı yeni betik. "Gönder" sürümü bir artırır.
// 3) Tahtalar: paketi uygulayan tahtaların yazdığı sonuç (yalnız iş yapınca yazılır; Firestore yükü küçük).
import { useEffect, useRef, useState } from 'react'
import { betikDurumlari, betikPaketOku, betikPaketYaz, tahtaAyarIslem } from '../../lib/firebase.js'
import { acikAnahtar } from '../../tahta/onay.js'
import { ADIMLAR, SONUC_AD } from '../../tahta/betik.js'
import { BETIKLI_SURUM, AZAMI_PAKET_BETIK, betikDosyaSurum, betikPaketYap, durumCoz, kurulumBetigiYap } from '../../tahta/betikOkul.js'
import { useDiyalog, tarih } from './ortak.jsx'
import { YerImleriDuzen } from './TahtaAyar.jsx'
import { Ikon } from '../Ikon.jsx'

const metinIndir = (ad, metin) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([metin], { type: 'text/x-shellscript' })); a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
const ADIM_AD = Object.fromEntries(ADIMLAR)

function paketOzet(z) {
  try {
    const g = JSON.parse(z).govde, p = []
    if (g.betik) p.push('betik v' + g.betik.surum)
    if (Array.isArray(g.yerImleri)) p.push(g.yerImleri.length + ' yer imi')
    if (g.adimlar && g.adimlar.length) p.push(g.adimlar.map((a) => ADIM_AD[a] || a).join(', '))
    if (g.sistem) p.push('sistem güncellemesi')
    return { surum: g.surum, zaman: g.zaman, yazi: p.join(' · ') }
  } catch (e) { return null }
}

export function BetikliOkul({ okul, okulAdi, kasa, ayar, say }) {
  const dlg = useDiyalog()
  const [paket, setPaket] = useState(undefined), [tahtalar, setTahtalar] = useState(null), [surer, setSurer] = useState(false)
  const [yer, setYer] = useState(null)
  const kurDosya = useRef(null), paketDosya = useRef(null)
  const [kurAd, setKurAd] = useState(''), [paketAd, setPaketAd] = useState('')
  const okulKimligi = /^[a-z0-9-]{1,40}$/.test(okul)

  const yukle = async () => {
    try { setPaket(await betikPaketOku(okul)) } catch (e) { setPaket(null); say('Paket okunamadı: ' + (e.code || e.message)) }
    try { setTahtalar((await betikDurumlari(okul)).map(durumCoz).filter(Boolean).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))) } catch (e) { setTahtalar([]); say('Tahta sonuçları okunamadı: ' + (e.code || e.message)) }
  }
  useEffect(() => { setPaket(undefined); setTahtalar(null); yukle() }, [okul])

  const kurulumIndir = async () => {
    const f = kurDosya.current
    if (!f) return say('Önce Tahta Ayar betiğini (tahta-kurulum.sh, v' + BETIKLI_SURUM + '+) seçin.')
    try {
      const metin = await f.text()
      metinIndir('tahta-kurulum.sh', kurulumBetigiYap(metin, okul, acikAnahtar(kasa.gizli)))
      say('Kurulum dosyası indi: ' + okulAdi + ' için. USB\'den "Aracı tahtaya kur" seçili kurun.')
    } catch (e) { say(e.message) }
  }

  const gonder = async () => {
    const imler = (ayar.yerImleri && ayar.yerImleri[okul]) || null
    const f = paketDosya.current
    let dosya = null, dosyaSurum = null
    if (f) {
      if (!f.size || f.size > AZAMI_PAKET_BETIK) return say('Betik 600 KB\'tan büyük olamaz.')
      dosya = new Uint8Array(await f.arrayBuffer()); dosyaSurum = betikDosyaSurum(new TextDecoder().decode(dosya.subarray(0, 1024)))
      if (!dosyaSurum) return say('Seçilen dosya Tahta Ayar betiği değil.')
    }
    const ekler = [{ deger: 'sistem', ad: 'Sistemi güncelle (Pardus/ETAP)' }]
    if (imler) ekler.unshift({ deger: 'imler', ad: 'Yer imleri (' + imler.length + ')' })
    const r = await dlg.form({ baslik: okulAdi + ': okul paketi gönderilsin mi?', tamam: 'Gönder',
      metin: 'Tahtalar bir sonraki açılışta paketi bir kez uygular. Yeniden başlatma yapılmaz.' + (dosya ? ' Pakette betik v' + dosyaSurum + ' var; daha eski betikli tahtalar önce onu kurar.' : ''),
      alanlar: [
        { ad: 'adimlar', tur: 'kutular', etiket: 'Ayar adımları', deger: [], secenekler: ADIMLAR.map(([a, ad]) => ({ deger: a, ad })) },
        { ad: 'ekler', tur: 'kutular', etiket: 'Ayrıca', deger: [], secenekler: ekler }] })
    if (!r) return
    setSurer(true)
    try {
      const once = await betikPaketOku(okul), onceki = once && paketOzet(once.zarf)
      const alanlar = await betikPaketYap({ okul, surum: ((onceki && onceki.surum) || 0) + 1, adimlar: r.adimlar, yerImleri: r.ekler.includes('imler') ? imler : null, sistem: r.ekler.includes('sistem'), dosya }, kasa.gizli)
      await betikPaketYaz(okul, alanlar)
      say('Paket gönderildi ✓ Tahtalar bir sonraki açılışta uygular.')
      await yukle()
    } catch (e) { say('Gönderilemedi: ' + (e.code || e.message)) } finally { setSurer(false) }
  }
  const yerKaydet = async (l) => {
    try { await tahtaAyarIslem((a) => ({ ...a, yerImleri: { ...(a.yerImleri || {}), [okul]: l } })); setYer(null); say('Yer imi listesi kaydedildi. Pakete eklemek için Gönder\'de seçin.') }
    catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }

  if (!okulKimligi) return <section className="kp-bolum"><div className="kp-yuzey ic"><p className="kp-uyari">Bu okulun kimliği ({okul}) betikli okul için uygun değil.</p></div></section>
  const oz = paket && paketOzet(paket.zarf)
  const imSayi = ((ayar.yerImleri && ayar.yerImleri[okul]) || []).length
  return (
    <>
      <section className="kp-bolum"><h2><span className="kp-kutu-ik civit"><Ikon ad="indir" boy={16} /></span>Kurulum</h2><div className="kp-yuzey ic">
        <p className="kp-ipucu" style={{ marginBottom: 12 }}>{okulAdi} okulunda kilit kurulmaz. Tahta Ayar betiğini (v{BETIKLI_SURUM} ya da sonrası) seçin; okul bilgisi ve panelin açık anahtarı eklenmiş kurulum dosyası iner. Tahtada USB'den "Aracı tahtaya kur" seçili <b>Kur</b>. Tahta adı yazarsanız aşağıdaki listede o ad görünür.</p>
        <label className="kp-dosya"><input type="file" accept=".sh,text/x-shellscript,application/x-sh" onChange={(e) => { kurDosya.current = e.target.files[0] || null; setKurAd(kurDosya.current ? kurDosya.current.name : '') }} />
          <span className="kp-btn">Betik seç</span><span>{kurAd || 'Seçilmedi'}</span></label>
        <div className="kp-eylemler" style={{ marginTop: 10 }}><button type="button" className="kp-btn kp-btn-birincil" onClick={kurulumIndir}><Ikon ad="indir" boy={18} />Kurulum dosyasını indir</button></div>
      </div></section>

      <section className="kp-bolum"><h2><span className="kp-kutu-ik yesil"><Ikon ad="yukle" boy={16} /></span>Okul paketi</h2><div className="kp-yuzey ic">
        <p className="kp-ipucu" style={{ marginBottom: 12 }}>Seçtikleriniz imzalanıp tek pakette gider. Tahtalar bir sonraki açılışta bir kez uygular; siz yeniden gönderene kadar bir daha uygulamaz.</p>
        <p role="status" style={{ margin: '0 0 12px' }}>{paket === undefined ? 'Okunuyor…' : oz ? <><b>Son paket {oz.surum}</b> · {tarih(oz.zaman)}{oz.yazi ? ' · ' + oz.yazi : ''}</> : 'Henüz paket gönderilmedi.'}</p>
        <div className="kp-eylemler" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="kp-btn" onClick={() => setYer((ayar.yerImleri && ayar.yerImleri[okul]) || [])}><Ikon ad="liste" boy={18} />Yer imleri ({imSayi})</button>
          <label className="kp-dosya" style={{ margin: 0 }}><input type="file" accept=".sh,text/x-shellscript,application/x-sh" onChange={(e) => { paketDosya.current = e.target.files[0] || null; setPaketAd(paketDosya.current ? paketDosya.current.name : '') }} />
            <span className="kp-btn">Yeni betik (isteğe bağlı)</span><span>{paketAd || 'Seçilmedi'}</span></label>
          {paketAd && <button type="button" className="kp-btn kp-btn-sade" onClick={() => { paketDosya.current = null; setPaketAd('') }}>Betiği çıkar</button>}
          <button type="button" className="kp-btn kp-btn-birincil" disabled={surer} onClick={gonder}>{surer ? 'Gönderiliyor…' : 'Gönder…'}</button>
        </div>
      </div></section>

      <section className="kp-bolum"><div className="kp-bolum-bas"><h2><span className="kp-kutu-ik camgobegi"><Ikon ad="tahta" boy={16} /></span>Tahtalar</h2>
        <button type="button" className="kp-btn kp-btn-sade" onClick={yukle}><Ikon ad="yenile" boy={18} />Yenile</button></div>
        {tahtalar === null ? <p className="kp-soluk">Okunuyor…</p> : !tahtalar.length ? <p className="kp-soluk">Henüz paket uygulayan tahta yok. Tahta paketi ilk uyguladığında burada görünür.</p> : (
          <div className="kp-tablo-kap"><table className="kp-tablo"><thead><tr><th>Tahta</th><th>Betik</th><th>Paket</th><th>Sonuç</th><th>Zaman</th></tr></thead><tbody>
            {tahtalar.map((t) => (
              <tr key={t.tahta}>
                <td><b>{t.ad}</b><br /><small className="kp-soluk kp-mono">{t.tahta}</small></td>
                <td>v{t.betik}</td>
                <td>{t.paket ?? '—'}{oz && t.paket !== null && t.paket < oz.surum ? <><br /><span className="kp-etiket turuncu">yeni paket bekliyor</span></> : null}</td>
                <td><span className={'kp-etiket ' + (t.sonuc === 'hata' ? 'kirmizi' : t.sonuc === 'uyari' ? 'turuncu' : 'yesil')}>{SONUC_AD[t.sonuc] || t.sonuc}</span>
                  {t.paketSayisi !== null ? <> · {t.paketSayisi} paket</> : null}{t.yenidenBaslat ? <><br /><span className="kp-etiket turuncu">yeniden başlatma bekliyor</span></> : null}
                  {t.ozet && <><br /><small>{t.ozet}</small></>}</td>
                <td>{t.zaman ? tarih(t.zaman) : '—'}</td>
              </tr>))}
          </tbody></table></div>)}
      </section>
      {yer && <YerImleriDuzen ad={okulAdi} ilk={yer} gonder={yerKaydet} kapat={() => setYer(null)} tamamYazi="Kaydet" metin="Okulun yer imi listesi. Kaydettikten sonra pakete eklemek için Gönder penceresinde Yer imleri kutusunu işaretleyin." />}
    </>)
}
