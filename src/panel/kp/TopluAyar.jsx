// Kilit-Pano: Tahta ayarlarını çok tahtaya gönderme (deneme tahtası kapısı), v2.16. Mehmet Karadeniz, 2026-2027
// Önce tek deneme tahtası; orada sorunsuz biterse "Hepsine gönder" açılır. Tahtalar sırayla ve yalnız kilitliyken alır,
// ilk hatada yayılım durur. Firestore'a yeni okuma yok: sonuç tahtanın imzalı durumundan okunur. İş bu tarayıcıda saklanır.
import { useEffect, useRef, useState } from 'react'
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { ADIMLAR, AZAMI_BETIK, betikManifestoYap, betikSurumOku, duzenYazi, gonderilirDuzen } from '../../tahta/betik.js'
import { YAYILIM_KOMUT, HAL_AD, denemeAdayi, hepsineGonder, kalanlarlaSurdur, yayilimDurum, yayilimGonderiyor, yayilimHal, yayilimKoptu, yayilimOzet, yayilimSiradaki, yayilimYanit, yeniYayilim } from '../../tahta/yayilim.js'
import { topluGonderen, topluYenilenir } from '../../tahta/toplu.js'
import { yayilimKaydet, yayilimOku } from '../../tahta/topluKayit.js'
import { useDiyalog } from './ortak.jsx'
import { YerImleriDuzen } from './TahtaAyar.jsx'

const TUR_AD = { uygula: 'Ayarları uygula', 'yer-imleri': 'Yer imleri', paket: 'Betik sürümü', sistem: 'Sistem güncellemesi', masaustu: 'Masaüstü düzeni' }
const DENEME_ANAHTAR = 'kp-deneme:'

