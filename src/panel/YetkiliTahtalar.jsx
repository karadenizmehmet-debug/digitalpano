// Sınırlı kullanıcının (idareci) Tahtalar ekranı (v2.86). Mehmet Karadeniz, 2026-2027
// Kişi kendi anahtarıyla imzalar, tahta izin belgesini kendisi denetler (tahta/yetkili.js); buradaki gizleme yalnız kolaylıktır.
// Ayar eşitlemez, Firestore'a yazmaz. Göreceği tahtaları ve izinlerini yönetici kendi kaydına yazar (tahta/panelYetki.js).
import { useEffect, useRef, useState } from 'react'
import { tahtaBaglan } from '../tahta/baglanti.js'
import { baglanmaGecikmesi, sonAcikMi, sonAcikYaz } from '../tahta/sonAcik.js'
import { yetkiliBilir } from '../tahta/panelYetki.js'
import { BASLATMA_MS, SEBEP_YAZI, baslatilabilir, baslatmaPlani } from '../tahta/uyandir.js'
import { acanYazi, kalanYazi } from '../tahta/usb.js'
import { AcDugmesi, Bildirim, Bos, DURUM_IKON, DiyalogSaglayici, SURELER, UstBant, acmaVerisi, bagli, durumBilgi, kalanSn, okulSor, onceYazi, tarih, useDiyalog } from './kp/ortak.jsx'
import { YOL, sonOkulOku, sonOkulYaz } from './kp/yardim.js'
import { TahtaKart, olayDurumu } from './Tahtalar.jsx'
import { Ikon } from './Ikon.jsx'

const ESKI = { tur: 'uyari', baslik: 'Güncelleme gerekli', alt: 'Bu tahta yetkinizi henüz tanımıyor. Yönetici güncelleyince kullanabilirsiniz.', kisa: 'güncelleme gerekli' }

// Görünmez bağlantı: tahta başına bir tane
function Bag({ t, sira, yetki, kayit, durumYaz }) {
  useEffect(() => {
    const oncelikli = sonAcikMi(t.id)
    const k = tahtaBaglan(t, { gizli: yetki.gizli, belge: yetki.belge, oncelikli, gecikmeMs: baglanmaGecikmesi(sira, oncelikli), olay: (o) => {
      if (o.tur === 'baglandi' || o.tur === 'hata') sonAcikYaz(t.id, o.tur === 'baglandi')
      durumYaz(t.id, (x) => olayDurumu(x, o))
    } })
    kayit(t.id, k)
    return () => { k.kapat(); kayit(t.id, null) }
  }, [t.peerId, t.acikAnahtar, yetki.no, yetki.gizli])
  return null
}

