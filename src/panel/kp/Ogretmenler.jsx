// Kilit-Pano: öğretmen davetleri, başvurular ve onaylı öğretmenler. Mehmet Karadeniz, 2026-2027
// Onaydan önce panelde görünen parmak izi öğretmenin telefonundakiyle yüz yüze karşılaştırılır
// (QR'ı her öğrenci görebildiği için başkası öğretmen adıyla başvurabilir).
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { tahtaAyarIslem, basvuruGuncelle, basvuruOlustur, davetYaz, davetSil, listenDavetler } from '../../lib/firebase.js'
import { onayPaketi, sonrakiNo, anaParmak } from '../../tahta/onay.js'
import { davetOlustur } from '../../tahta/davet.js'
import { parmakIzi } from '../../tahta/ogretmen.js'
import { b64, rastgele } from './yardim.js'
import { Bos, tarih, useDiyalog } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'

// Öğretmene numara verir; okulun ana anahtarı yoksa oluşturur (başka cihazdakiyle çakışmasın diye işlemle).
async function numaraVer(okul, kasa, kasaKaydet, say) {
  let k = kasa, yeniAna = null, no = 0
  if (!k.ana[okul]) yeniAna = b64(rastgele(32))
  await tahtaAyarIslem(async (a) => {
    const kayitli = a.anaParmak && a.anaParmak[okul]
    const iz = await anaParmak(yeniAna || k.ana[okul])
    if (kayitli && kayitli !== iz) throw new Error(yeniAna ? 'Bu okulun ana anahtarı başka bir cihazda oluşturulmuş. O cihazdan anahtar yedeğini indirip bu cihaza yükleyin.' : 'Bu cihazdaki ana anahtar okulun kayıtlı anahtarından farklı. Doğru anahtar yedeğini yükleyin.')
    no = sonrakiNo(a, okul)
    return { ...a, sonNo: { ...(a.sonNo || {}), [okul]: no }, anaParmak: { ...(a.anaParmak || {}), [okul]: iz } }
  })
  if (yeniAna) {
    k = { ...k, ana: { ...k.ana, [okul]: yeniAna } }
    await kasaKaydet(k)
    say('Bu okul için ana anahtar oluşturuldu. Anahtar yedeğini yeniden indirin.')
  }
  return { no, k }
}

// Davet bağlantısı: yalnız oluşturulduğu anda gösterilir (kod hiçbir yerde saklanmaz). Kaybolursa yenisi üretilir.
function DavetGoster({ d, kapat, say }) {
  const [qr, setQr] = useState(null)
  useEffect(() => { QRCode.toDataURL(d.adres, { margin: 1, width: 260 }).then(setQr, () => {}) }, [d.adres])
  const metin = d.ad + ' için Kilit-Pano bağlantısı (yalnız size özel, bir kez açılır):\n' + d.adres
  const paylas = async () => {
    if (navigator.share) { try { await navigator.share({ title: 'Kilit-Pano', text: metin }) } catch (e) {} } else kopyala()
  }
  const kopyala = async () => { try { await navigator.clipboard.writeText(metin); say('Kopyalandı ✓') } catch (e) {} }
  return (
    <div className="kp-davet" role="region" aria-label={d.ad + ' için davet bağlantısı'}>
      {qr ? <img src={qr} alt={d.ad + ' için davet QR kodu'} /> : <span />}
      <div>
        <h3>{d.ad} için davet bağlantısı</h3>
        <p className="kp-ipucu">Yalnız {d.ad} ile paylaşın. Telefonunda bir kez açınca hazır olur, bağlantı bir daha çalışmaz. <b>Bu kutuyu kapatınca bağlantı bir daha gösterilmez.</b></p>
        <input readOnly value={d.adres} onFocus={(e) => e.target.select()} aria-label="Davet adresi" style={{ marginTop: 10 }} />
        <div className="kp-eylemler">
          <button type="button" className="kp-btn kp-btn-birincil" onClick={paylas}><Ikon ad="paylas" boy={18} />Paylaş</button>
          <button type="button" className="kp-btn" onClick={kopyala}><Ikon ad="kopya" boy={18} />Kopyala</button>
          <button type="button" className="kp-btn kp-btn-sade" onClick={kapat}>Kapat</button>
        </div>
      </div>
    </div>)
}