export function useYayilim({ baglar, durumlar, setDurumlar, kasa, ayar, okul, say, topluRef }) {
  const dlg = useDiyalog()
  const ref = useRef(null), durumRef = useRef(durumlar), dosya = useRef(null), dosyaCoz = useRef(null)
  const [is, setIs] = useState(null), [yer, setYer] = useState(null)
  durumRef.current = durumlar
  const yaz = (f) => {
    const once = ref.current, y = f(once)
    ref.current = y; setIs(y && { ...y })
    // Yalnız gönderen değiştiyse yazılmaz (paket 2 MB'a kadar).
    if (!y || !once || y.sonuc !== once.sonuc || y.asama !== once.asama || y.bekleyen !== once.bekleyen) yayilimKaydet(y)
  }
  const mesgul = () => !!(ref.current && (ref.current.gonderen || Object.keys(ref.current.bekleyen).length))

  const ilerlet = async () => {
    const x = ref.current
    if (!x || topluGonderen(topluRef.current)) return
    const id = yayilimSiradaki(x, durumRef.current), b = id && baglar.current[id]
    if (!b) return
    const d0 = durumRef.current[id]
    yaz((y) => yayilimGonderiyor(y, id))
    let r = null, hata = null
    try {
      r = x.tur === 'paket'
        ? await b.guncellemeGonder(x.buf, x.manifesto, (o) => setDurumlar((s) => ({ ...s, [id]: { ...(s[id] || {}), ilerleme: Math.round(o * 100) } })), 'ayar-guncelle')
        : await b.komut(YAYILIM_KOMUT[x.tur], x.veri || {})
    } catch (e) { hata = e.message }
    if (x.tur === 'paket') setDurumlar((s) => ({ ...s, [id]: { ...(s[id] || {}), ilerleme: null } }))
    if (!ref.current || ref.current.gonderen !== id) return   // durduruldu
    yaz((y) => (hata ? yayilimKoptu(y, id, hata) : yayilimYanit(y, id, r, d0, Date.now())))
    setTimeout(ilerlet, 0)
  }

  // Panel yenilenince yarım kalan iş geri gelir.
  useEffect(() => { yayilimOku().then((x) => { if (x && !ref.current) { ref.current = x; setIs({ ...x }) } }) }, [])
  // Durum geldi: tahtada çalışan işin sonucu okunur, sıradaki tahta denenir.
  useEffect(() => {
    const x = ref.current
    if (!x) return
    if (Object.keys(x.bekleyen).length) { const y = yayilimDurum(x, durumlar, Date.now()); if (y !== x) yaz(() => y) }
    if (!ref.current.gonderen) ilerlet()
  }, [durumlar])
  // Tahta sustuysa da sonuç beklemesi süre aşımıyla biter (yalnız iş tahtadayken).
  const bekliyor = !!(is && Object.keys(is.bekleyen).length)
  useEffect(() => {
    if (!bekliyor) return
    const z = setInterval(() => { const x = ref.current; if (!x) return; const y = yayilimDurum(x, durumRef.current, Date.now()); if (y !== x) { yaz(() => y); ilerlet() } }, 30000)
    return () => clearInterval(z)
  }, [bekliyor])
  useEffect(() => {
    if (!is) return
    const uyar = (e) => { if (ref.current && ref.current.gonderen) { e.preventDefault(); e.returnValue = '' } }
    addEventListener('beforeunload', uyar); return () => removeEventListener('beforeunload', uyar)
  }, [!!is])

  const dosyaSec = () => new Promise((coz) => { dosyaCoz.current = coz; dosya.current.value = ''; dosya.current.click() })
  const dosyaBitti = (f) => { const c = dosyaCoz.current; dosyaCoz.current = null; if (c) c(f || null) }

  const baslat = async (hedef) => {
    if (ref.current) return say(ref.current.okul === okul ? 'Önceki tahta ayarları işi sürüyor.' : 'Başka okulda tahta ayarları işi sürüyor. O bitince ya da kapatılınca başlatın.')
    if (!topluYenilenir(topluRef.current[okul])) return say('Kilit güncellemesi gönderilirken başlatılamaz.')
    if (!hedef.length) return
    const kd = gonderilirDuzen(ayar, okul)
    const tur = await dlg.sec({ baslik: 'Tahta ayarları: ' + hedef.length + ' tahta', tamam: 'Devam', etiket: 'Ne gönderilsin?',
      metin: 'Önce seçeceğiniz tek deneme tahtasına gider. Orada sorunsuz biterse öteki tahtalara gönderebilirsiniz. Hata olursa yayılım durur.',
      secenekler: [
        { deger: 'uygula', ad: 'Ayarları uygula', alt: 'Tarayıcılar, varsayılan tarayıcı, klasörler, temizlik, saat' },
        { deger: 'yer-imleri', ad: 'Yer imleri', alt: 'Okulun yer imi listesi' },
        ...(kd ? [{ deger: 'masaustu', ad: 'Masaüstü düzeni', alt: duzenYazi(kd) + '; tahta yeniden başlayınca yerleşir' }] : []),
        { deger: 'paket', ad: 'Betik sürümü gönder', alt: 'tahta-kurulum.sh' },
        { deger: 'sistem', ad: 'Sistemi güncelle', alt: 'Pardus/ETAP güncellemeleri; gerekirse tahta kilitliyken yeniden başlar' }] })
    if (!tur) return
    let veri = null, surum = null, buf = null, manifesto = null, ne
    if (tur === 'uygula') {
      const r = await dlg.form({ baslik: 'Hangi adımlar uygulansın?', tamam: 'Devam',
        alanlar: [{ ad: 'adimlar', tur: 'kutular', etiket: 'Adımlar', deger: ADIMLAR.map((x) => x[0]), zorunlu: true, secenekler: ADIMLAR.map(([a, ad]) => ({ deger: a, ad })) }] })
      if (!r) return
      veri = r.adimlar.length === ADIMLAR.length ? {} : { adimlar: r.adimlar }
      ne = r.adimlar.length === ADIMLAR.length ? 'Bütün adımlar' : r.adimlar.length + ' adım'
    } else if (tur === 'yer-imleri') {
      const l = await new Promise((coz) => setYer({ ilk: (ayar.yerImleri && ayar.yerImleri[okul]) || [], coz }))
      setYer(null)
      if (!l) return
      tahtaAyarIslem((a) => ({ ...a, yerImleri: { ...(a.yerImleri || {}), [okul]: l } })).catch(() => {})
      veri = { liste: l }
      ne = l.length + ' yer imi'
    } else if (tur === 'masaustu') {
      veri = { duzen: kd.duzen }
      ne = 'Masaüstü düzeni (' + duzenYazi(kd) + ')'
    } else if (tur === 'sistem') {
      veri = {}
      ne = 'Sistem güncellemesi'
    } else {
      const f = await dosyaSec()
      if (!f) return
      if (!f.size || f.size > AZAMI_BETIK) return say('Bu dosya Tahta Ayar betiği değil (boyut).')
      buf = await f.arrayBuffer(); surum = betikSurumOku(new TextDecoder().decode(buf))
      if (!surum) return say('Bu dosya Tahta Ayar betiği değil.')
      try { manifesto = await betikManifestoYap(buf, surum, kasa.gizli) } catch (e) { return say('Paket hazırlanamadı: ' + e.message) }
      ne = 'Betik v' + surum
    }
    const adaylar = hedef.filter((t) => denemeAdayi(tur, durumRef.current[t.id], surum))
    if (!adaylar.length) return say(tur === 'masaustu' ? 'Deneme için bağlı, kilidi v1.0.56 ve betiği v2.13.0 ya da sonrası bir tahta gerekli. Önce tahtaları güncelleyin.' : tur === 'sistem' ? 'Deneme için bağlı, kilidi v1.0.29 ya da sonrası ve betiği v2.4.0 ya da sonrası bir tahta gerekli.' : tur === 'paket' ? 'Deneme için bağlı, kilidi v1.0.24 ya da sonrası ve betiği v' + surum + ' öncesi (ya da betiksiz) bir tahta gerekli.' : 'Deneme için bağlı, kilidi v1.0.24 ya da sonrası ve betiği kurulu bir tahta gerekli.')
    const onceki = localStorage.getItem(DENEME_ANAHTAR + okul)
    const deneme = await dlg.sec({ baslik: 'Önce hangi tahtada denensin?', tamam: 'Denemeye gönder', etiket: 'Deneme tahtası',
      metin: ne + ' yalnız bu tahtaya gider; tahta açıksa kilitlenince. Sorunsuz biterse öteki ' + (hedef.length - 1) + ' tahtaya gönderebilirsiniz.',
      deger: adaylar.some((t) => t.id === onceki) ? onceki : adaylar[0].id,
      secenekler: adaylar.map((t) => { const d = durumRef.current[t.id]; return { deger: t.id, ad: t.ad, alt: (d.kilitli ? 'Kilitli, hemen' : 'Açık, kilitlenince') + ' · ' + (d.betik && d.betik.surum ? 'betik v' + d.betik.surum : 'betik yok') } }) })
    if (deneme === null) return
    try { localStorage.setItem(DENEME_ANAHTAR + okul, deneme) } catch (e) {}
    if (ref.current) return say('Önceki tahta ayarları işi sürüyor.')
    yaz(() => yeniYayilim({ tur, veri, surum, buf, manifesto, okul, deneme, ids: hedef.map((t) => t.id) }))
    ilerlet()
  }

  const hepsine = async (kalan) => {
    if (!(await dlg.onay({ baslik: kalan + ' tahtaya gönderilsin mi?', tamam: 'Hepsine gönder',
      metin: 'Tahtalar sırayla, birer birer alır. Açık olan kilitlenince, bağlı olmayan bağlanınca alır (bu cihazda panel açıkken). Bir tahtada hata olursa gönderim durur.' }))) return
    yaz((y) => hepsineGonder(y)); ilerlet()
  }
  const surdur = () => { yaz((y) => kalanlarlaSurdur(y)); ilerlet() }
  const durdur = () => { yaz(() => null); say('Tahta ayarları gönderimi durduruldu.') }
  const kapat = () => yaz(() => null)

  return { is, baslat, hepsine, surdur, durdur, kapat, mesgul, yer, dosya, dosyaBitti }
}