function Ayrinti({ t, d, izin, adlar, usbler, kom, kayitAl, dene, baslat, baslatSebep, geri }) {
  const dlg = useDiyalog(), [kayitlar, setKayitlar] = useState(null)
  const db = durumBilgi(d), acik = db.tur === 'acik', b = bagli(d), tanir = yetkiliBilir(d)
  const buyuk = acik ? kalanYazi(kalanSn(d)).replace(/^süresiz$/, 'Süresiz açık') : db.ad
  const mesaj = async () => {
    const m = await dlg.sor({ baslik: t.ad + ' tahtasına mesaj', etiket: 'Mesaj', coksatir: true, max: 500, tamam: 'Gönder', ipucu: 'Tahtada 15 saniye görünür.' })
    if (m) kom(t, 'mesaj', { metin: m.slice(0, 500), sn: 15 })
  }
  const onayli = async (adi, o) => { if (await dlg.onay({ ...o, tehlike: true })) kom(t, adi) }
  const hizli = [
    izin.mesaj && ['mesaj', 'Mesaj', mesaj],
    izin.ekran && ['karart', 'Karart', () => kom(t, 'ekran-kapat')],
    izin.ekran && ['gunes', 'Uyandır', () => kom(t, 'ekran-ac')],
    izin.guc && ['yenile', 'Yeniden başlat', () => onayli('yeniden-baslat', { baslik: t.ad + ' yeniden başlatılsın mı?', metin: 'Tahta kapanıp açılır; açık oturum kapanır.', tamam: 'Yeniden başlat' })],
    izin.guc && ['guc', 'Kapat', () => onayli('kapat', { baslik: t.ad + ' kapatılsın mı?', metin: 'Tahta tamamen kapanır.', tamam: 'Tahtayı kapat' })],
  ].filter(Boolean)
  const kimAdi = (k) => {
    if (k && k.indexOf('no:') === 0) return adlar[t.okul + ':' + k.slice(3)] || 'Öğretmen ' + k.slice(3)
    const m = k && /^USB #(\d+)/.exec(k), u = m && usbler[m[1]]
    return u ? u.ad + ' (' + k + ')' : k || '—'
  }
  const kayitGetir = async () => { if (kayitlar) return setKayitlar(null); const l = await kayitAl(t); if (l) setKayitlar(l) }
  return (
    <section className="kp-detay" aria-label={t.ad + ' ayrıntısı'}>
      <div className="kp-detay-bas">
        <button type="button" className="kp-ikonbtn" onClick={geri} aria-label="Listeye dön"><Ikon ad="geri" boy={20} /></button>
        <h2>{t.ad}<small>{t.kat && t.kat + ' · '}{b ? 'Bağlı' : d.durum}{d.surum ? ' · sürüm ' + d.surum : ''}</small></h2>
      </div>
      <div className="kp-detay-ic">
        <div className={'kp-buyuk-durum ' + db.tur}>
          <span className={'kp-tahta-ik ' + db.tur}><Ikon ad={DURUM_IKON[db.tur]} boy={24} /></span>
          <div><em>{acik ? 'AÇIK' : db.tur === 'yok' ? 'BAĞLANTI YOK' : db.tur === 'baglaniyor' ? 'BAĞLANIYOR' : 'DURUM'}</em><b>{buyuk}</b>
            {acik && d.acan && <small>{acanYazi(d.acan, t.okul, adlar, usbler)} açtı</small>}
            {!b && <small>{d.alindi ? 'Son durum ' + onceYazi(d.alindi) + ' alındı. ' : ''}Tahta kapalı ya da internetsiz olabilir; panel kendiliğinden yeniden dener.</small>}</div>
        </div>
        {b && d.alindi && !tanir && <p className="kp-uyari">{ESKI.alt}</p>}
        <div className="kp-detay-eylem">
          {!b ? <>
            {d.baslatildi ? <span className="kp-bekliyor" role="status"><i className="kp-don" aria-hidden="true" />Başlatılıyor, bir iki dakika sürebilir…</span>
              : izin.baslat && !baslatSebep && db.tur === 'yok' && <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={() => baslat([t])}><Ikon ad="guc" boy={18} />Uzaktan başlat</button>}
            <button type="button" className="kp-btn kp-btn-buyuk" disabled={!!d.deneniyor} onClick={() => dene(t)}>{d.deneniyor ? 'Deneniyor…' : <><Ikon ad="yenile" boy={18} />Şimdi dene</>}</button>
            {izin.baslat && baslatSebep && db.tur === 'yok' && <small className="kp-soluk">Uzaktan başlatılamaz. {SEBEP_YAZI[baslatSebep]}.</small>}</>
          : tanir && <>
            {izin.kilitle && acik && <button type="button" className="kp-btn kp-btn-kilitle kp-btn-buyuk" onClick={() => kom(t, 'kilitle')}><Ikon ad="kilit" boy={18} />Şimdi kilitle</button>}
            {izin.ac && <AcDugmesi etiket={acik ? 'Yeni süre' : 'Aç'} birincil={!acik} buyuk ac={(dk) => kom(t, 'ac', acmaVerisi(dk))} />}</>}
        </div>
        {!!hizli.length && <div className="kp-hizli" style={{ gridTemplateColumns: 'repeat(' + hizli.length + ',minmax(0,1fr))' }}>
          {hizli.map(([ik, ad, f]) => <button type="button" key={ad} className={ik === 'guc' ? 'kirmizi' : ik === 'karart' && b && d.karanlik ? 'secili' : undefined} disabled={!b || !tanir} onClick={f}><span><Ikon ad={ik} boy={21} /></span>{ad}</button>)}
        </div>}
        {izin.kayit && <div className="kp-satirlar">
          <button type="button" className="kp-satir" disabled={!b || !tanir} aria-expanded={!!kayitlar} onClick={kayitGetir}><span className="kp-kutu-ik"><Ikon ad="liste" boy={19} /></span><span className="kp-satir-ad"><b>Açılış kaydı</b><small>Son 30 açılış: kim, ne zaman, nasıl</small></span><span className="kp-ok-ikon"><Ikon ad={kayitlar ? 'asagi' : 'sag'} boy={18} /></span></button>
          {kayitlar && <div className="kp-satir-ic" style={{ paddingLeft: 14 }}>{!kayitlar.length ? <small className="kp-soluk">Kayıt yok.</small> : (
            <table className="kp-tablo sabit"><thead><tr><th>Zaman</th><th>Yol</th><th>Kim</th></tr></thead>
              <tbody>{kayitlar.slice(0, 30).map((k, i) => <tr key={i}><td>{tarih(k.zaman)}</td><td>{YOL[k.yol] || k.yol}</td><td>{kimAdi(k.kim)}</td></tr>)}</tbody></table>)}</div>}
        </div>}
      </div>
    </section>)
}