const basHarf = (ad) => String(ad || '?').trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr')
const harfRenk = (ad) => { let h = 0; for (const c of String(ad || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'kp-bas-harf kp-bh' + (h % 5) }

export function Ogretmenler({ okul, kasa, kasaKaydet, basvurular, say }) {
  const dlg = useDiyalog()
  const [mesgul, setMesgul] = useState(false), [izler, setIzler] = useState({}), [ara, setAra] = useState('')
  const [davetAd, setDavetAd] = useState(''), [yeniDavet, setYeniDavet] = useState(null), [bekleyenDavet, setBekleyenDavet] = useState(new Set()), [acik, setAcik] = useState(null)
  useEffect(() => listenDavetler(setBekleyenDavet, (e) => say('Davetler okunamadı: ' + e)), [])
  // Davetle ekle: numara + anahtarlar panelde; kayıt basvurular'a, şifreli paket davetler'e.
  const davetEt = async (ad, eski) => {
    ad = String(ad || '').trim().replace(/\s+/g, ' ')
    if (ad.length < 3) return say('Ad soyad yazın.')
    setMesgul(true)
    try {
      // Yeni bağlantıda eski numara iptal edilir: eski bağlantıyla kurulmuş bir telefon varsa o da çalışmaz.
      if (eski) await iptalEkle(eski.no)
      const { no, k } = await numaraVer(okul, kasa, kasaKaydet, say)
      const d = await davetOlustur({ ad, okul, no, gizli: k.gizli, ana: k.ana[okul] })
      await davetYaz(d.id, d.belge)
      if (eski) {
        await basvuruGuncelle(eski.id, { no, imzaAcik: d.kayit.imzaAcik, davet: true, davetId: d.id, karar: d.kayit.karar })
        if (eski.davetId) await davetSil(eski.davetId).catch(() => {})
      } else await basvuruOlustur('davet-' + d.id.slice(0, 24), d.kayit)
      setYeniDavet({ ad, adres: d.adres }); setDavetAd('')
    } catch (e) { say('Davet oluşturulamadı: ' + (e.code || e.message)) }
    setMesgul(false)
  }
  const buOkul = basvurular.filter((b) => b.okul === okul).sort((a, b) => (a.zaman || 0) - (b.zaman || 0))
  const bekleyen = buOkul.filter((b) => b.durum === 'bekliyor'), onayli = buOkul.filter((b) => b.durum === 'onayli')
  useEffect(() => { let iptal = false; Promise.all(bekleyen.map((b) => parmakIzi(b.imzaAcik).then((p) => [b.id, p]))).then((l) => { if (!iptal) setIzler(Object.fromEntries(l)) }); return () => { iptal = true } }, [bekleyen.map((b) => b.id).join()])
  const onayla = async (b) => {
    const iz = await parmakIzi(b.imzaAcik)
    const evet = await dlg.onay({
      baslik: b.ad + ' onaylansın mı?', tamam: 'Gördüm, onayla',
      ek: <div className="kp-onay-kutusu"><small>Öğretmenin telefonundaki kod</small><span className="kp-parmak">{iz}</span></div>,
      metin: 'Bu kodu öğretmenin kendi telefonunda gördünüz mü? Kod aynı değilse onaylamayın.',
    })
    if (!evet) return
    setMesgul(true)
    try {
      const { no, k } = await numaraVer(okul, kasa, kasaKaydet, say)
      const { paket } = await onayPaketi({ basvuru: b, okul, no, gizli: k.gizli, ana: k.ana[okul] })
      await basvuruGuncelle(b.id, { durum: 'onayli', no, paket, karar: Date.now() })
      say(b.ad + ' onaylandı (no ' + no + ') ✓')
    } catch (e) { say('Onaylanamadı: ' + (e.code || e.message)) }
    setMesgul(false)
  }
  const reddet = async (b) => {
    if (!(await dlg.onay({ baslik: b.ad + ' reddedilsin mi?', metin: 'Başvuru reddedilir; telefon tahtaları açamaz.', tamam: 'Reddet', tehlike: true }))) return
    basvuruGuncelle(b.id, { durum: 'red', karar: Date.now() }).then(() => say('Reddedildi.'), (e) => say('Olmadı: ' + (e.code || e.message)))
  }
  const iptalEkle = (no) => tahtaAyarIslem((a) => {
    const eski = (a.iptal && a.iptal[okul]) || { surum: 0, nolar: [] }
    if (eski.nolar.indexOf(no) >= 0) return a
    return { ...a, iptal: { ...(a.iptal || {}), [okul]: { surum: eski.surum + 1, nolar: eski.nolar.concat(no) } } }
  })
  const iptal = async (b) => {
    if (!(await dlg.onay({ baslik: b.ad + ' için erişim kapatılsın mı?', metin: 'Telefonu artık tahtaları açamaz (tahtalar panele bağlanınca uygulanır).', tamam: 'Erişimi kapat', tehlike: true }))) return
    try {
      await iptalEkle(b.no)
      await basvuruGuncelle(b.id, { durum: 'iptal', karar: Date.now() })
      if (b.davetId) await davetSil(b.davetId).catch(() => {})
      say(b.ad + ' iptal edildi. Bağlı tahtalara gönderiliyor.')
    } catch (e) { say('Olmadı: ' + (e.code || e.message)) }
  }
  const yeniden = async (b) => {
    if (await dlg.onay({ baslik: b.ad + ' için yeni bağlantı oluşturulsun mu?', metin: 'Eski bağlantı ve onunla kurulmuş telefon çalışmaz olur, yeni numara verilir.', tamam: 'Yeni bağlantı oluştur' })) davetEt(b.ad, b)
  }
  const kucuk = ara.trim().toLocaleLowerCase('tr')
  const gorunen = kucuk ? onayli.filter((b) => (b.ad || '').toLocaleLowerCase('tr').indexOf(kucuk) >= 0) : onayli
  return (
    <div>
      <section className="kp-bolum">
        <h2><span className="kp-kutu-ik yesil"><Ikon ad="arti" boy={16} /></span>Öğretmen davet et</h2>
        <p className="kp-ipucu">Çıkan bağlantıyı öğretmene gönderin; açınca telefonu hazır olur, onay beklemez.</p>
        <div className="kp-satirform">
          <input value={davetAd} maxLength={60} placeholder="Ad soyad" aria-label="Öğretmenin adı soyadı" onChange={(e) => setDavetAd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !mesgul && davetEt(davetAd)} />
          <button type="button" className="kp-btn kp-btn-birincil" disabled={mesgul} onClick={() => davetEt(davetAd)}>{mesgul ? 'Hazırlanıyor…' : 'Davet oluştur'}</button>
        </div>
        {yeniDavet && <DavetGoster d={yeniDavet} kapat={() => setYeniDavet(null)} say={say} />}
      </section>

      {!!bekleyen.length && <section className="kp-bolum">
        <div className="kp-bolum-bas"><span className="kp-kutu-ik turuncu"><Ikon ad="saat" boy={16} /></span><h2>Onay bekleyenler</h2><span className="kp-etiket turuncu">{bekleyen.length}</span></div>
        <p className="kp-ipucu" style={{ margin: '-4px 0 10px' }}>Onaylamadan önce öğretmenin telefonundaki kodu buradakiyle yüz yüze karşılaştırın.</p>
        <div className="kp-satirlar">{bekleyen.map((b) => (
          <div key={b.id} className="kp-bekleyen">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span className={harfRenk(b.ad)} aria-hidden="true">{basHarf(b.ad)}</span><div><b>{b.ad}</b><small>{tarih(b.zaman)}</small></div></div>
            <div><small>Telefondaki kod</small><span className="kp-parmak">{izler[b.id] || '…'}</span></div>
            <div className="kp-eylemler" style={{ flex: '0 0 auto' }}>
              <button type="button" className="kp-btn kp-btn-birincil" disabled={mesgul} onClick={() => onayla(b)}>Onayla</button>
              <button type="button" className="kp-btn" onClick={() => reddet(b)}>Reddet</button>
            </div>
          </div>))}</div>
      </section>}

      <section className="kp-bolum">
        <div className="kp-bolum-bas"><span className="kp-kutu-ik"><Ikon ad="kisiler" boy={16} /></span><h2>Öğretmenler</h2><span className="kp-etiket">{onayli.length}</span></div>
        {onayli.length > 8 && <input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Öğretmen ara" aria-label="Öğretmen ara" style={{ marginBottom: 10 }} />}
        {!onayli.length ? <Bos baslik="Henüz öğretmen yok" metin="Yukarıdan ad soyad yazıp davet bağlantısı oluşturun." /> : (
          <div className="kp-satirlar">
            {gorunen.map((b) => {
              const bekliyor = b.davet && bekleyenDavet.has(b.davetId)
              return (
                <div key={b.id}>
                  <button type="button" className="kp-satir" aria-expanded={acik === b.id} onClick={() => setAcik(acik === b.id ? null : b.id)}>
                    <span className={harfRenk(b.ad)} aria-hidden="true">{basHarf(b.ad)}</span>
                    <span className="kp-satir-ad"><b>{b.ad}</b><small>No {b.no} · {b.davet ? 'davetle' : 'başvuruyla'}</small></span>
                    {bekliyor && <span className="kp-etiket turuncu">Davet açılmadı</span>}
                    <span className="kp-ok-ikon"><Ikon ad={acik === b.id ? 'asagi' : 'sag'} boy={18} /></span></button>
                  {acik === b.id && <div className="kp-satir-ic" style={{ paddingLeft: 14 }}>
                    <p className="kp-ipucu">Telefonu değiştiyse ya da tarayıcı verisi silindiyse yeni bağlantı gönderin. Eski bağlantı ve onunla kurulmuş telefon çalışmaz olur, yeni numara verilir.</p>
                    <div className="kp-eylemler" style={{ marginTop: 10 }}>
                      <button type="button" className="kp-btn" disabled={mesgul} onClick={() => yeniden(b)}><Ikon ad="baglanti" boy={18} />Bağlantıyı yeniden gönder</button>
                      <button type="button" className="kp-btn kp-btn-kirmizi" onClick={() => iptal(b)}>Erişimi kapat</button></div></div>}
                </div>)
            })}
            {!gorunen.length && <div className="kp-satir"><span className="kp-soluk">“{ara}” ile eşleşen öğretmen yok.</span></div>}
          </div>)}
      </section>
    </div>)
}