// Kart ve görünmez parçalar (dosya seçici, yer imi düzenleyici).
export function YayilimKart({ y, okul, tumu, durumlar }) {
  // Dosya penceresinde vazgeçilirse (Chrome 113+ 'cancel' olayı) bekleyen seçim kapanır.
  useEffect(() => {
    const el = y.dosya.current
    if (!el) return
    const v = () => y.dosyaBitti(null)
    el.addEventListener('cancel', v); return () => el.removeEventListener('cancel', v)
  }, [])
  const is = y.is, ad = (id) => (tumu.find((t) => t.id === id) || { ad: id }).ad
  const gizli = (
    <>
      <input ref={y.dosya} type="file" accept=".sh,text/x-shellscript,application/x-sh" hidden onChange={(e) => y.dosyaBitti(e.target.files[0])} />
      {y.yer && <YerImleriDuzen ad="Bütün tahtalar" ilk={y.yer.ilk} tamamYazi="Devam" kapat={() => y.yer.coz(null)} gonder={async (l) => y.yer.coz(l)}
        metin="Chrome ve Firefox'taki sık kullanılanlar bu listeyle değişir. Liste okulun ayarına kaydedilir; önce deneme tahtasına gider." />}
    </>)
  if (!is || is.okul !== okul) return gizli   // her okulun işi kendi sayfasında görünür
  const o = yayilimOzet(is, durumlar), hal = (id) => yayilimHal(id, durumlar[id], is)
  const baslik = 'Tahta ayarları: ' + TUR_AD[is.tur] + (is.tur === 'paket' ? ' v' + is.surum : '')
  const dh = hal(is.deneme), yuzde = (id) => (durumlar[id] && durumlar[id].ilerleme != null ? ' · %' + durumlar[id].ilerleme : '')
  const simdi = is.gonderen || Object.keys(is.bekleyen)[0]
  const liste = (f) => is.ids.filter((id) => id !== is.deneme && f(hal(id))).map(ad)
  const bekleyenler = liste((h) => h === 'acik' || h === 'bagli-degil'), atlananlar = liste((h) => h === 'eski-kilit' || h === 'betik-yok' || h === 'duzen-yok')
  const kalan = is.ids.length - 1, uyari = is.uyarilar && is.uyarilar[is.deneme]
  const sinif = is.asama === 'durdu' ? ' durdu' : is.asama === 'hazir' || o.bitti ? ' tamam' : ''
  return (
    <>
      {gizli}
      <div className={'kp-toplu-guncel kp-yayilim' + sinif} role="status">
        <div><b>{baslik}</b> {is.asama === 'hepsi' || (is.asama === 'durdu' && is.hata.asama === 'hepsi') ? <span className="kp-soluk">· {o.tamam + o.uyari + o.guncel} / {o.toplam} tamam</span> : null}</div>
        <div className="kp-yayilim-deneme"><small>Deneme: <b>{ad(is.deneme)}</b> · {HAL_AD[dh] || dh}{dh === 'gonderiliyor' ? yuzde(is.deneme) : ''}</small></div>
        {is.asama === 'deneme' && <small className="kp-soluk kp-blok">Deneme bitince öteki {kalan} tahtaya gönderebilirsiniz.</small>}
        {is.asama === 'hazir' && <small className="kp-blok">{uyari ? 'Deneme uyarıyla bitti; ayrıntı tahtanın Durum satırında. ' : 'Deneme sorunsuz bitti. '}{kalan ? 'Şimdi öteki ' + kalan + ' tahtaya gönderebilirsiniz.' : 'Başka tahta yok.'}</small>}
        {is.asama === 'hepsi' && simdi && simdi !== is.deneme && <small>{ad(simdi)} · {HAL_AD[hal(simdi)]}{yuzde(simdi)}</small>}
        {is.asama === 'durdu' && <p className="kp-uyari kirmizi" role="alert"><b>Durdu.</b> {ad(is.hata.id)}: {is.hata.yazi}. {o.gonderilmedi ? o.gonderilmedi + ' tahtaya gönderilmedi.' : ''}</p>}
        {is.asama !== 'durdu' && !!bekleyenler.length && is.asama === 'hepsi' && <small className="kp-soluk kp-blok">Bekleyen: {bekleyenler.join(', ')} (açık olan kilitlenince, bağlı olmayan bağlanınca)</small>}
        {!!atlananlar.length && is.asama !== 'deneme' && is.asama !== 'hazir' && <small className="kp-soluk kp-blok">Atlanan: {atlananlar.join(', ')} ({is.tur === 'masaustu' ? 'sürümü eski, önce güncelleyin' : 'kilit v1.0.24 öncesi ya da betik yok'})</small>}
        {o.bitti && <small className="kp-blok">Bitti{o.hata ? ', ' + o.hata + ' tahtada olmadı' : ''}.</small>}
        <div className="kp-eylemler">
          {is.asama === 'hazir' && !!kalan && <button type="button" className="kp-btn kp-btn-birincil" onClick={() => y.hepsine(kalan)}>Hepsine gönder ({kalan})</button>}
          {is.asama === 'durdu' && is.hata.asama === 'hepsi' && !!o.gonderilmedi && <button type="button" className="kp-btn" onClick={y.surdur}>Kalanlarla sürdür</button>}
          {is.asama === 'hazir' || is.asama === 'durdu' || o.bitti
            ? <button type="button" className="kp-btn" onClick={y.kapat}>Kapat</button>
            : <button type="button" className="kp-btn kp-btn-sade kp-btn-kirmizi" onClick={y.durdur}>{is.asama === 'deneme' ? 'Vazgeç' : 'Durdur'}</button>}
        </div>
      </div>
    </>)
}