function Ekran({ me, schools, say, msg, surum, dark, temaDegistir, paylas, kullanici, panoyaGec, cikis }) {
  const dlg = useDiyalog(), yetki = me.tahtaYetki, veri = me.tahtaListe || {}, adlar = veri.adlar || {}, usbler = veri.usbler || {}
  const okullar = schools.filter((s) => yetki.belge.govde.okullar.includes(s.id))
  const [okul0, setOkul0] = useState(sonOkulOku), okul = okullar.some((s) => s.id === okul0) ? okul0 : (okullar[0] || {}).id
  const [durumlar, setDurumlar] = useState({}), [detayId, setDetayId] = useState(null), [, setTik] = useState(0)
  const baglar = useRef({}), durumRef = useRef({}); durumRef.current = durumlar
  const izin = Object.fromEntries(yetki.izinler.map((k) => [k, true]))
  const hepsi = veri.tahtalar || [], liste = hepsi.filter((t) => t.okul === okul).sort((a, b) => a.ad.localeCompare(b.ad, 'tr', { numeric: true }))
  const aglar = Object.fromEntries(hepsi.filter((t) => t.ag).map((t) => [t.id, t.ag]))
  const dur = (id) => durumlar[id] || { durum: 'bağlanıyor' }, okulAdi = (okullar.find((s) => s.id === okul) || { ad: '' }).ad
  const kayit = (id, k) => { if (k) baglar.current[id] = k; else delete baglar.current[id] }
  const durumYaz = (id, f) => setDurumlar((x) => ({ ...x, [id]: f(x[id] || { durum: 'bağlanıyor' }) }))
  useEffect(() => { const z = setInterval(() => setTik((x) => x + 1), 10000); return () => clearInterval(z) }, [])
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') Object.values(baglar.current).forEach((b) => b.yenidenDene()) }
    document.addEventListener('visibilitychange', f); window.addEventListener('online', f)
    return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('online', f) }
  }, [])
  const kom = async (t, adi, v = {}) => {
    const k = baglar.current[t.id]
    if (!k || !yetkiliBilir(dur(t.id))) { say(t.ad + ': ' + (bagli(dur(t.id)) ? 'güncelleme gerekli, yöneticiye bildirin.' : 'bağlı değil')); return null }
    try {
      const r = await k.komut(adi, v)
      if (adi !== 'kayitlar' || !r.ok) say(t.ad + ': ' + (r.ok ? ({ ac: 'açıldı', kilitle: 'kilitlendi' }[adi] || 'tamam') + ' ✓' : 'olmadı'))
      if (r.ok && /^ekran-/.test(adi)) durumYaz(t.id, (x) => ({ ...x, karanlik: adi === 'ekran-kapat' }))
      return r
    } catch (e) { say(t.ad + ': ' + e.message); return null }
  }
  const kayitAl = async (t) => { const r = await kom(t, 'kayitlar'); return r && r.ok && r.veri ? r.veri.kayitlar.slice().reverse() : null }
  const herkese = async (adi, v) => {
    const h = liste.filter((t) => bagli(dur(t.id)) && yetkiliBilir(dur(t.id)))
    if (!h.length) return say('Bağlı tahta yok, komut gitmedi.')
    const r = await Promise.all(h.map((t) => baglar.current[t.id].komut(adi, v).then((x) => x.ok, () => false)))
    say(r.filter(Boolean).length + ' / ' + liste.length + ' tahtada tamam')
  }
  const hepsiniAc = async () => {
    const dk = await dlg.sec({ baslik: 'Bütün tahtalar açılsın mı?', metin: okulAdi + ' okulundaki bağlı tahtalar açılacak.', etiket: 'Açık kalma süresi', tamam: 'Aç', deger: SURELER[0][0], secenekler: SURELER.map(([d, a]) => ({ deger: d, ad: a, alt: d ? undefined : 'Elle kilitlenene kadar açık kalır' })) })
    if (dk !== null) herkese('ac', acmaVerisi(dk))
  }
  const dene = (t) => { const k = baglar.current[t.id]; if (k) { durumYaz(t.id, (x) => ({ ...x, deneniyor: true })); k.yenidenDene() } }
  // Uyandırma paketini aynı okuldaki açık ve yetkiyi tanıyan bir tahta yollar.
  const gonderenler = Object.fromEntries(Object.entries(durumlar).filter(([, d]) => yetkiliBilir(d))), sebep = (t) => baslatilabilir(t, hepsi, gonderenler, aglar).sebep
  const baslat = async ([t]) => {
    const p = baslatmaPlani([t], hepsi, gonderenler, aglar)
    if (!p.isler.length) return say(t.ad + ': uzaktan başlatılamaz. ' + SEBEP_YAZI[p.olmayan[0].sebep] + '.')
    const r = await Promise.all(p.isler.map((is) => baglar.current[is.gonderen].komut('uyandir', { macler: is.macler }).then((x) => x.ok, () => false)))
    if (!r.some(Boolean)) return say(t.ad + ': komut gönderilemedi.')
    say('✓ ' + t.ad + ': başlatma komutu gitti.')
    durumYaz(t.id, (x) => (bagli(x) ? x : { ...x, deneniyor: false, baslatildi: Date.now() }))
    const son = Date.now() + BASLATMA_MS
    const tur = () => {
      const d = durumRef.current[t.id]
      if (!d || !d.baslatildi || bagli(d) || !baglar.current[t.id]) return
      if (Date.now() >= son) { durumYaz(t.id, (x) => ({ ...x, baslatildi: null })); return say(t.ad + ' başlatıldı ama bağlanmadı. Yöneticiye bildirin.') }
      baglar.current[t.id].yenidenDene(); setTimeout(tur, 15000)
    }
    setTimeout(tur, 30000)
  }
  const okulDegistir = async () => { const o = await okulSor(dlg, okullar, okul); if (o) { sonOkulYaz(o); setOkul0(o); setDetayId(null) } }
  const detay = liste.find((t) => t.id === detayId), acikSayi = liste.filter((t) => durumBilgi(dur(t.id)).tur === 'acik').length
  const okulIc = <><span className="kp-okul-ik"><Ikon ad="okul" boy={20} /></span><b>{okulAdi}</b></>
  return (
    <>
      <UstBant marka="Kilit-Pano" surum={'panel ' + surum} bolum="tahtalar" bolumSec={panoyaGec && ((b) => b === 'pano' && panoyaGec())} dark={dark} temaDegistir={temaDegistir} paylas={paylas} kullanici={kullanici}
        menu={[{ ad: 'Panoyu yeni sekmede aç', ikon: 'tv', href: '#/', yeni: true }, { ad: 'Çıkış yap', ikon: 'cikis', f: cikis }]} />
      {hepsi.map((t, i) => <Bag key={t.id} t={t} sira={i} yetki={yetki} kayit={kayit} durumYaz={durumYaz} />)}
      <div className="kp-cerceve kp-tek">
        <main className="kp-govde">
          {okullar.length > 1 ? <button type="button" className="kp-okul" onClick={okulDegistir} aria-label={'Okul: ' + okulAdi + '. Değiştirmek için dokunun'}>{okulIc}<span className="kp-okul-sec">Değiştir</span></button> : <p className="kp-okul">{okulIc}</p>}
          <div className={'kp-ikili' + (detay ? ' detayli' : '')}>
            <div className="kp-liste-alani">
              {!liste.length ? <Bos baslik="Bu okulda görebileceğiniz tahta yok" metin="Yeni tahta eklenince yönetici paneli açtığında burada görünür." /> : <>
                <p className="kp-sayfa-alt">{liste.length} tahta · {acikSayi} açık</p>
                {(izin.kilitle || izin.ac) && <div className="kp-ust-satir"><div className="kp-toplu">
                  {izin.kilitle && <button type="button" className="kp-btn kp-btn-kilitle kp-btn-buyuk" onClick={() => herkese('kilitle', {})}><Ikon ad="kilit" boy={20} />Hepsini kilitle</button>}
                  {izin.ac && <button type="button" className="kp-btn kp-btn-ac kp-btn-buyuk" onClick={hepsiniAc}><Ikon ad="kilitAcik" boy={20} />Hepsini aç</button>}
                </div></div>}
                <ul className="kp-izgara" aria-label="Tahtalar">
                  {liste.map((t) => { const d = dur(t.id), tanir = yetkiliBilir(d), s = sebep(t); return (
                    <TahtaKart key={t.id} t={t} d={d} kat={t.kat} adlar={adlar} usbler={usbler} izin={{ kilitle: tanir && izin.kilitle, ac: tanir && izin.ac, baslat: izin.baslat }} uyg={bagli(d) && d.alindi && !tanir ? ESKI : null}
                      detay={setDetayId} basili={setDetayId} aktif={detayId === t.id} hizli={(x, adi, dk) => kom(x, adi, adi === 'ac' ? acmaVerisi(dk) : {})}
                      baslat={!s && baslat} baslatOlmaz={() => { say(t.ad + ': uzaktan başlatılamaz. ' + SEBEP_YAZI[s] + '.'); dene(t) }} />) })}
                </ul></>}
            </div>
            {detay && <Ayrinti key={detay.id} t={detay} d={dur(detay.id)} izin={izin} adlar={adlar} usbler={usbler} kom={kom} kayitAl={kayitAl} dene={dene} baslat={baslat} baslatSebep={sebep(detay)} geri={() => setDetayId(null)} />}
          </div>
        </main>
      </div>
      <Bildirim msg={msg} kapat={() => say('')} />
    </>)
}

export function YetkiliTahtalar(p) {
  return <div className="kp-app kp-ui"><DiyalogSaglayici><Ekran {...p} /></DiyalogSaglayici></div>
}
