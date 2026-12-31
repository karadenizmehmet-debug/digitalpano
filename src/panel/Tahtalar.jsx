// Tahta Kilit yönetimi (yalnızca yönetici). Mehmet Karadeniz, 2026-2027
// Kumanda PeerJS / yedek hat üzerinden gider; Firestore'da yalnızca tahta listesi, ayarlar ve öğretmen başvuruları durur.
// v2.5 "Sade Kurumsal" arayüz: kabuk + Tahtalar burada; ayrıntı, öğretmenler, USB, ayarlar ve kasa kp/ altında.
import { useEffect, useRef, useState } from 'react'
import { setUserTahtaListe, listenTahtalar, saveTahtalar, listenTahtaAyar, listenBasvurular, tahtaAyarIslem, betikDurumlari, betikPaketYaz, betikTahtaSil } from '../lib/firebase.js'
import { selamTara, betikDosyaSurum, betikDosyasiAyikla, istekGonder, mesajGonder, bekleyenGonderim, yenidenZil, zilBitti, SELAM_BOS_MS, SELAM_SABIR_MS, SESSIZ_KAPALI, betikIsDurumu, adKimligi, betikAdPaketi, betikDuzenPaketi, duzenKimligi, betikAdi, betikTur, durumCoz, gidecekAdlar, gucGonder, paketKimligi, wolDestekli, wolGonder, zilCal, zilDestekli, modAyir, modFarki, selamSonucu, sessizSay, bekleyenKilit, kilitKimligi, kilitKurulumDurumu, kilitKaldirmaDurumu } from '../tahta/betikOkul.js'
import { kasaKilitle } from '../tahta/kasa.js'
import { kimlikIzi } from '../tahta/kimlik.js'
import { YENI_TAHTA_ADI, adlariDegistir, esitlemeler, ekranAyari, kurulumBilgisiCoz, kurulumMetniMi, tahtaAyarTasi, yenidenKurulumTasi } from '../tahta/onay.js'
import { tahtaBaglan } from '../tahta/baglanti.js'
import { baglanmaGecikmesi, sonAcikMi, sonAcikYaz } from '../tahta/sonAcik.js'
import { duzenTemiz, tahtaAdiTemiz } from '../tahta/protokol.js'
import { duzenKaydet, simgeSayisi, kilitIsDurumu, okulImleri, duzenBekletici, duzenBekletme, duzenYazi, duzenModYazi, duzenModuOku, gidecekDuzen, gonderilirDuzen, kayitliDuzen } from '../tahta/betik.js'
import { ozelModlar, secimAl, secimleriAl } from '../tahta/duzenDagit.js'
import { duzenSatirYazi, useDuzenDagit, useDuzenModu, useDuzenSec } from './kp/DuzenGonder.jsx'
import { iptalBirlesik, kalanYazi, acanYazi, usbGorulmeIsle, manifestoYap } from '../tahta/usb.js'
import { guncellemeDosyasi, sonSurumEkle, surumFarki, surumKarsilastir, topluGonderen, topluHal, topluOzet, topluSonraki, topluSonucYaz, topluYenilenir, topluSayi } from '../tahta/toplu.js'
import { BASLATMA_MS, SEBEP_YAZI, agAciklama, agFarki, baslatilabilir, baslatmaPlani, betikEkle } from '../tahta/uyandir.js'
import { topluKaydet, topluOku } from '../tahta/topluKayit.js'
import { yetkiliIptali, yetkiliListesi } from '../tahta/panelYetki.js'
import { kanonik } from '../tahta/kanonik.js'
import { KATLAR, binaKatlari, katGrupla, katYaz, katYazi } from '../tahta/kat.js'
import { kareUyari } from '../tahta/kareUyari.js'
import { aniUyarilari, saglikDestekli, takildiUyari } from '../tahta/saglik.js'
import { sadeYazi, yeniBetikBekler, uygulamaDurumu, eskiSayisi, surumListesi, usbPaketAdresi } from '../tahta/surumler.js'
import { KASA, kurulumOku, kurulumYaz, hatirlaYaz, sonOkulOku, sonOkulYaz } from './kp/yardim.js'
import { AcDugmesi, Bildirim, Bos, DiyalogSaglayici, SURELER, UstBant, DURUM_IKON, acmaVerisi, bagli, durumBilgi, kalanSn, okulSor, onceYazi, sureAdi, useDiyalog } from './kp/ortak.jsx'
import { Kasa } from './kp/Kasa.jsx'
import { TahtaDetay } from './kp/Detay.jsx'
import { TopluSaglik, useSaglikEsit, useSonOlcum } from './kp/Saglik.jsx'
import { BetikDetay } from './kp/BetikDetay.jsx'
import { Ogretmenler } from './kp/Ogretmenler.jsx'
import { UsbBellekler } from './kp/Usb.jsx'
import { Ayarlar } from './kp/Ayarlar.jsx'
import { useBetikGonder } from './kp/Betikli.jsx'
import { useSecimIsleri } from './kp/SecimIsleri.jsx'
import { useSurumSec } from './kp/SurumSec.jsx'
import { useYayilim, YayilimKart } from './kp/TopluAyar.jsx'
import { Ikon } from './Ikon.jsx'

// Izgarada kat başlığı (v2.63); hiçbir tahtanın katı yoksa görünmez
const katli = (liste, ayar, kimlik, ciz) => katGrupla(liste, ayar, kimlik).flatMap(([kat, l]) => [kat && <li key={'kat:' + kat} className="kp-kat-bas"><h3>{kat}</h3><span>{l.length} tahta</span></li>, ...l.map(ciz)])
// Bilgisayar görünümü (v2.84): 900 px ve üstünde okul kat kat çizilir; ayrıntı 1200 px ve üstünde hep sağdadır.
function useEkran(sorgu) {
  const [uyar, setUyar] = useState(() => matchMedia(sorgu).matches)
  useEffect(() => { const m = matchMedia(sorgu), f = () => setUyar(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [sorgu])
  return uyar
}
// katlar: [[katYazisi, tahtalar]], üst kat başta. Süzgeç çatıdadır, uymayan tahta yerinde soluk kalır.
function Bina({ cati, katlar, ciz, kilitlenir, katiKilitle, katSec }) {
  return (
    <div className="kp-bina">
      <div className="kp-cati">{cati}</div>
      {katlar.map(([kat, l]) => { const h = kilitlenir(l); return (
        <section key={kat || 'katsiz'} className={'kp-kat' + (kat === 'Bodrum kat' ? ' bodrum' : kat ? '' : ' katsiz')} aria-label={kat || 'Katı belirtilmemiş'}>
          <div className="kp-kat-ad"><h3>{kat || 'Katı belirtilmemiş'}</h3>
            {!kat ? <button type="button" className="kp-btn" onClick={katSec}>Katları seç</button> : !!h.length && <button type="button" className="kp-btn" aria-label={kat + ': ' + h.length + ' tahtayı kilitle'} onClick={() => katiKilitle(h)}><Ikon ad="kilit" boy={15} />Katı kilitle</button>}</div>
          <ul className="kp-izgara">{l.map(ciz)}</ul>
        </section>) })}
    </div>)
}
import './kilitpano.css'

// Tahta bağlantısı (görünmez): her tahta için bağlantıyı tutar, durumu üst bileşene yazar,
// bağlanınca eksik ayarları (ana anahtar, yönetici şifresi, iptaller, süreler, ekran) kendisi eşitler.
// Bağlantının nereden geçtiği: önce yerel ağ (aynı okul ağı), olmazsa internet; ikisi de olmazsa yedek hat.
export const yolYazi = (o) => o.yol === 'role' ? (o.neden === 'sunucu' ? 'Yedek hat (bağlantı sunucusuna ulaşılamadı)' : o.neden === 'dogrudan' ? 'Yedek hat (doğrudan bağlantı kurulamadı)' : 'Yedek hat') : o.ag === 'yerel' ? 'Yerel ağ' : o.ag === 'aktarici' ? 'İnternet (aktarıcı)' : 'İnternet'

// Bağlantı olayı → karttaki durum (yönetici ve sınırlı kullanıcı aynı)
export function olayDurumu(x, o) {
  if (o.tur === 'kimlik') return { ...x, kimlik: o.kart }
  if (o.tur === 'baglandi') return { ...x, kimlik: null, deneniyor: false, baslatildi: null, durum: 'bağlı', yol: yolYazi(o), surum: o.surum }
  if (o.tur === 'durum') return { ...x, durum: 'bağlı', karanlik: o.durum.ekran === false, kilitli: o.durum.kilitli, surum: o.durum.surum, bekleyenSurum: o.durum.bekleyenSurum || null, anaVar: o.durum.anaVar, adBilir: typeof o.durum.ad === 'string', ekranSurum: o.durum.ekranSurum || 0, dersSurum: typeof o.durum.dersSurum === 'number' ? o.durum.dersSurum : null, kalan: o.durum.kalan ?? null, acan: o.durum.acan || null, alindi: Date.now(), betik: o.durum.betik || null, ag: o.durum.ag || null, yansit: (o.durum.saglik && o.durum.saglik.yansit) || null, yetkiliSurum: o.durum.yetkiliSurum, bosMb: Number.isInteger(o.durum.bosMb) ? o.durum.bosMb : null }
  if (o.tur === 'koptu') return { ...x, durum: 'yeniden bağlanıyor' }
  if (o.tur === 'hata') return { ...x, deneniyor: false, sonDeneme: Date.now(), durum: o.neden === 'imza' ? 'imza tutmuyor!' : 'ulaşılamıyor' }
  return x
}

function TahtaBag({ t, sira, kasa, ayar, schools, kayit, durumYaz, denendi }) {
  const esitleniyor = useRef(false), son = useRef({}), b = useRef(null), sonDurum = useRef(null), bekleyen = useRef(false)
  son.current = { ayar, kasa, t }
  const esitle = async (durum) => {
    if (esitleniyor.current || !b.current) return
    const { ayar: a, kasa: k, t } = son.current   // bağlantı kurulduktan sonra ad değişmiş olabilir
    const okulAdi = (schools.find((x) => x.id === t.okul) || { ad: '' }).ad
    const l = esitlemeler(durum, { ana: k.ana[t.okul], yonetici: a.yonetici, iptal: iptalBirlesik(a, t.okul), yetkili: yetkiliIptali(a), sure: a.sure, ekran: ekranAyari(a, t.id, okulAdi), ders: (a.ders || {})[t.okul], duzenModu: duzenModuOku(secimAl(a, t.id, durum.betik && durum.betik.duzenSecim), t.okul, t.id) }, t)
    if (!l.length) return
    esitleniyor.current = true
    for (const [komut, veri] of l) { try { await b.current.komut(komut, veri) } catch (e) {} }
    esitleniyor.current = false
    if (bekleyen.current) { bekleyen.current = false; esitle(sonDurum.current) }   // gönderim sürerken ayar yine değişti
  }
  // Yeni eklenen tahtaya kayıtlı masaüstü düzeni (v2.49). Tahtada kaydedilmiş düzen varsa dokunulmaz. Olmazsa panel yeniden açılınca denenir.
  // Panelden dağıtılan düzen (v2.89, işaret sayı): tahtadaki düzene bakılmadan gönderilir.
  const duzenDenendi = useRef(null)
  const duzenIsle = async (durum) => {
    const { ayar: a, t } = son.current, duzen = gidecekDuzen(a, t.id, t.okul, durum)
    const isaret = (a.duzenBekler || {})[t.id]
    if (!duzen || duzenDenendi.current === isaret || !b.current) return
    duzenDenendi.current = isaret
    try {
      const r = isaret === true ? await b.current.komut('ayar-durum', {}) : { ok: true, veri: {} }
      if (!r.ok || !r.veri) return
      if (!r.veri.masaustu && !(await b.current.komut('ayar-masaustu', { duzen })).ok) return
      await tahtaAyarIslem((g) => duzenBekletme(g, t.id, isaret))
    } catch (e) {}
  }
  // Kurulum penceresinde seçilen düzen modu (1.0.80): bir kez bu tahtanın özel ayarı olur.
  const secimIsle = async (secim) => {
    const { ayar: a, t } = son.current
    if (secimAl(a, t.id, secim) !== a) try { await tahtaAyarIslem((g) => secimAl(g, t.id, secim)) } catch (e) {}
  }
  // Tahtanın bildirdiği bellekler (1.0.19): son görülme ve kopyalar kaydedilir, PC'de tanıtılan bellek seriye bağlanır.
  // Yalnız değişiklik varsa yazılır; bağlanınca ayar değişir, yeni seri listesi iptal listesiyle tahtalara gider.
  const usbIsle = async (liste) => {
    const { ayar: a, t } = son.current
    if (!Array.isArray(liste) || !liste.length || usbGorulmeIsle(a, t, liste) === a) return
    try { await tahtaAyarIslem((g) => usbGorulmeIsle(g, t, liste)) } catch (e) {}
  }
  useEffect(() => {
    // Tahtalar sırayla başlar: hepsi aynı anda yanıt verince yedek hattaki panel kutusunda çakışırlar. Son açık bilinenler önce.
    const oncelikli = sonAcikMi(t.id)
    const k = tahtaBaglan(t, { gizli: kasa.gizli, oncelikli, gecikmeMs: baglanmaGecikmesi(sira, oncelikli), olay: (o) => {
      if (o.tur === 'baglandi' || o.tur === 'hata') sonAcikYaz(t.id, o.tur === 'baglandi')
      if (o.tur === 'durum') { sonDurum.current = o.durum; esitle(o.durum); usbIsle(o.durum.usb); duzenIsle(o.durum); secimIsle(o.durum.betik && o.durum.betik.duzenSecim) }
      if (o.tur === 'baglandi' || o.tur === 'hata') denendi(son.current.t, o.tur === 'baglandi')
      durumYaz(t.id, (x) => olayDurumu(x, o))
    } })
    b.current = k; kayit(t.id, k)
    return () => { k.kapat(); kayit(t.id, null) }
  }, [t.peerId, t.acikAnahtar, t.yardimciAcik, kasa.gizli])
  // Ad ya da ayar (kilit ekranı, süreler, iptaller) panelde değişince bağlı tahtaya hemen gider; yoksa sonraki durum
  // bildirimi beklenirdi (yedek hatta 4 dk'ya kadar). Kapalı tahta bağlanınca alır.
  useEffect(() => {
    if (!sonDurum.current) return
    if (esitleniyor.current) bekleyen.current = true
    else esitle(sonDurum.current)
    duzenIsle(sonDurum.current)   // düzen şimdi dağıtıldıysa bağlı tahta beklemez
  }, [t.ad, ayar])
  return null
}

// Tahta kartı (v2.34): sınıftaki tahtanın ekranı gibi görünür. Kilitli = karanlık, açık = yeşil ve kalan süre, bağlantısız = sönük.
// Ekrana dokununca ayrıntı (seçim modunda işaretler), altındaki tek düğme o an yapılacak işi yapar.
// Karedeki aç-kapa anahtarı (v2.76): açmak 40 dk'dır, başka süre ayrıntıda. Komut giderken istenen konum soluk görünür; 10 sn'de yanıt gelmezse geri döner.
function Anahtar({ acik, ad, degistir }) {
  const [istek, setIstek] = useState(null)
  useEffect(() => { if (istek === acik) setIstek(null) }, [acik, istek])
  useEffect(() => { if (istek === null) return; const z = setTimeout(() => setIstek(null), 10000); return () => clearTimeout(z) }, [istek])
  const konum = istek === null ? acik : istek
  return <button type="button" role="switch" aria-checked={konum} disabled={istek !== null} className="kp-anahtar" aria-label={ad + (acik ? ': açık, kilitle' : ': kilitli, ' + sureAdi(40) + ' aç')} onClick={() => { setIstek(!acik); degistir(!acik) }}><i aria-hidden="true" /></button>
}
// Kapalı karenin düğmesi (v2.77): her türde aynı güç simgesi. Uzaktan başlatılamıyorsa soluktur; dokununca nedenini söyler ve tahtayı bir kez daha yoklar.
const BaslatDugmesi = ({ ad, baslat, olmaz }) => <button type="button" className={'kp-yuvarlak' + (baslat ? ' guc' : ' olmaz')} aria-label={ad + (baslat ? ': uzaktan başlat' : ': uzaktan başlatılamaz, nedenini göster')} title={baslat ? 'Uzaktan başlat' : 'Uzaktan başlatılamaz'} onClick={baslat || olmaz}><Ikon ad="guc" boy={18} /></button>
// Kalan süre halkası: 40 dk ve üstü tam halka, süresizde ∞
function Halka({ sn }) {
  const C = 100.5, oran = sn === null ? 1 : Math.max(0.04, Math.min(1, sn / 2400)), dk = sn === null ? '∞' : sn >= 6000 ? Math.floor(sn / 3600) + ' sa' : Math.ceil(sn / 60)
  return <span className="kp-halka" aria-hidden="true"><svg viewBox="0 0 38 38"><circle cx="19" cy="19" r="16" /><circle cx="19" cy="19" r="16" strokeDasharray={oran * C + ' 200'} transform="rotate(-90 19 19)" /></svg><em>{dk}</em></span>
}
// Sol üst köşedeki uyarı yuvarlakları (v2.81): üçgen sağlık, ok güncelleme. Dokunma karenindir.
const uyariYazi = (l) => l.map((u) => ', ' + u.ad).join('')
const Uyarilar = ({ l }) => !!l.length && <span className="kp-kare-uyari" aria-hidden="true">{l.map((u) => <i key={u.is} className={u.tur}><Ikon ad={u.is === 'saglik' ? 'acil' : 'yukle'} boy={13} /></i>)}</span>
// izin (v2.86): sınırlı kullanıcıda { kilitle, ac, baslat }; yöneticide null, her şey açık.
export function TahtaKart({ izin = null, soluk, baslatOlmaz, sorun, kat, t, d, uyg, adlar, usbler, secim, secili, sec, basili, detay, hizli, baslat, kimlikOnay, aktif }) {
  const tut = useBasili(() => basili(t.id))
  const db = durumBilgi(d), acik = db.tur === 'acik', uyari = kareUyari({ sorun, saglik: useSonOlcum(t.id), uyg, pardus: d.betik && d.betik.pardus })
  const isD = kilitIsDurumu(d.betik, d.kilitli)
  const acan = acik && d.acan ? acanYazi(d.acan, t.okul, adlar, usbler) : ''
  const alt = d.baslatildi ? 'bir iki dakika sürebilir' : acik ? acan
    : d.durum === 'bağlı' && isD && isD.tur === 'suruyor' ? (isD.yuzde != null ? 'güncelleniyor %' + isD.yuzde : 'ayar uygulanıyor…')
    : d.kimlik || d.deneniyor ? '' : d.sonDeneme && db.tur === 'yok' ? onceYazi(d.sonDeneme) + ' denendi' : db.tur === 'kilitli' && d.durum === 'bağlı' ? (uyg ? uyg.kisa : '') : db.tur !== 'kilitli' && d.alindi ? 'son durum ' + onceYazi(d.alindi) : ''
  const buyuk = acik ? kalanYazi(kalanSn(d)).replace(' kaldı', '').replace(/^süresiz$/, 'Süresiz') : db.ad
  return (
    <li className={'kp-tahta ' + db.tur + (secili ? ' secili' : '') + (aktif ? ' aktif' : '') + (soluk ? ' soluk' : '')}>
      <button type="button" {...tut} className="kp-ekran" aria-pressed={secim ? secili : undefined} aria-label={secim ? t.ad + ' tahtasını seç' : t.ad + ', ' + (kat ? kat + ', ' : '') + (acik ? 'açık, ' : '') + buyuk + uyariYazi(uyari) + ', ayrıntı'} onClick={() => (secim ? sec(t.id, !secili) : detay(t.id))}>
        {acik ? <Halka sn={kalanSn(d)} /> : <span className="kp-ekran-ik"><Ikon ad={DURUM_IKON[db.tur]} boy={20} /></span>}
        {secim && <span className="kp-ekran-sec">{secili && <Ikon ad="onay" boy={16} />}</span>}
        <b className={adSinifi(t.ad)}>{t.ad}</b>
        <span className="kp-ekran-alt"><strong>{buyuk}</strong>{bagli(d) && d.karanlik ? <small>ekran karartılmış</small> : alt && <small>{alt}</small>}</span>
      </button>
      {!secim && <Uyarilar l={uyari} />}
      {!secim && <div className="kp-tahta-eylem">
        {db.tur === 'baglaniyor' ? <span className="kp-yuvarlak" role="status" aria-label={db.ad}><i className="kp-don" aria-hidden="true" /></span>
          : d.kimlik && !bagli(d) ? <button type="button" className="kp-yuvarlak vurgu" aria-label={t.ad + ': yeni kimliği onayla'} title="Onayla" onClick={() => kimlikOnay(t)}><Ikon ad="onay" boy={18} /></button>
          : db.tur === 'yok' ? (!izin || izin.baslat) && <BaslatDugmesi ad={t.ad} baslat={baslat && (() => baslat([t]))} olmaz={baslatOlmaz} />
          : (!izin || (acik ? izin.kilitle : izin.ac)) && <Anahtar acik={acik} ad={t.ad} degistir={(ac) => (ac ? hizli(t, 'ac', 40) : hizli(t, 'kilitle'))} />}
      </div>}
    </li>)
}

const adSinifi = (ad) => (String(ad || '').length > 8 ? 'uzun' : undefined)
// Kilitsiz (yalnız betik) tahta kartı. Durum yedek hattan "selam"la ölçülür; kilit işi yok, düğmesi ayar gönderir.
// Karta basılı tutma (v2.57): seçim modunu açar. Kaydırma ve kısa dokunma sayılmaz; ardından gelen tıklama yutulur.
const BASILI_MS = 500
function useBasili(f) {
  const s = useRef({})
  const birak = () => { clearTimeout(s.current.z) }
  useEffect(() => birak, [])
  return {
    onPointerDown: (e) => { if (e.button) return; birak(); s.current = { x: e.clientX, y: e.clientY, z: setTimeout(() => { s.current.oldu = true; try { navigator.vibrate && navigator.vibrate(20) } catch (x) {} f() }, BASILI_MS) } },
    onPointerMove: (e) => { if (Math.hypot(e.clientX - s.current.x, e.clientY - s.current.y) > 10) birak() },
    onPointerUp: birak, onPointerCancel: birak, onPointerLeave: birak,
    onContextMenu: (e) => e.preventDefault(),
    onClickCapture: (e) => { if (s.current.oldu) { s.current.oldu = false; e.preventDefault(); e.stopPropagation() } }
  }
}

function BetikKart({ soluk, baslatOlmaz, sorun, pardus, karanlik, kat, kurulum, x, ad, secim, secili, sec, basili, is, uyg, yeniBetik, acik, detay, aktif, baslat, basliyor }) {
  const eski = !zilDestekli(x.betik), id = 'b:' + x.tahta, tut = useBasili(() => basili(id)), uyari = kareUyari({ sorun, saglik: useSonOlcum(id), uyg, pardus })
  const kuruluyor = !!kurulum && kurulum.tur === 'suruyor' && acik !== true
  const tur = eski ? 'yok' : basliyor || kuruluyor ? 'baglaniyor' : betikTur(acik), durumAd = kuruluyor ? (kurulum.kaldir ? 'Kaldırılıyor…' : 'Kuruluyor…') : basliyor ? 'Başlatılıyor…' : eski ? 'Bilinmiyor' : acik === true ? 'Açık' : acik === false ? 'Kapalı' : 'Soruluyor…'
  const son = uyg && x.sonuc === 'tamam' ? uyg.kisa : x.zaman ? 'ayar ' + onceYazi(x.zaman) + (x.sonuc === 'hata' ? ' · hata' : x.sonuc === 'uyari' ? ' · uyarı' : '') : ''
  return (
    <li className={'kp-tahta kp-kilitsiz ' + tur + (secili ? ' secili' : '') + (aktif ? ' aktif' : '') + (soluk ? ' soluk' : '')}>
      <button type="button" {...tut} className="kp-ekran" aria-pressed={secim ? secili : undefined} aria-label={secim ? ad + ' tahtasını seç' : ad + ', ' + (kat ? kat + ', ' : '') + durumAd + uyariYazi(uyari) + ', ayrıntı'} title={sadeYazi(x.ozet)} onClick={() => (secim ? sec(id, !secili) : detay(x.tahta))}>
        <span className="kp-ekran-ik"><Ikon ad={tur === 'yok' ? 'baglantiYok' : 'tahta'} boy={20} /></span>
        {secim && <span className="kp-ekran-sec">{secili && <Ikon ad="onay" boy={16} />}</span>}
        <b className={adSinifi(ad)}>{ad}</b>
        <span className="kp-ekran-alt"><strong>{durumAd}</strong><small>{kurulum && kurulum.tur === 'suruyor' ? (kurulum.kaldir ? 'kilit kaldırılıyor…' : 'kilit kuruluyor…') : basliyor ? 'bir iki dakika sürebilir' : yeniBetik && acik === false ? 'açılınca güncellenecek' : eski ? 'önce güncelleyin' : is && is.tur === 'suruyor' ? (is.yuzde != null ? 'güncelleniyor %' + is.yuzde : 'uygulanıyor…') : is && is.yarim ? 'yarıda kaldı, yeniden gönderin' : karanlik && acik === true ? 'ekran karartılmış' : is && is.tur === 'bekliyor' ? 'bekliyor: ' + (sadeYazi(is.alt).replace(/^uygulama (?=\d)/, '') || 'ayar') : son}</small></span>
      </button>
      {!secim && <Uyarilar l={uyari} />}
      {!secim && <div className="kp-tahta-eylem">{basliyor || kuruluyor ? <span className="kp-yuvarlak" role="status" aria-label={durumAd}><i className="kp-don" aria-hidden="true" /></span>
        : tur === 'yok' ? <BaslatDugmesi ad={ad} baslat={baslat} olmaz={baslatOlmaz} /> : null}</div>}
    </li>)
}

// Seyrek işler (v2.34): listenin arasında durmaz, "Diğer" düğmesinden açılan tek pencerededir.
// gruplar: [[başlık, [{ ad, alt, ikon, renk, f | href, kapali }]]]
function DigerIsler({ gruplar, kapat, baslik: ust = 'Diğer işler' }) {
  const kutu = useRef(null)
  useEffect(() => {
    const once = document.activeElement, ilk = kutu.current.querySelector('button,a'); if (ilk) ilk.focus()
    return () => { if (once && once.isConnected && document.activeElement === document.body) once.focus() }
  }, [])
  const ic = (o) => <><span className={'kp-kutu-ik ' + (o.renk || '')}><Ikon ad={o.ikon} boy={19} /></span><span className="kp-satir-ad"><b>{o.ad}</b>{o.alt && <small>{o.alt}</small>}</span></>
  return (
    <div className="kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) kapat() }} onKeyDown={(e) => { if (e.key === 'Escape') kapat() }}>
      <div className="kp-dlg kp-diger" role="dialog" aria-modal="true" aria-labelledby="kp-diger-baslik" ref={kutu}>
        <div className="kp-diger-bas"><h2 id="kp-diger-baslik">{ust}</h2><button type="button" className="kp-ikonbtn" aria-label="Kapat" onClick={kapat}><Ikon ad="kapat" boy={20} /></button></div>
        <div className="kp-diger-izgara">{gruplar.map(([baslik, l]) => { const s = l.filter(Boolean); return !!s.length && <section key={baslik}><h3>{baslik}</h3><div className="kp-satirlar">
          {s.map((o) => o.href
            ? <a key={o.ad} className="kp-satir" href={o.href} target="_blank" rel="noopener" onClick={kapat}>{ic(o)}</a>
            : <button type="button" key={o.ad} className="kp-satir" disabled={o.kapali} onClick={() => { kapat(); o.f() }}>{ic(o)}</button>)}
        </div></section> })}</div>
      </div>
    </div>)
}

// Tahta ekleme: kurulumun sonunda çıkan QR okutulur ya da kurulum-bilgi dosyasının içeriği yapıştırılır.
function TahtaEkle({ okul, okulAdi, liste, kaydet, say, kapat, hedef = null }) {
  const dlg = useDiyalog()
  const [metin, setMetin] = useState('')
  const [tara, setTara] = useState(false)
  // Baştan kurulan tahtayı eski kaydın yerine koyar; tahtaya özel ayarları da yeni kimliğe taşır.
  const yerineKoy = async (eski, r) => {
    const t = yenidenKurulumTasi(liste, eski.id, r.tahta)
    if (t.hata) return say(t.hata)
    try {
      await saveTahtalar(t.liste)
      await tahtaAyarIslem((a) => duzenBekletici(r.tahta.id !== eski.id ? tahtaAyarTasi(a, eski.id, r.tahta.id) : a, r.tahta.id))
    } catch (e) { return say('Kaydedilemedi: ' + (e.code || e.message)) }
    setMetin(''); say('✓ ' + eski.ad + ' yeniden kuruldu, bağlanıyor. Adı ve ayarları tahtaya gidecek.'); kapat()
  }
  const adSor = async (onerilen) => {
    for (;;) {
      const a = await dlg.sor({ baslik: 'Tahtanın adı', etiket: 'Ad (ör. 6-A)', deger: onerilen, max: 40, tamam: 'Ekle', ipucu: 'Kilit ekranında ve öğretmen telefonunda bu ad görünür. Sonra değiştirebilirsiniz.' })
      if (a === null) return null
      const ad = tahtaAdiTemiz(a)
      if (!ad) { await dlg.onay({ baslik: 'Ad geçersiz', iptal: false, tamam: 'Tamam', metin: 'Ad harf ya da rakam içermeli, en çok 40 karakter olmalı.' }); continue }
      if (liste.some((t) => t.okul === okul && String(t.ad).toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'))) { await dlg.onay({ baslik: ad + ' zaten var', iptal: false, tamam: 'Tamam', metin: 'Bu okulda ' + ad + ' adlı bir tahta var. Başka bir ad yazın.' }); onerilen = ad; continue }
      return ad
    }
  }
  const ekle = async (m) => {
    const r = kurulumBilgisiCoz(m, okul)
    if (r.hata) return say(r.hata)
    if (hedef) return yerineKoy(hedef, r)
    const eski = liste.find((t) => t.id === r.tahta.id)
    if (eski) {
      // Aynı kimlik, yeni anahtar: tahta aynı adla (eski kurulum) baştan kurulmuş.
      if (eski.peerId === r.tahta.peerId && eski.acikAnahtar === r.tahta.acikAnahtar && eski.yardimciAcik === r.tahta.yardimciAcik) return say(eski.ad + ' zaten listede, bilgisi aynı.')
      if (eski.ad !== r.tahta.ad) {
        const c = await dlg.sec({ baslik: 'Bu hangi tahta?', metin: 'Kurulumda ' + r.tahta.ad + ' adı verilmiş. Bu ad daha önce, şimdi ' + eski.ad + ' olan tahtayı kurarken kullanılmış.', tamam: 'Devam',
          secenekler: [{ deger: 'ayni', ad: eski.ad + ' tahtası, yeniden kuruldu', alt: 'Kaydı yenilenir, adı ' + eski.ad + ' kalır' }, { deger: 'baska', ad: 'Başka, yeni bir tahta', alt: eski.ad + ' olduğu gibi kalır' }] })
        if (c === null) return
        if (c === 'baska') {
          await dlg.onay({ baslik: 'Yeni kurulum paketiyle kurun', iptal: false, tamam: 'Anladım', metin: 'Bu tahtayı Kaldır deyip Kilit-Pano 1.0.25 ya da sonraki kurulum paketiyle yeniden kurun. Yeni paket ad sormaz, kimliği kendisi üretir.' })
          return
        }
        return yerineKoy(eski, r)
      }
      const ok = await dlg.onay({ baslik: eski.ad + ' güncellensin mi?', metin: 'Bu tahta listede var ama kurulum bilgisi farklı (tahta yeniden kurulmuş). Eski bilgiyle bağlanılamaz; yenisiyle değiştirilsin mi?', tamam: 'Güncelle' })
      if (!ok) return
      return yerineKoy(eski, r)
    }
    // Yeni kimlik: yeni bir tahta mı, yoksa baştan kurulan bir tahta mı?
    const buOkul = liste.filter((t) => t.okul === okul)
    let secim = 'yeni'
    if (buOkul.length) {
      const adas = buOkul.find((t) => String(t.ad).toLocaleLowerCase('tr') === String(r.tahta.ad).toLocaleLowerCase('tr'))
      secim = await dlg.sec({ baslik: 'Bu hangi tahta?', tamam: 'Devam', deger: adas ? adas.id : 'yeni',
        metin: 'Tahta baştan kurulduysa (Pardus yeniden kuruldu) listeden seçin: adı ve ayarları kalır, tahtaya gönderilir.',
        secenekler: [{ deger: 'yeni', ad: 'Yeni tahta', alt: 'Adını şimdi yazacaksınız' }].concat(buOkul.map((t) => ({ deger: t.id, ad: t.ad + ' · yeniden kuruldu', alt: 'Eski kaydın yerine geçer' }))) })
      if (secim === null) return
    }
    if (secim !== 'yeni') return yerineKoy(buOkul.find((t) => t.id === secim), r)
    const ad = await adSor(r.tahta.ad === YENI_TAHTA_ADI || r.tahta.ad === r.tahta.id ? '' : r.tahta.ad)
    if (ad === null) return
    kaydet(liste.concat({ ...r.tahta, ad }))
    tahtaAyarIslem((a) => duzenBekletici(a, r.tahta.id)).catch(() => {})
    setMetin(''); say('✓ ' + ad + ' eklendi. Adı tahtaya bağlanınca gidecek.'); kapat()
  }
  const dosyaSec = async (e) => {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 20000) return say('Bu dosya kurulum bilgisi değil (çok büyük).')
    ekle(await f.text())
  }
  return (
    <div className="kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) kapat() }}>
      <div className="kp-dlg" role="dialog" aria-modal="true" aria-labelledby="kp-ekle-baslik" onKeyDown={(e) => { if (e.key === 'Escape') kapat() }}>
        <h2 id="kp-ekle-baslik">{hedef ? hedef.ad + ' yeniden kuruldu' : 'Tahta ekle'}</h2>
        <p className="kp-dlg-metin">{hedef ? <>Tahtadaki kurulumun sonunda çıkan QR'ı okutun ya da bellekteki kurulum bilgisi dosyasını seçin. Kayıt yeni kurulumla değişir; ad ve ayarlar kalır, tahtaya gönderilir.</>
          : <>{okulAdi} okuluna eklenecek. Tahtadaki kurulumun sonunda çıkan QR'ı okutun ya da bellekteki kurulum bilgisi dosyasını seçin. Baştan kurulan tahtayı da buradan eski kaydın yerine koyabilirsiniz.</>}</p>
        {tara ? <QrOkuyucu kapat={() => setTara(false)} bulundu={(m) => { setTara(false); ekle(m) }} />
          : <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" style={{ width: '100%' }} autoFocus onClick={() => setTara(true)}><Ikon ad="qr" boy={20} />QR okut</button>}
        <label className="kp-btn kp-btn-buyuk" style={{ width: '100%', marginTop: 8, position: 'relative', cursor: 'pointer' }}>
          <Ikon ad="usb" boy={20} />Dosyadan ekle
          <input type="file" accept=".json,application/json,text/plain" onChange={dosyaSec} style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
        </label>
        <details className="kp-gelismis">
          <summary>Kurulum bilgisini yapıştır</summary>
          <p className="kp-ipucu" style={{ margin: '6px 0 8px' }}>Bellekteki <span className="kp-mono">kurulum-bilgi-….json</span> dosyasının içeriği.</p>
          <textarea rows={3} value={metin} onChange={(e) => setMetin(e.target.value)} aria-label="Kurulum bilgisi (JSON)" className="kp-mono" placeholder='{"tahtaId":"…","peerId":"…","acikAnahtar":"…","yardimciAcik":"…","ad":"6-A"}' />
          <div className="kp-eylemler" style={{ marginTop: 8 }}><button type="button" className="kp-btn" onClick={() => ekle(metin)}>Ekle</button></div>
        </details>
        <div className="kp-dlg-alt"><button type="button" className="kp-btn" onClick={kapat}>Kapat</button></div>
      </div>
    </div>)
}

// Kamera ile QR okuma: önce tarayıcının BarcodeDetector'ı (Android Chrome), yoksa jsQR (yalnız gerekince indirilir).
function QrOkuyucu({ bulundu, kapat }) {
  const video = useRef(null)
  const [not, setNot] = useState('Kamera açılıyor…')
  useEffect(() => {
    let akis = null, dur = false
    ;(async () => {
      // Kurulum QR'ı yoğundur: düşük çözünürlükte (varsayılan 640×480) modüller seçilmez, yüksek iste.
      const iste = (v) => navigator.mediaDevices.getUserMedia({ video: v, audio: false })
      try { akis = await iste({ facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, focusMode: 'continuous' }) }
      catch (e) { try { akis = await iste({ facingMode: 'environment' }) } catch (e2) { setNot('Kamera açılamadı. İzin verin ya da kurulum bilgisini yapıştırın.'); return } }
      if (dur) { akis.getTracks().forEach((t) => t.stop()); return }
      const v = video.current; v.srcObject = akis; await v.play().catch(() => {})
      setNot('QR\'ı çerçeveye getirin')
      let bul
      if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).indexOf('qr_code') >= 0) {
        const d = new window.BarcodeDetector({ formats: ['qr_code'] })
        bul = async () => { const r = await d.detect(v); return r[0] && r[0].rawValue }
      } else {
        const jsQR = (await import('jsqr')).default, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })
        // Sırayla tam kare ve ortadaki kare (QR çerçevenin ortasındaysa daha çok piksel düşer); en çok 1000 px.
        let sira = 0
        bul = async () => {
          if (!v.videoWidth) return null
          const W = v.videoWidth, H = v.videoHeight, kenar = Math.min(W, H) * 0.7
          const [sx, sy, sw, sh] = sira++ % 2 ? [(W - kenar) / 2, (H - kenar) / 2, kenar, kenar] : [0, 0, W, H]
          const o = Math.min(1, 1000 / Math.max(sw, sh)); c.width = Math.round(sw * o); c.height = Math.round(sh * o)
          x.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height)
          const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' })
          return r && r.data
        }
      }
      while (!dur) {
        let m = null
        try { m = await bul() } catch (e) {}
        if (m && kurulumMetniMi(m)) { dur = true; bulundu(m); return }
        if (m) setNot('Bu bir tahta kurulum QR\'ı değil')
        await new Promise((r) => setTimeout(r, 250))
      }
    })()
    return () => { dur = true; if (akis) akis.getTracks().forEach((t) => t.stop()) }
  }, [])
  return (
    <div className="kp-qr">
      <video ref={video} playsInline muted />
      <small className="kp-soluk" aria-live="polite">{not}</small>
      <div><button type="button" className="kp-btn" onClick={kapat}>Kamerayı kapat</button></div>
    </div>)
}

// v2.25: Betikli sekmesi kalktı; kilitsiz tahtalar ve okul paketi Tahtalar'da.
const SEKMELER = [['tahta', 'tahta', 'Tahtalar'], ['ogretmen', 'kisiler', 'Öğretmenler'], ['usb', 'usb', 'USB'], ['ayar', 'ayar', 'Ayarlar']]
const FILTRELER = [['tumu', 'Tümü'], ['acik', 'Açık'], ['kilitli', 'Kilitli'], ['yok', 'Kapalı']]
const filtreUyar = (f, tur) => f === 'tumu' || (f === 'acik' ? tur === 'acik' : f === 'kilitli' ? (tur === 'kilitli' || tur === 'bekliyor') : (tur === 'yok' || tur === 'baglaniyor'))

const GUC_YAZI = {
  mesgul: 'güncelleme ya da ayar sürüyor, bitince yeniden deneyin.', saat: 'tahtanın saati yanlış, komut alınmadı. Önce Ayar gönder ile saati eşitleyin.',
  suruyor: 'geri sayım zaten sürüyor.', ulasilamadi: 'tahtaya ulaşılamadı, komut gitmedi.', 'yanit-yok': 'komut gitti ama tahta sonucu bildirmedi. Bir iki dakika sonra duruma bakın.',
  'depo-yok': 'tahtada kilit paketi yok. Bir kez USB ile kurulum gerekir.' }
const BAGLANMADI = ' başlatıldı ama bağlanmadı. Tahta açılmadıysa fişine, ağ kablosuna ve BIOS\'taki "PME ile uyan" ayarına bakın.'

function Uygulama({ users, schools, say, msg, surum, dark, temaDegistir, paylas, panoyaGec, cikis, kullanici }) {
  const dlg = useDiyalog(), genis = useEkran('(min-width:900px)'), ikili = useEkran('(min-width:1200px)')
  const [saglikAcik, setSaglikAcik] = useState(false)
  const [kasa, setKasaDurum] = useState(null), parola = useRef('')
  const [liste, setListe] = useState(null), [ayar, setAyar] = useState({}), [basvurular, setBasvurular] = useState([])
  // Son seçilen okul bu cihazda hatırlanır (v2.44). Okul silinmişse ilk okula döner.
  const [okul, setOkul0] = useState(() => sonOkulOku() || (schools[0] && schools[0].id) || 'pano')
  const setOkul = (o) => { sonOkulYaz(o); setOkul0(o) }
  useEffect(() => { if (schools.length > 1 && !schools.some((x) => x.id === okul)) setOkul0(schools[0].id) }, [schools.length, okul])
  const baglar = useRef({}), elleDene = useRef({})
  const [secili, setSecili] = useState({}), [secim, setSecim] = useState(false), [secimAcik, setSecimIs] = useState(false), [filtre, setFiltre] = useState('tumu'), [ekle, setEkle] = useState(false), [diger, setDiger] = useState(false)
  const [sekme, setSekme] = useState('tahta'), [detayId, setDetayId] = useState(null), [durumlar, setDurumlar] = useState({}), [, setTik] = useState(0), [yenileTur, setYenileTur] = useState(0)
  useEffect(() => listenTahtalar(setListe, (e) => say('Tahta listesi okunamadı: ' + e)), [])
  // Toplu güncelleme (v2.14): paket bellekte durur, panel açık kaldıkça tahtalara sırayla gider.
  // Toplu güncelleme okul başına ayrı iş (v2.29.2): topluRef = { okul: iş }. Kart yalnız kendi okulunda görünür.
  const topluRef = useRef({}), durumlarRef = useRef({})
  const [isler, setIsler] = useState({}), toplu = isler[okul] || null
  // Yayındaki sürümler (v2.32): açılışta, Yenile'de ve sekmeye dönünce okunur (Firestore'a gitmez).
  const [surumler, setSurumler] = useState([]), surumSec = useSurumSec({ surumler, say })
  useEffect(() => {
    const oku = () => { if (document.visibilityState === 'visible') surumListesi().then((l) => { if (l.length) setSurumler(l) }) }
    oku(); document.addEventListener('visibilitychange', oku)
    return () => document.removeEventListener('visibilitychange', oku)
  }, [yenileTur])
  durumlarRef.current = durumlar
  // Kilitsiz tahtalar (v2.22): betikDurum'dan (paket uygulamış olanlar), durum yedek hattan selamla. Firestore: okul başına 1 sorgu.
  const [betikler, setBetikler] = useState([]), [betikAcik, setBetikAcik] = useState({}), [betikDetay, setBetikDetay] = useState(null)
  const betikYukle = async () => {
    try { setBetikler((await betikDurumlari(okul)).map(durumCoz).filter(Boolean)) } catch (e) { setBetikler([]) }
  }
  useEffect(() => { setBetikler([]); setBetikAcik({}); betikYukle() }, [okul, yenileTur])
  const betikGuncel = (x) => !!(toplu && toplu.betikSurum) && x.betik !== '?' && surumKarsilastir(x.betik, toplu.betikSurum) >= 0
  // Kilitsiz tahta güncelleme bekliyorsa sayfaya dönünce liste yenilenir (en çok dakikada bir; tahta başına 1 okuma).
  const betikBekler = !!toplu && betikler.some((x) => (toplu.kilitsiz || []).includes(x.tahta) && !betikGuncel(x))
  useEffect(() => {
    if (!betikBekler) return
    let son = Date.now()
    const f = () => { if (document.visibilityState === 'visible' && Date.now() - son > 60000) { son = Date.now(); betikYukle() } }
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f)
  }, [betikBekler, okul])
  const kapatilan = useRef({}), sessiz = useRef({})
  useEffect(() => {
    const l = betikler.filter((x) => zilDestekli(x.betik)).map((x) => x.tahta)
    if (!l.length || sekme !== 'tahta') return
    // Yanıtlar geldikçe yazılır (v2.87). Tek yanıtsız yoklama tahtanın kapalı olduğunu göstermez: dinleyici o an meşgul olabilir;
    // yeniden sorulur (bu açılışta yanıt vermiş tahta 10 sn, ötekiler 1,5 sn sonra), art arda 2 yanıtsız yoklama kapalı sayılır. Sayfaya dönünce beklemeden sorulur.
    let bitti = false, uyan = null
    // Bu cihazda en son açık görülmemiş tahta ilk yanıtsız yoklamada kapalı yazılır (v2.88), ardından bir kez daha sorulup doğrulanır.
    const gorulen = new Set(), dogrula = new Set()
    for (const t of l) if (!sonAcikMi(paketKimligi(okul, t)) && !sessiz.current[t]) dogrula.add(t)
    const uyu = (ms) => new Promise((r) => { const z = setTimeout(r, ms); uyan = () => { clearTimeout(z); r() } })
    const gorunur = () => document.visibilityState === 'visible'
    const biri = (t, ok) => {
      if (bitti) return
      if (ok) gorulen.add(t)
      sonAcikYaz(paketKimligi(okul, t), ok)
      sessiz.current = sessizSay(sessiz.current, { [t]: ok })
      if (ok) dogrula.delete(t)
      else if (dogrula.has(t)) sessiz.current = { ...sessiz.current, [t]: Math.max(sessiz.current[t], SESSIZ_KAPALI) }
      setBetikAcik((x) => ({ ...x, ...selamSonucu({ [t]: ok }, betikler, Date.now(), kapatilan.current, sessiz.current, x) }))
    }
    const oncelik = (t) => (sonAcikMi(paketKimligi(okul, t)) ? 1.5 : 0.8), bosMs = (t) => (oncelik(t) > 1 ? SELAM_SABIR_MS : SELAM_BOS_MS), sirali = l.slice().sort((a, b) => oncelik(b) - oncelik(a))
    const dongu = async () => {
      while (!bitti) {
        if (gorunur()) {
          await selamTara(okul, sirali, { biri, oncelik, bosMs })
          for (const [ms, uyar] of [[1500, (t) => !gorulen.has(t)], [10000, (t) => gorulen.has(t)]]) {
            const yok = l.filter((t) => (sessiz.current[t] === 1 || dogrula.has(t)) && uyar(t))
            dogrula.clear()
            if (yok.length && !bitti) { await uyu(ms); if (!bitti && gorunur()) await selamTara(okul, yok, { biri, oncelik, bosMs }) }
          }
        }
        if (!bitti) await uyu(30000)
      }
    }
    dongu()
    const don = () => { if (gorunur() && uyan) uyan() }
    document.addEventListener('visibilitychange', don)
    return () => { bitti = true; if (uyan) uyan(); document.removeEventListener('visibilitychange', don) }
  }, [betikler, sekme, okul])
  // Açık betikli tahtanın MAC adresi ve ağı (v2.41): panel açılışı başına tahta başına bir kez yedek hattan sorulur.
  // Firestore'a yalnız değişince yazılır.
  // Bekleyen Pardus güncellemesi (v2.71): tahta günde bir sayar, açıkken bildirir. Kart gizlenirse 7 gün çıkmaz.
  const [pardusSayi, setPardusSayi] = useState({}), [pardusGizli, setPardusGizli] = useState(() => { try { return +localStorage.getItem('kp-pardus-gizli') || 0 } catch (e) { return 0 } })
  // "Tahta takıldı" uyarısı (v2.72). Kapatılan bildirim bu cihazda bir daha çıkmaz, yenisi çıkar.
  const [takildiHepsi, setTakildiHepsi] = useState(false), [aniKap, setAniKap] = useState({}), [takildi, setTakildi] = useState({}), [takildiGor, setTakildiGor] = useState(() => { try { return JSON.parse(localStorage.getItem('kp-takildi-gor')) || {} } catch (e) { return {} } })
  const takildiKapat = (l) => setTakildiGor((x) => { const y = { ...x }; l.forEach((o) => { y[o.gor] = o.u.z }); try { localStorage.setItem('kp-takildi-gor', JSON.stringify(y)) } catch (e) {} return y })
  const [betikDepo, setBetikDepo] = useState({})   // tahtada bekleyen kilit paketinin sürümü (v2.44)
  const agSorulan = useRef({}), [betikBaslat, setBetikBaslat] = useState({}), betikRef = useRef({})
  betikRef.current = { acik: betikAcik, baslat: betikBaslat }
  // Arka plandaki bilgi soruları Yenile'de ve okul değişince kesilir (v2.88): durum yoklaması bağlantı beklemesin.
  const arka = useRef(null)
  if (!arka.current) arka.current = new AbortController()
  const arkaKes = () => { arka.current.abort(); arka.current = new AbortController() }
  useEffect(() => arkaKes, [okul])
  useEffect(() => {
    if (!kasa || !ayarGeldi.current) return
    const l = betikler.filter((x) => wolDestekli(x.betik) && betikAcik[x.tahta] === true && !(Date.now() - agSorulan.current[paketKimligi(okul, x.tahta)] < 600000))   // 10 dk'da bir (v2.72): yeni "Tahta takıldı" bildirimi için; yanıt hattı, Firestore değil
    if (!l.length) return
    const sinyal = arka.current.signal
    l.forEach((x) => { agSorulan.current[paketKimligi(okul, x.tahta)] = Date.now() })
    ;(async () => {
      const d = {}
      for (const x of l) {
        const k = paketKimligi(okul, x.tahta), { bilgi, is } = await wolGonder({ okul, tahta: x.tahta, gizli: kasa.gizli, arka: sinyal })
        if (is && is.pardus !== undefined) setPardusSayi((y) => ({ ...y, [x.tahta]: is.pardus }))
        if (is && is.takildi) setTakildi((y) => ({ ...y, [x.tahta]: is.takildi }))
        if (is && is.ani) setAniKap((y) => ({ ...y, [x.tahta]: is.ani }))
        if (bilgi) { d[k] = { durum: 'bağlı', ag: bilgi }; setBetikDepo((y) => ({ ...y, [x.tahta]: bilgi.depo })) } else delete agSorulan.current[k]   // yanıt yoksa sonraki yoklamada yeniden
      }
      const g = agFarki(Object.keys(d).map((id) => ({ id })), d, ayar.aglar)
      if (Object.keys(g).length) await tahtaAyarIslem((a) => ({ ...a, aglar: { ...(a.aglar || {}), ...g } }))
    })().catch(() => {})
  }, [kasa, betikler, betikAcik, ayar])
  // Gönderilen işin durumu (v2.54): iş sürerken açık tahtaya 12 sn'de bir yanıt hattından sorulur (Firestore okuması yok);
  // bitince liste bir kez yenilenir. Durum bildirmeyen eski betikte (2.18.0 öncesi) liste 1. ve 5. dakikada birer kez okunur.
  const [canli, setCanli] = useState({}), canliRef = useRef({})
  const betikIs = (x) => betikIsDurumu(x, { gonderim: ayar.betikGonderim, okul, acik: betikAcik[x.tahta], canli: canli[x.tahta] })
  useEffect(() => { setCanli({}) }, [okul])
  canliRef.current = { betikler, ayar, betikAcik, canli }
  useEffect(() => {
    if (!kasa || sekme !== 'tahta') return
    let bitti = false, z = null; const bas = {}, okundu = {}, calinan = {}
    const tur = async () => {
      const s = canliRef.current
      if (document.visibilityState === 'visible') for (const x of s.betikler) {
        const t = x.tahta, onceki = s.canli[t], b = bekleyenGonderim(s.ayar.betikGonderim, okul, x, onceki)
        if (bitti || !wolDestekli(x.betik) || s.betikAcik[t] === false || !(b || (onceki && onceki.suruyor))) continue
        if (!bas[t] || (b && b.zaman > bas[t].zaman)) { bas[t] = { zaman: b ? b.zaman : 0, ilk: Date.now() }; okundu[t] = 0 }
        const gecen = Date.now() - bas[t].ilk
        if (gecen > 3 * 3600000) continue
        const r = await wolGonder({ okul, tahta: t, gizli: kasa.gizli, arka: arka.current.signal })
        if (bitti) return
        if (r.is) {
          setCanli((y) => ({ ...y, [t]: { ...r.is, zilBitti: zilBitti(calinan[t], b) } })); setBetikAcik((y) => ({ ...y, [t]: true }))
          const kalan = bekleyenGonderim(s.ayar.betikGonderim, okul, x, r.is)
          if (!r.is.suruyor && !kalan) await betikYukle()
          else if (yenidenZil(calinan[t], kalan, r.is)) {
            calinan[t] = { zaman: kalan.zaman, son: Date.now(), adet: calinan[t] && calinan[t].zaman === kalan.zaman ? calinan[t].adet + 1 : 1 }
            await zilCal(okul, [t])
          }
        } else if (gecen > [60000, 300000][okundu[t]]) { okundu[t]++; await betikYukle() }
      }
      if (!bitti) z = setTimeout(tur, 12000)
    }
    z = setTimeout(tur, 4000)
    return () => { bitti = true; clearTimeout(z) }
  }, [kasa, okul, sekme])
  // Kilit ile betik arasında geçen tahtanın son görülen hâli saklanır (v2.41.1): tahta kapalıyken de doğru bölümde dursun.
  // Firestore'a yalnız hâl değişince yazılır.
  const modYazilan = useRef({})
  useEffect(() => {
    if (!kasa || !ayarGeldi.current || !betikler.length) return
    const g = modFarki((liste || []).filter((t) => t.okul === okul), betikler, durumlar, betikAcik, ayar.tahtaMod)
    for (const id of Object.keys(g)) { if (modYazilan.current[id] === g[id]) delete g[id]; else modYazilan.current[id] = g[id] }
    if (Object.keys(g).length) tahtaAyarIslem((x) => ({ ...x, tahtaMod: { ...(x.tahtaMod || {}), ...g } })).catch(() => {})
  }, [kasa, liste, betikler, durumlar, betikAcik, ayar, okul])
  // İlk kez kilit kurulan tahtanın eski betik kaydı (t-...) kilit bağlanınca silinir; tahta artık kilitli kaydıyla sürer.
  useEffect(() => {
    for (const x of betikler) {
      const id = kilitKimligi(okul, x.tahta)
      if (id === x.tahta || (durumlar[id] || {}).durum !== 'bağlı') continue
      setBetikler((l) => l.filter((b) => b.tahta !== x.tahta))
      betikTahtaSil(paketKimligi(okul, x.tahta)).catch(() => {})
    }
  }, [betikler, durumlar, okul])
  // Panelden kilit kurma durumu (v2.59)
  const [kurulumlar, setKurulumlar] = useState(kurulumOku), [, setKurulumTik] = useState(0)
  useEffect(() => { kurulumYaz(kurulumlar) }, [kurulumlar])
  const kurulumDurum = (id, acik) => (kurulumlar[id] && kurulumlar[id].kaldir ? kilitKaldirmaDurumu : kilitKurulumDurumu)(kurulumlar[id], { d: durumlar[id], acik })
  const kurulumVar = Object.keys(kurulumlar).length > 0
  useEffect(() => { if (!kurulumVar) return; const z = setInterval(() => setKurulumTik((n) => n + 1), 5000); return () => clearInterval(z) }, [kurulumVar])
  useEffect(() => {
    // Bağlanan kilidin kurulumu bitmiştir; ayrıntısı açıksa aynı tahtanın kilitli ayrıntısına geçilir.
    for (const id of Object.keys(kurulumlar)) if (!kurulumlar[id].bitti && (kurulumDurum(id, betikAcik[id]) || {}).tur === 'tamam') setKurulumlar((k) => ({ ...k, [id]: { ...k[id], bitti: Date.now() } }))
    const id = betikDetay && kilitKimligi(okul, betikDetay), d = id && durumlar[id]
    if (id && kurulumlar[id] && !kurulumlar[id].kaldir && d && (bagli(d) || d.kimlik)) { setBetikDetay(null); setDetayId(id) }
    // Kaldırmada tersi: betik yanıt verince açık ayrıntı aynı tahtanın kilitsiz ayrıntısı olur.
    if (detayId && (kurulumlar[detayId] || {}).kaldir && betikAcik[detayId] === true && !bagli(durumlar[detayId] || {}) && betikler.some((x) => x.tahta === detayId)) { setBetikDetay(detayId); setDetayId(null) }
  }, [kurulumlar, durumlar, betikDetay, detayId, betikAcik, betikler, okul])
  const okulAdi0 = (schools.find((x) => x.id === okul) || { ad: okul }).ad
  const bg = useBetikGonder({ okul, okulAdi: okulAdi0, kasa, ayar, say, tahtalar: betikler, yukle: betikYukle })
  // Tahta ayarları (v2.16): önce deneme tahtası, sonra sırayla öteki tahtalar; ilk hatada durur.
  // Paneldeki ad kilitsiz tahtaya da gider (v2.30, betik 2.8.0+): ad değişince ya da tahta 2.8.0'a geçince bir kez.
  // Açık tahta zille hemen, kapalı tahta açılışta alır.
  const adSurer = useRef(false), [adTur, setAdTur] = useState(0)
  useEffect(() => {
    if (!kasa || !liste || !ayar || !Object.keys(ayar).length || adSurer.current) return
    // Kurulumda seçilen düzen modu önce panele alınır; yoksa tahtaya okulun ayarı giderdi.
    if (secimleriAl(ayar, okul, betikler) !== ayar) {
      adSurer.current = true
      tahtaAyarIslem((a) => secimleriAl(a, okul, betikler)).then(() => { adSurer.current = false; setAdTur((n) => n + 1) }, () => {})
      return
    }
    const l = gidecekAdlar(ayar, okul, betikler, Object.fromEntries(liste.map((t) => [t.id, t.ad])))
    if (!l.length) return
    adSurer.current = true
    ;(async () => {
      try {
        for (const x of l) await betikPaketYaz(adKimligi(okul, x.tahta), betikAdPaketi({ okul, tahta: x.tahta, ad: x.ad, duzenModu: x.duzenModu }, kasa.gizli))
        await tahtaAyarIslem((a) => ({ ...a, betikAdGiden: { ...(a.betikAdGiden || {}), ...Object.fromEntries(l.map((x) => [paketKimligi(okul, x.tahta), x.iz || x.ad])) } }))
        zilCal(okul, l.map((x) => x.tahta))
        adSurer.current = false; setAdTur((n) => n + 1)
      } catch (e) { say('Tahta adı tahtaya gönderilemedi: ' + (e.code || e.message)) }   // adSurer açık kalır: sayfa yenilenene dek yeniden denenmez
    })()
  }, [kasa, ayar, okul, betikler, liste, adTur])
  // Kayıtlı masaüstü düzeni okulların belgesine yazılır (v2.49): yeni kurulan kilitsiz tahta katılırken oradan alır.
  // Yalnız okulun düzeni ya da ayarı değişince bir kez yazılır.
  const belgeSurer = useRef(false)
  useEffect(() => {
    if (!kasa || !ayar || belgeSurer.current) return
    const giden = ayar.duzenBelgeleri || {}
    const l = schools.map((x) => x.id).filter((o) => /^[a-z0-9-]{1,45}$/.test(o)).map((o) => ({ o, kd: kayitliDuzen(ayar, o), mod: duzenModuOku(ayar, o) }))
      .filter((x) => x.kd).map((x) => ({ ...x, iz: x.kd.zaman + ':' + x.mod })).filter((x) => giden[x.o] !== x.iz)
    if (!l.length) return
    belgeSurer.current = true
    ;(async () => {
      try {
        for (const x of l) await betikPaketYaz(duzenKimligi(x.o), betikDuzenPaketi({ okul: x.o, duzen: x.kd.duzen, mod: x.mod }, kasa.gizli))
        await tahtaAyarIslem((a) => ({ ...a, duzenBelgeleri: { ...(a.duzenBelgeleri || {}), ...Object.fromEntries(l.map((x) => [x.o, x.iz])) } }))
        belgeSurer.current = false
      } catch (e) { say('Masaüstü düzeni okullara yazılamadı: ' + (e.code || e.message)) }   // sayfa yenilenene dek yeniden denenmez
    })()
  }, [kasa, ayar, schools])
  const ekranIsleRef = useRef(null)
  // Ekran karartılmış mı (v2.69, betik 2.23.0+): komuttan sonra ve ayrıntı açılınca tahtaya sorulur; karanlık bilinen tahta dakikada bir.
  const [karanlik, setKaranlik] = useState({}), karanlikRef = useRef({})
  karanlikRef.current = karanlik
  const ekranSor = async (tahta) => {
    const r = await wolGonder({ okul, tahta, gizli: kasa.gizli }).catch(() => ({}))
    if (r.is && typeof r.is.karanlik === 'boolean') setKaranlik((y) => ({ ...y, [tahta]: r.is.karanlik }))
  }
  const ekranIsle = (x, is) => { if (saglikDestekli({ betik: x.betik }) && surumKarsilastir(x.betik, '2.23.0') >= 0) setKaranlik((y) => ({ ...y, [x.tahta]: is === 'karart' })) }
  ekranIsleRef.current = ekranIsle
  useEffect(() => {
    if (!kasa) return
    const z = setInterval(() => { if (document.visibilityState === 'visible') for (const t of Object.keys(karanlikRef.current)) if (karanlikRef.current[t]) ekranSor(t) }, 60000)
    return () => clearInterval(z)
  }, [kasa, okul])
  useEffect(() => { if (kasa && betikDetay && betikAcik[betikDetay] === true) ekranSor(betikDetay) }, [betikDetay, betikAcik[betikDetay]])
  const duzenModu = useDuzenModu({ ayar: ayar || {}, okul, say }), dagit = useDuzenDagit({ ayar: ayar || {}, kasa, schools, okul, tumu: liste || [], say, yukle: betikYukle })
  const duzenSec = useDuzenSec({ ayar: ayar || {}, schools, say })
  const betikDuzenGonder = async (hedef) => {
    const kayit = await duzenSec('Masaüstü düzeni ' + hedef.ad + ' tahtasına gönderilsin mi?', 'Tahta açıksa hemen, kapalıysa açılınca alır. Simgeler tahta yeniden başlayınca yerine geçer. Tahtada kurulu olmayan kısayollar atlanır; öğretmen dosyaları silinmez.')
    if (kayit) await bg.gonder(hedef, { sormadan: true, ekler: ['duzen'], duzenKayit: kayit })
  }
  const secimIs = useSecimIsleri({ schools, okul, kasa, ayar, say, baglar, topluGonder: bg.topluGonder, kapandi: (t) => { kapatilan.current[t] = Date.now() }, ekranIsle: (x, is) => ekranIsleRef.current && ekranIsleRef.current(x, is) })
  const yay = useYayilim({ baglar, durumlar, setDurumlar, kasa, ayar, okul, say, topluRef })
  const yaySurer = !!(yay.is && yay.is.okul === okul)
  const topluYaz = (f) => {
    const once = topluRef.current, y = f(once)
    if (y === once) return
    topluRef.current = y; setIsler(y)
    // Gönderen değişimi kaydedilmez; sonuç, başlama ve bitiş kaydedilir (yenilense de sürer).
    const ozet = (x) => Object.keys(x).map((o) => [o, x[o].no, JSON.stringify(x[o].sonuc)].join('|')).join()
    if (ozet(once) !== ozet(y)) topluKaydet(y)
  }
  // Panel yenilenince ya da yeniden açılınca yarım kalan toplu güncellemeler geri gelir.
  useEffect(() => { topluOku().then((x) => { if (Object.keys(x).length) topluYaz((y) => ({ ...x, ...y })) }) }, [])
  const topluIlerlet = async () => {
    const s = topluSonraki(topluRef.current, durumlarRef.current), b = s && baglar.current[s.id]
    if (!b || yay.mesgul()) return   // tahta ayarları işi sürerken kilit güncellemesi bekler
    const { okul: o, id } = s, { no, buf, manifesto } = topluRef.current[o]
    topluYaz((x) => ({ ...x, [o]: { ...x[o], gonderen: id } }))
    let sonuc = 'hata'
    try {
      const r = await b.guncellemeGonder(buf, manifesto, (p) => setDurumlar((x) => ({ ...x, [id]: { ...(x[id] || {}), ilerleme: Math.round(p * 100) } })))
      sonuc = !r.ok ? 'reddedildi' : r.veri && r.veri.bekliyor ? 'alindi' : 'kuruldu'
    } catch (e) {}
    setDurumlar((x) => ({ ...x, [id]: { ...(x[id] || {}), ilerleme: null } }))
    topluYaz((x) => topluSonucYaz(x, o, no, id, sonuc))
    setTimeout(topluIlerlet, 0)
  }
  // Tahta bağlanınca ya da kilitlenince sıradaki denenir.
  useEffect(() => { topluIlerlet() }, [durumlar])
  useEffect(() => {
    if (!Object.keys(isler).length) return
    const uyar = (e) => { if (topluGonderen(topluRef.current)) { e.preventDefault(); e.returnValue = '' } }   // yalnız gönderim sürerken
    addEventListener('beforeunload', uyar); return () => removeEventListener('beforeunload', uyar)
  }, [!!Object.keys(isler).length])
  useEffect(() => listenTahtaAyar((a) => { ayarGeldi.current = true; setAyar(a) }, (e) => say('Ayarlar okunamadı: ' + e)), [])
  // Tahtanın bildirdiği son kilit sürümü ayarda saklanır (v2.29.4): tahta kapalıyken de güncel mi bilinir, telefonda da bilgisayarda da.
  // MAC adresi ve ağı da (v2.40): kapalı tahtayı uzaktan başlatmak için. Yalnız değişince, ikisi tek yazmada.
  const basvuruGeldi = useRef(false), ayarGeldi = useRef(false), sonYazilan = useRef('')
  useEffect(() => {
    if (!ayarGeldi.current || !liste) return
    const f = surumFarki(liste, durumlar, ayar.surumler), g = agFarki(liste, durumlar, ayar.aglar), iz = JSON.stringify([f, g])
    if (iz === '[{},{}]' || iz === sonYazilan.current) return
    sonYazilan.current = iz
    tahtaAyarIslem((a) => ({ ...a, surumler: { ...(a.surumler || {}), ...f }, aglar: { ...(a.aglar || {}), ...g } })).catch(() => {})
  }, [durumlar, ayar, liste])
  useEffect(() => listenBasvurular((l) => { basvuruGeldi.current = true; setBasvurular(l) }, (e) => say('Başvurular okunamadı: ' + e)), [])
  // Sınırlı kullanıcıların tahta listesi (v2.86): tahta, ad, kat ya da kimlik değişince kişinin kaydına bir kez yazılır.
  const yetkiliYazilan = useRef({})
  useEffect(() => {
    if (!ayarGeldi.current || !liste || !basvuruGeldi.current) return
    for (const u of users || []) {
      const y = u.durum === 'onayli' && u.tahtaYetki
      if (!y || !y.belge) continue
      const l = yetkiliListesi(liste, ayar, basvurular.filter((b) => b.durum === 'onayli'), y.belge.govde.okullar, y.izinler), iz = kanonik(l)
      if (iz === kanonik(u.tahtaListe || {}) || iz === yetkiliYazilan.current[u.uid]) continue
      yetkiliYazilan.current[u.uid] = iz
      setUserTahtaListe(u.uid, JSON.parse(JSON.stringify(l))).catch((e) => say((u.ad || u.eposta) + ': tahta listesi yazılamadı: ' + (e.code || e.message)))
    }
  }, [users, liste, ayar, basvurular])
  useEffect(() => { const z = setInterval(() => setTik((x) => x + 1), 10000); return () => clearInterval(z) }, [])
  // Sekmeye dönünce ya da internet gelince bağlı olmayan tahtalar beklemeden yeniden denenir.
  useEffect(() => {
    const dene = () => { if (document.visibilityState === 'visible') Object.values(baglar.current).forEach((b) => b.yenidenDene()) }
    document.addEventListener('visibilitychange', dene); window.addEventListener('online', dene)
    return () => { document.removeEventListener('visibilitychange', dene); window.removeEventListener('online', dene) }
  }, [])

  const ilkAc = useRef(null)
  useEffect(() => { if (ilkAc.current) ilkAc.current() })
  const okulDegistir = async () => {
    const o = await okulSor(dlg, schools, okul)
    if (o === null || o === okul) return
    setOkul(o); setSecili({}); setDetayId(null); setBetikDetay(null)
    say('✓ ' + schools.find((x) => x.id === o).ad)
  }
  const ust = <UstBant marka="Kilit-Pano" surum={'panel ' + surum} bolum="tahtalar" bolumSec={(b) => b === 'pano' && panoyaGec()} dark={dark} temaDegistir={temaDegistir} paylas={paylas}
    okul={!kasa && schools.length > 1 ? { ad: okulAdi0, sec: okulDegistir } : null} kullanici={kullanici} menu={[{ ad: 'Panoyu yeni sekmede aç', ikon: 'tv', href: '#/', yeni: true }, { ad: 'Çıkış yap', ikon: 'cikis', f: cikis }]} />
  const bildirim = <Bildirim msg={msg} kapat={() => say('')} />
  // Sağlık ölçümleri öteki cihazlarla ortak (v2.85.1)
  useSaglikEsit(kasa && okul, [...(liste || []).filter((t) => t.okul === okul).map((t) => t.id), ...(betikler || []).map((x) => 'b:' + x.tahta)])
  if (!kasa) return <>{ust}<main className="kp-govde"><Kasa onAc={(k, p) => { parola.current = p; setKasaDurum(k) }} say={say} ayar={ayar} /></main>{bildirim}</>

  const kasaKaydet = async (k) => { localStorage.setItem(KASA, await kasaKilitle(JSON.stringify(k), parola.current)); setKasaDurum(k) }
  const tumu = liste || []
  // Kilidi kaldırılıp betiğe geçen tahta yalnız Kilitsiz bölümünde görünür (v2.41.1).
  const { kilitliler: buOkul, kilitsizler } = modAyir(tumu.filter((t) => t.okul === okul), betikler, durumlar, betikAcik, ayar.tahtaMod)
  const okulAdi = (schools.find((s) => s.id === okul) || { ad: okul }).ad
  const adlar = {}
  basvurular.forEach((b) => { if (b.no) adlar[b.okul + ':' + b.no] = b.ad })
  const bekleyenSayi = basvurular.filter((b) => b.okul === okul && b.durum === 'bekliyor').length
  const kayit = (id, k) => { if (k) baglar.current[id] = k; else delete baglar.current[id] }
  const durumYaz = (id, f) => setDurumlar((x) => ({ ...x, [id]: f(x[id] || { durum: 'bağlanıyor' }) }))
  const surumlu = sonSurumEkle(liste || [], durumlar, ayar.surumler)   // sürümü bu oturumda görülmemiş tahtaya son bilinen sürüm
  // Güncellemesi gönderilmiş, açılınca kuracak tahta "eski" diye yeniden istenmez (v2.68.1)
  const eskiTahta = eskiSayisi(surumler[0], buOkul, surumlu, kilitsizler.filter((b) => !yeniBetikBekler(betikIs(b))))
  const dur = (id) => durumlar[id] || { durum: 'bağlanıyor' }
  const kaydet = (yeni) => saveTahtalar(yeni).then(() => say('Kaydedildi ✓')).catch((e) => say('Kaydedilemedi: ' + (e.code || e.message)))
  const secililer = buOkul.filter((t) => secili[t.id])
  const betikSecililer = kilitsizler.filter((x) => secili['b:' + x.tahta]).map((x) => ({ x, ad: betikAdi(ayar, okul, x, Object.fromEntries(tumu.map((t) => [t.id, t.ad]))), acik: betikAcik[x.tahta] }))
  const seciliSayi = secililer.length + betikSecililer.length
  const herkese = async (adi, veri, hedef = buOkul) => {
    const r = await Promise.all(hedef.map((t) => (baglar.current[t.id] ? baglar.current[t.id].komut(adi, veri).then((x) => x.ok, () => false) : false)))
    say(r.filter(Boolean).length + ' / ' + hedef.length + ' tahtada tamam')
  }
  const hizli = (t, adi, dk) => {
    const k = baglar.current[t.id]
    if (!k) return say(t.ad + ': bağlı değil')
    k.komut(adi, adi === 'ac' ? acmaVerisi(dk) : {}).then((r) => say(t.ad + ': ' + (r.ok ? (adi === 'ac' ? 'açıldı' : 'kilitlendi') + ' ✓' : 'olmadı')), (e) => say(t.ad + ': ' + e.message))
  }
  // Sınıf adları her yıl değişir: hepsi tek pencerede. Kapalı tahta yeni adı bağlanınca alır (TahtaBag eşitler).
  // Kat (v2.62): panelde adın yanında yazar, tahtaya gitmez
  const katAlani = (ad, id, etiket = 'Kat') => ({ ad, tur: 'liste', etiket, deger: ((ayar.katlar || {})[id]) || '', secenekler: KATLAR.map(([deger, a]) => ({ deger, ad: a })) })
  const katKaydet = async (degisen) => {
    if (katYaz(ayar, degisen) === ayar) return false
    try { await tahtaAyarIslem((a) => katYaz(a, degisen)); say('✓ Kat kaydedildi.') } catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
    return true
  }
  const katDuzenle = async (hedef) => {
    const r = await dlg.form({ baslik: 'Tahtaların katları', tamam: 'Kaydet', metin: 'Kat, panelde tahta adının altında yazar.', alanlar: hedef.map((h) => katAlani(h.id, h.id, h.ad)) })
    if (r && !(await katKaydet(r))) say('Değişiklik yok.')
  }
  const adDuzenle = async (hedef) => {
    const adlari = (v) => Object.fromEntries(hedef.map((t) => [t.id, v[t.id]]))
    const eskiler = hedef.filter((t) => bagli(dur(t.id)) && dur(t.id).adBilir === false).map((t) => t.ad)
    const r = await dlg.form({ baslik: hedef.length > 1 ? 'Tahta adları' : hedef[0].ad + ' tahtasının adı', tamam: 'Kaydet',
      metin: 'Öğretmen kayıtları, USB anahtarları ve ayarlar değişmez. Kapalı tahta yeni adı açılınca alır.' + (eskiler.length ? '\n' + eskiler.join(', ') + ': kilit ekranında da değişmesi için tahtayı 1.0.13 ya da sonrasına güncelleyin.' : ''),
      alanlar: hedef.map((t) => ({ ad: t.id, etiket: hedef.length > 1 ? 'Şimdi ' + t.ad : 'Yeni ad', deger: t.ad, max: 40, zorunlu: true })).concat(hedef.length > 1 ? [] : [katAlani('kat', hedef[0].id)]),
      dogrula: (v) => adlariDegistir(tumu, adlari(v)).hata })
    if (!r) return
    const y = adlariDegistir(tumu, adlari(r))
    if (y.hata) return say(y.hata)
    const katDegisti = hedef.length === 1 && await katKaydet({ [hedef[0].id]: r.kat })
    if (!y.degisen.length) return katDegisti ? undefined : say('Değişiklik yok.')
    saveTahtalar(y.liste).then(() => say('✓ ' + y.degisen.length + ' tahtanın adı değişti.'), (e) => say('Kaydedilemedi: ' + (e.code || e.message)))
  }
  // Hepsini aç: süre ve onay tek pencerede (kilitlemek güvenli yön olduğu için onaysız).
  const hepsiniAc = async (hedef) => {
    const dk = await dlg.sec({ baslik: hedef.length + ' tahta açılsın mı?', metin: okulAdi + ' okulundaki ' + (hedef === buOkul ? 'bütün tahtalar' : 'seçili tahtalar') + ' açılacak.', etiket: 'Açık kalma süresi', tamam: 'Aç', deger: SURELER[0][0],
      secenekler: SURELER.map(([d, a]) => ({ deger: d, ad: a, alt: d ? undefined : 'Elle kilitlenene kadar açık kalır' })) })
    if (dk !== null) herkese('ac', acmaVerisi(dk), hedef)
  }
  // Toplu güncelleme: sürüm listeden (ya da dosyadan) seçilir, onaydan sonra kuyruğa girer.
  // betikli: seçilen kilitsiz tahtalar [{ x, ad }]; hepsi ise okulun bütün kilitsizleri okul paketiyle alır.
  const topluSec = (hedef, betikli = []) => {
    const hepsi = hedef === buOkul
    const eski = eskiSayisi(surumler[0], hedef, surumlu, hepsi ? kilitsizler : betikli.map((b) => b.x))
    surumSec.ac((hepsi ? okulAdi + ' okulundaki bütün tahtalara gidecek.' : hedef.length + betikli.length + ' seçili tahtaya gidecek.') + (surumler.length ? eski ? ' En yeni sürüm ' + eski + ' tahtada eksik, ötekiler zaten güncel.' : ' Hepsi zaten en yeni sürümde, göndermek gerekmez.' : ''), (tar) => topluBasla(tar, hedef, hepsi, betikli))
  }
  const topluBasla = async (tar, hedef, hepsi, betikli = []) => {
    const gd = guncellemeDosyasi(tar.name, tar.size)
    if (gd.hata) return say(gd.hata)
    // v2.25: aynı dosya kilitsiz tahtalara da gider (içindeki Tahta Ayar betiği, okul paketiyle). Yalnız "Hepsini güncelle"de.
    const ksHedef = hepsi ? kilitsizler : betikli.map((b) => b.x), kilitsizde = ksHedef.length > 0
    const surum = gd.surum, is0 = { surum, ids: hedef.map((t) => t.id), sonuc: {}, gonderen: null }
    const o = topluOzet(is0, surumlu)
    const parca = [o.sirada && o.sirada + ' tahta hemen', o.acik && o.acik + ' açık tahta kilitlenince', o.bagliDegil && o.bagliDegil + ' bağlı olmayan tahta bağlanınca', o.guncel && o.guncel + ' tahta zaten v' + surum + ' ya da yeni (atlanır)'].filter(Boolean)
    const toplam = hedef.length + ksHedef.length
    if (!(await dlg.onay({ baslik: toplam + ' tahtaya ' + surum + ' gönderilsin mi?', tamam: 'Gönder',
      metin: (hedef.length ? parca.join(', ') + '. Kilitli tahtalar sırayla güncellenir, kilit ekranı birkaç saniyeliğine kapanıp yeni sürümle açılır. Açık tahta paketi şimdi alır, kilitlenince kurar; ders bölünmez. Kalan tahtalar bu cihazda panel açıkken alır; sayfa yenilense de iş sürer.' : '')
        + (kilitsizde ? (hedef.length ? ' ' : '') + ksHedef.length + ' kilitsiz tahta dosyadaki Tahta Ayar betiğini alır: açık olan hemen, kapalı olan açılışta.' : '') }))) return
    let kilitsiz = [], betikSurum = null
    if (kilitsizde) {
      const r = hepsi ? await bg.dosyaGonder(tar) : await betikDosyaGonder(tar, betikli)
      if (r) { kilitsiz = ksHedef.map((x) => x.tahta); betikSurum = r.surum }
      if (r) say('Kilitsiz tahtalar: ' + r.anlik + ' tahta şimdi güncelleniyor' + (r.toplam - r.anlik > 0 ? ', ' + (r.toplam - r.anlik) + ' açılışta.' : '.'))
    }
    if (!hedef.length) {
      // Yalnız kilitsiz tahtalı okul (v2.29.3): gönderilecek dosya kalmaz, kart tahtaların yeni betiği alışını gösterir.
      if (kilitsiz.length) topluYaz((x) => ({ ...x, [okul]: { ...is0, no: okul + '-' + Date.now(), okul, kilitsiz, betikSurum } }))
      return
    }
    // Onay beklenirken eski iş gönderime başlamış olabilir: önce o durdurulur (iki gönderim aynı anda gitmesin).
    const eski = topluRef.current[okul]
    if (!topluYenilenir(eski) && baglar.current[eski.gonderen]) baglar.current[eski.gonderen].guncellemeDurdur()
    try {
      const buf = await tar.arrayBuffer(), manifesto = await manifestoYap(buf, surum, kasa.gizli)
      topluYaz((x) => ({ ...x, [okul]: { ...is0, no: okul + '-' + Date.now(), buf, manifesto, okul, kilitsiz, betikSurum } }))
    } catch (e) { return say('Paket okunamadı: ' + e.message) }
    topluIlerlet()
  }
  const betikDosyaGonder = async (tar, betikli) => {
    let dosya, surum
    try { dosya = await betikDosyasiAyikla(new Uint8Array(await tar.arrayBuffer())); surum = betikDosyaSurum(new TextDecoder().decode(dosya.subarray(0, 1024))) } catch (e) { say(e.message); return null }
    if (!surum) { say('Dosyada Tahta Ayar betiği yok.'); return null }
    const r = await bg.topluGonder(betikli.map((b) => ({ x: b.x, ad: b.ad, alan: { dosya } })))
    if (r.olmayan.length) say('Gönderilemedi: ' + r.olmayan.join(', '))
    return r.giden.length ? { anlik: r.anlik, toplam: r.giden.length, surum } : null
  }
  const topluKapat = () => topluYaz((x) => { const y = { ...x }; delete y[okul]; return y })
  const topluDurdur = () => {
    const is = topluRef.current[okul], b = is && is.gonderen && baglar.current[is.gonderen]
    topluKapat()
    if (b) b.guncellemeDurdur()
    say('Toplu güncelleme durduruldu.')
  }
  const dene = (t) => { const k = baglar.current[t.id]; if (k) { elleDene.current[t.id] = true; durumYaz(t.id, (x) => ({ ...x, deneniyor: true })); k.yenidenDene() } }
  // Uzaktan başlatma (v2.40): aynı ağdaki bağlı bir tahta uyandırma paketini yollar. Açılan tahta kendisi bağlanır;
  // beklerken bağlantı sık denenir (yoksa deneme arası 60 sn'ye çıkmış olur).
  const baslat = async (hedef) => {
    const p = baslatmaPlani(hedef, planListe, planDurum, ayar.aglar)
    const bul = (id) => planListe.find((t) => t.id === id) || { ad: id }, adi = (id) => bul(id).ad
    const giden = [], olmadi = [], tek = (l, haric = []) => [...new Set(l)].filter((x) => !haric.includes(x))
    await Promise.all(p.isler.map(async (is) => {
      let ok = false
      const g = bul(is.gonderen)
      try {
        if (g.betik) { const c = await wolGonder({ okul: g.okul, tahta: g.betik, macler: is.macler, gizli: kasa.gizli }); ok = !!c.bilgi && c.bilgi.sayi === is.macler.length }
        else ok = (await baglar.current[is.gonderen].komut('uyandir', { macler: is.macler })).ok
      } catch (e) {}
      ;(ok ? giden : olmadi).push(...is.idler)
    }))
    giden.splice(0, giden.length, ...tek(giden)); olmadi.splice(0, olmadi.length, ...tek(olmadi, giden))   // başka ağdan denemede birkaç gönderen olabilir
    giden.filter((id) => bul(id).betik).forEach((id) => {
      const { betik: tahta, okul: o } = bul(id), son = Date.now() + BASLATMA_MS
      const bitir = () => setBetikBaslat((x) => { const y = { ...x }; delete y[tahta]; return y })
      setBetikBaslat((x) => ({ ...x, [tahta]: Date.now() }))
      const tur = async () => {
        if (betikRef.current.acik[tahta] === true) return bitir()
        if (Date.now() >= son) { bitir(); return say(adi(id) + BAGLANMADI) }
        const c = await zilCal(o, [tahta], { govde: 'selam', sureMs: 8000 })
        if (c[tahta]) { setBetikAcik((x) => ({ ...x, ...c })); return bitir() }
        setTimeout(tur, 10000)
      }
      setTimeout(tur, 30000)
    })
    giden.filter((id) => !bul(id).betik).forEach((id) => {
      durumYaz(id, (x) => (bagli(x) ? x : { ...x, deneniyor: false, baslatildi: Date.now() }))
      const bekler = () => { const d = durumlarRef.current[id]; return d && d.baslatildi && !bagli(d) }
      const son = Date.now() + BASLATMA_MS
      const tur = () => {
        if (!bekler()) return
        if (Date.now() >= son) { durumYaz(id, (x) => ({ ...x, baslatildi: null })); say(adi(id) + BAGLANMADI); return }
        if (baglar.current[id]) baglar.current[id].yenidenDene()
        setTimeout(tur, 15000)
      }
      setTimeout(tur, 30000)
    })
    const m = []
    if (giden.length) m.push(giden.map(adi).join(', ') + ': başlatma komutu gitti')
    const den = giden.filter((id) => p.deneme.includes(id))
    if (den.length) m.push(den.map(adi).join(', ') + ' başka ağda, yine de denendi: 3 dakikada açılmazsa ağ hattı ayrıdır')
    if (olmadi.length) m.push(olmadi.map(adi).join(', ') + ': komut gönderilemedi')
    for (const [s, yazi] of Object.entries(SEBEP_YAZI)) { const l = p.olmayan.filter((x) => x.sebep === s); if (l.length) m.push(l.map((x) => adi(x.id)).join(', ') + ': ' + yazi) }
    say((giden.length ? '✓ ' : '') + m.join('. ') + '.')
  }
  const baslatBilgi = (t) => baslatilabilir(t, planListe, planDurum, ayar.aglar)
  const agNotu = (t) => (t ? agAciklama(t, planListe, planDurum, ayar.aglar) : null)
  const baslatNeden = (ad, t, yokla) => {
    const sebep = t && baslatBilgi(t).sebep, not = sebep === 'gonderen-yok' && agNotu(t)
    say(ad + ': uzaktan başlatılamaz. ' + (SEBEP_YAZI[sebep] || SEBEP_YAZI.bilinmiyor) + '.' + (not ? ' ' + not + '.' : '')); yokla()
  }
  // Elle denemenin sonucu söylenir; arka plandaki kendiliğinden denemeler sessizdir.
  const denendi = (t, ok) => {
    if (!elleDene.current[t.id]) return
    delete elleDene.current[t.id]
    say(ok ? '✓ ' + t.ad + ' bağlandı.' : t.ad + ' denendi, yanıt vermedi. Tahta kapalı ya da internetsiz olabilir.')
  }
  // Tahta yeniden kurulunca anahtarı değişir. Kartı herkes gönderebilir: iz kilit ekranıyla karşılaştırılmadan kabul edilmez.
  const kimlikOnay = async (t) => {
    const k = dur(t.id).kimlik
    if (!k) return
    const iz = await kimlikIzi(k.acikAnahtar)
    const ok = await dlg.onay({ baslik: t.ad + ' yeniden kurulmuş', tamam: 'Aynı, onayla',
      metin: <>Tahtanın kilit ekranında alt çubukta yazan <b>Kimlik</b> bununla aynı mı? (v1.0.37 ve öncesinde <b>Öğretmen girişi</b>'ne dokununca görünür.)<span className="kp-iz">{iz}</span>{k.ad !== t.ad && <>Tahta adını <b>{k.ad}</b> olarak bildiriyor; gerçekten {t.ad} tahtası olduğundan emin olun. </>}Farklıysa vazgeçin: bu yanıt sizin tahtanızdan gelmiyor.</> })
    if (!ok) return
    saveTahtalar(tumu.map((x) => (x.id === t.id ? { ...x, peerId: k.peerId, acikAnahtar: k.acikAnahtar, yardimciAcik: k.yardimciAcik } : x)))
      .then(() => { durumYaz(t.id, () => ({ durum: 'bağlanıyor' })); say('✓ ' + t.ad + ' onaylandı, bağlanıyor.') }, (e) => say('Kaydedilemedi: ' + (e.code || e.message)))
  }
  const sec = (id, v) => setSecili((x) => ({ ...x, [id]: v }))
  const detay = detayId && tumu.find((t) => t.id === detayId)
  // Kilitsiz tahtanın ayrıntısı (v2.28)
  const betikSecili = betikDetay && kilitsizler.find((x) => x.tahta === betikDetay)
  const betikAc = (id) => { setDetayId(null); setBetikDetay(id); if (window.innerWidth < 1200) window.scrollTo(0, 0) }
  const betikYokla = async (id) => { const r = await zilCal(okul, [id], { govde: 'selam', sureMs: 8000 }); setBetikAcik((x) => ({ ...x, ...r })); if (!r[id]) say('Tahta yanıt vermedi: kapalı ya da internete bağlı değil.') }
  const betikDosya = async (f, h) => {
    if (!(await dlg.onay({ baslik: h.ad + ': güncelleme gönderilsin mi?', tamam: 'Gönder', metin: f.name + ' içindeki Tahta Ayar betiği yalnız bu tahtaya gider. Tahta açıksa hemen, kapalıysa açılışta yenilenir. Tahtadaki sürüm aynı ya da yeniyse değişmez.' }))) return
    const r = await bg.dosyaGonder(f, h)
    if (r) say(h.ad + (r.anlik ? ': şimdi güncelleniyor ✓' : ': açılışta güncellenecek ✓'))
  }
  const detayAc = (id) => { setBetikDetay(null); setDetayId(id); if (window.innerWidth < 1200) window.scrollTo(0, 0) }
  const sekmeSec = (k) => { setSekme(k); setDetayId(null); setBetikDetay(null); setSecim(false); setSecili({}); window.scrollTo(0, 0) }
  const sekmeTus = (e) => {
    const i = SEKMELER.findIndex((s) => s[0] === sekme), y = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!y) return
    e.preventDefault()
    const k = SEKMELER[(i + y + SEKMELER.length) % SEKMELER.length][0]
    sekmeSec(k)
    const d = e.currentTarget.querySelector('[data-sekme="' + k + '"]'); if (d) d.focus()
  }
  const kilitAdlari = Object.fromEntries(tumu.map((t) => [t.id, t.ad]))
  const betikSatirlar = kilitsizler.map((x) => ({ x, ad: betikAdi(ayar, okul, x, kilitAdlari), tur: zilDestekli(x.betik) ? betikTur(betikAcik[x.tahta]) : 'yok' }))
    .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))
  // Uzaktan başlatmada kilitli ve betikli tahtalar tek listededir; gönderen olarak önce kilitliler seçilir.
  const betikPlan = betikEkle(betikSatirlar.map((b) => ({ tahta: b.x.tahta, kimlik: paketKimligi(okul, b.x.tahta), okul, ad: b.ad, destekli: wolDestekli(b.x.betik), acik: betikAcik[b.x.tahta] })), ayar.aglar)
  const planListe = [...tumu, ...betikPlan.liste], planDurum = { ...durumlar, ...betikPlan.durumlar }
  const betikHedef = (tahta) => betikPlan.liste.find((t) => t.betik === tahta)
  const betikAdDegistir = async (x, ad) => {
    const id = kilitKimligi(okul, x.tahta)
    const r = await dlg.form({ baslik: ad + ' tahtasının adı', tamam: 'Kaydet', alanlar: [{ ad: 'ad', tur: 'metin', etiket: 'Yeni ad', deger: ad, max: 40, zorunlu: true }, katAlani('kat', id)] })
    if (!r) return
    const y = r.ad, katDegisti = await katKaydet({ [id]: r.kat })
    if (!y.trim() || y.trim() === ad) return katDegisti ? undefined : say('Değişiklik yok.')
    try { await tahtaAyarIslem((a) => ({ ...a, betikAdlari: { ...(a.betikAdlari || {}), [paketKimligi(okul, x.tahta)]: y.trim() } })); say('✓ Ad değişti: ' + y.trim()) }
    catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  // Kilidi panelden kurma (v2.44): tahta bekleyen paketten kurar. İlk kez kuruluyorsa panele boş anahtarlı kayıt eklenir;
  // tahta kimlik kartını gönderince "Onayla" çıkar. Daha önce kilitli olan tahta eski kaydıyla kendisi bağlanır.
  const kilitKur = async (x, ad) => {
    if (!(await dlg.onay({ baslik: ad + ' tahtasına kilit kurulsun mu?', tamam: 'Kilidi kur', tehlike: true,
      metin: 'Tahtada 1 dakika geri sayım çıkar, sonra kilit kurulur ve tahta kilitlenir. Kaydedilmemiş çalışma kaybolabilir. Ders olup olmadığı buradan görünmez. Öğretmenlerin tahtayı açabilmesi için Öğretmenler bölümünde kayıtlı olmaları gerekir.' }))) return
    say(ad + ': komut gönderiliyor…')
    const r = await gucGonder({ okul, tahta: x.tahta, islem: 'kilit-kur', gizli: kasa.gizli }).catch(() => 'hata')
    if (r !== 'tamam') return say(ad + ': ' + (GUC_YAZI[r] || 'komut uygulanamadı.'))
    const id = kilitKimligi(okul, x.tahta)
    try { if (!tumu.some((t) => t.id === id)) await saveTahtalar([...tumu, bekleyenKilit(okul, x.tahta, ad)]) } catch (e) { return say('Panele eklenemedi: ' + (e.code || e.message)) }
    setKurulumlar((k) => ({ ...k, [id]: { bas: Date.now() } })); say('✓ ' + ad + ': 1 dakika sonra kilit kuruluyor. Durumu burada yazar.')
    // Kurulum sürerken bağlantı sık denenir (yoksa deneme arası 60 sn'ye çıkmış olur).
    const son = Date.now() + 8 * 60000
    const tur = () => { const d = durumlarRef.current[id]; if (Date.now() > son || (d && (bagli(d) || d.kimlik))) return; if (baglar.current[id]) baglar.current[id].yenidenDene(); setTimeout(tur, 15000) }
    setTimeout(tur, 70000)
  }
  // Kilidi panelden kaldırma (v2.44): betik tahtayı devralır, listeye kendisi yazar; liste birkaç kez yenilenir.
  const kilitKalkti = (t) => {
    delete agSorulan.current[paketKimligi(okul, t.id)]
    // Önceki dönemden kalan "betik açık" ve "bağlı" bilgisi kaldırma bitmiş gibi göstermesin
    setBetikAcik((x) => ({ ...x, [t.id]: undefined })); durumYaz(t.id, (x) => ({ ...x, durum: 'yeniden bağlanıyor' }))
    setKurulumlar((k) => ({ ...k, [t.id]: { kaldir: true, bas: Date.now() } }))
    ;[20000, 45000, 90000, 180000].forEach((ms) => setTimeout(betikYukle, ms))
  }
  // Betikli tahtayı kapatma / yeniden başlatma (v2.42)
  const betikGuc = async (x, ad, islem) => {
    const kapat = islem === 'kapat'
    if (!(await dlg.onay({ baslik: ad + (kapat ? ' kapatılsın mı?' : ' yeniden başlatılsın mı?'), tamam: kapat ? 'Tahtayı kapat' : 'Yeniden başlat', tehlike: true,
      metin: 'Tahtada 1 dakika geri sayım çıkar, süre dolunca tahta ' + (kapat ? 'kapanır.' : 'kapanıp açılır.') + ' Kaydedilmemiş çalışma kaybolur. Bu tahtada kilit olmadığı için ders olup olmadığı buradan görünmez.' }))) return
    say(ad + ': komut gönderiliyor…')
    const r = await gucGonder({ okul, tahta: x.tahta, islem, gizli: kasa.gizli }).catch(() => 'hata')
    if (r === 'tamam' && kapat) {
      kapatilan.current[x.tahta] = Date.now()
      // Geri sayım 60 sn, kapanma birkaç sn: ardından durum bir kez sorulur, yanıt yoksa kart Kapalı olur.
      setTimeout(async () => { const s = await zilCal(okul, [x.tahta], { govde: 'selam', sureMs: 8000 }); setBetikAcik((y) => ({ ...y, ...s })) }, 80000)
    }
    say(r === 'tamam' ? '✓ ' + ad + (kapat ? ' 1 dakika sonra kapanacak.' : ' 1 dakika sonra yeniden başlayacak.') : ad + ': ' + (GUC_YAZI[r] || 'komut uygulanamadı.'))
  }
  // Betikli tahtaya mesaj (v2.54)
  const betikMesaj = async (x, ad) => {
    const m = await dlg.sor({ baslik: ad + ' tahtasına mesaj', etiket: 'Mesaj', coksatir: true, max: 500, tamam: 'Gönder', ipucu: 'Tahtada 15 saniye görünür.' })
    if (!m || !m.trim()) return
    const r = await mesajGonder({ okul, tahta: x.tahta, metin: m, gizli: kasa.gizli }).catch(() => 'hata')
    say(r === 'tamam' ? '✓ ' + ad + ': mesaj tahtada görünüyor.' : ad + ': ' + ({ 'oturum-yok': 'mesaj gösterilmedi, tahta giriş ekranında bekliyor.', saat: 'mesaj gösterilmedi, tahtanın saati yanlış.', ulasilamadi: 'mesaj gitmedi, tahtaya ulaşılamadı.', 'yanit-yok': 'mesaj gönderildi ama tahtadan yanıt gelmedi.' }[r] || 'mesaj gösterilemedi.'))
  }
  // Karart, uyandır, durum (v2.55). Durum istenirse tablo verisi döner, olmazsa null.
  const betikIstek = async (x, ad, is) => {
    const { sonuc, durum } = await istekGonder({ okul, tahta: x.tahta, is, gizli: kasa.gizli }).catch(() => ({ sonuc: 'hata' }))
    if (sonuc !== 'tamam') { say(ad + ': ' + ({ 'oturum-yok': 'olmadı, tahta giriş ekranında bekliyor.', saat: 'olmadı, tahtanın saati yanlış.', ulasilamadi: 'tahtaya ulaşılamadı. Kapalı ya da başka bir işle meşgul olabilir.', 'yanit-yok': 'tahtadan yanıt gelmedi.' }[sonuc] || 'olmadı.')); return null }
    if (is === 'karart' || is === 'uyandir') ekranIsle(x, is)
    if (is === 'karart' || is === 'uyandir') say(ad + (is === 'karart' ? ': ekran karartıldı ✓' : ': ekran uyandırıldı ✓'))
    return durum
  }
  const betikDuzenAl = async (x, ad) => {
    const v = await betikIstek(x, ad, 'durum')
    if (!v) return
    const duzen = duzenTemiz(v.masaustu), kd = kayitliDuzen(ayar, okul)
    if (!duzen) return say(ad + ': kayıtlı düzen yok. Tahtada Tahta Ayar > Masaüstü > Bu düzeni kaydet\'e basın.')
    if (!(await dlg.onay({ baslik: ad + ' tahtasının düzeni alınsın mı?', tamam: 'Al', metin: simgeSayisi(duzen) + ' simgenin adı ve yeri panele kaydedilir' + (kd ? ', şimdiki kayıt (' + duzenYazi(kd) + ') değişir' : '') + '. Dosya alınmaz.' }))) return
    try { await tahtaAyarIslem((a) => duzenKaydet(a, okul, { duzen, tahta: ad, zaman: Date.now() })); say('✓ ' + ad + ' düzeni alındı. Şimdi öteki tahtalara gönderebilirsiniz.') } catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  // Listeden sil (v2.24): yalnız paneldeki kayıt (sonuç, tahtaya özel paket, ad). Tahtadaki betiğe dokunmaz.
  const betikSil = async (x, ad) => {
    if (!(await dlg.onay({ baslik: ad + ' listeden silinsin mi?', tamam: 'Sil', tehlike: true,
      metin: 'Panel kaydı, tahtaya özel paket ve verdiğiniz ad silinir. Tahtadaki betik kalır; tahta açılıp okul paketini uygularsa listeye yeniden girer. Tahtayı tamamen kaldırmak için USB kurulumundaki Kaldır\'ı kullanın.' }))) return
    try {
      const k = paketKimligi(okul, x.tahta)
      await betikTahtaSil(k)
      await tahtaAyarIslem((a) => { const y = { ...(a.betikAdlari || {}) }; delete y[k]; const i = { ...(a.yerImleri || {}) }; delete i[k]; const g = { ...(a.betikAdGiden || {}) }; delete g[k]; const n = { ...(a.aglar || {}) }; delete n[k]; const p = { ...(a.betikGonderim || {}) }; delete p[k]; const m = { ...(a.tahtaDuzenModlari || {}) }; delete m[kilitKimligi(okul, x.tahta)]; const u = { ...(a.betikKutular || {}) }; delete u[k]; return { ...a, betikKutular: u, tahtaDuzenModlari: m, betikGonderim: p, betikAdlari: y, yerImleri: i, betikAdGiden: g, aglar: n } })
      setBetikDetay(null); setBetikler((l) => l.filter((b) => b.tahta !== x.tahta)); say('✓ ' + ad + ' listeden silindi.')
    } catch (e) { say('Silinemedi: ' + (e.code || e.message)) }
  }
  // v2.30.2: Yer imleri düğmesi listeyi kaydedince hemen gönderir (önce yalnız panelde saklıyordu, tahtaya gitmediği anlaşılmıyordu).
  // Kilitsiz tahtalara okul paketi ve okulun yer imleri (v2.25). Liste boşken de görünür: yeni kurulan tahta ilk paketle listeye girer.
  // v2.33: kilit + betik tek ZIP; belleğe konup tahtada Kilit-Pano simgesiyle kurulur.
  const usbIndir = !!surumler.length && <div className="kp-toplu-guncel">
    <div><b>USB kurulum paketi</b> <span className="kp-soluk">· sürüm {surumler[0].surum}</span></div>
    <small className="kp-soluk kp-blok">ZIP'i açıp içindekileri belleğe kopyalayın, tahtada Kilit-Pano simgesine çift tıklayın. İndirmek için GitHub'a giriş yapmış olmalısınız; giriş yoksa sayfa 404 gösterir.</small>
    <div className="kp-eylemler"><a className="kp-btn" href={usbPaketAdresi(surumler[0].surum)} target="_blank" rel="noopener"><Ikon ad="indir" boy={18} />Son sürümü indir</a></div>
  </div>
  const kilitsizEylemler = <>
    <button type="button" className="kp-btn kp-btn-sade kp-btn-mavi kp-adlar-btn" disabled={bg.surer} onClick={() => bg.gonder(null)}><Ikon ad="ayar" boy={18} />Kilitsiz tahtalara ayar…</button>
    <button type="button" className="kp-btn kp-btn-sade kp-btn-mavi kp-adlar-btn" style={{ marginLeft: 8 }} disabled={bg.surer} onClick={() => bg.gonder(null, { ekler: ['imler'], sormadan: true })}><Ikon ad="liste" boy={18} />Yer imleri ({okulImleri(ayar, okul).length})</button></>
  const turler = [...buOkul.map((t) => durumBilgi(dur(t.id)).tur), ...betikSatirlar.map((b) => b.tur)]
  const sayi = (f) => turler.filter((x) => filtreUyar(f, x)).length
  const gorunen = buOkul.filter((t, i) => filtreUyar(filtre, turler[i])), betikGorunen = betikSatirlar.filter((b) => filtreUyar(filtre, b.tur))
  const gorunenIdler = [...gorunen.map((t) => t.id), ...betikGorunen.map((b) => 'b:' + b.x.tahta)]
  const hepsiSecili = gorunenIdler.length > 0 && gorunenIdler.every((id) => secili[id])
  const secimBitir = () => { setSecim(false); setSecili({}); setSecimIs(false) }
  const basili = (id) => { if (!secim) { setDetayId(null); setBetikDetay(null); setSecim(true); setSecili({ [id]: true }) } else sec(id, !secili[id]) }
  const secimIsi = (is) => () => secimIs.yap(is, secililer.map((t) => ({ t, d: dur(t.id) })), betikSecililer)
  const secimKapali = [...secililer.filter((t) => durumBilgi(dur(t.id)).tur === 'yok' && !baslatBilgi(t).sebep), ...betikSecililer.filter((b) => b.acik === false).map((b) => betikHedef(b.x.tahta)).filter((h) => h && !baslatBilgi(h).sebep)]
  const secimGruplar = [
    ['Ekran', [{ ad: 'Mesaj gönder', alt: '15 saniye görünür', ikon: 'mesaj', f: secimIsi('mesaj') }, { ad: 'Ekranı karart', ikon: 'karart', f: secimIsi('karart') }, { ad: 'Ekranı uyandır', ikon: 'gunes', f: secimIsi('uyandir') }]],
    ['Ayarlar', [{ ad: 'Ayarları uygula…', alt: 'Chrome, Firefox, klasör, saat: seçtiklerin', ikon: 'ayar', renk: 'camgobegi', f: secimIsi('uygula') }, { ad: 'Yer imleri…', alt: okulImleri(ayar, okul).length + ' site, düzenleyip gönder', ikon: 'liste', renk: 'mor', f: secimIsi('imler') },
      { ad: 'Masaüstü düzenini gönder', alt: duzenSatirYazi(ayar, schools) || 'Henüz düzen alınmadı', ikon: 'duzen', renk: 'mor', f: secimIsi('duzen') },
      { ad: 'Düzen ayarı…', alt: 'Kilitli, taşınabilir ya da pasif', ikon: 'kilit', renk: 'mor', f: () => duzenModu([...secililer.map((t) => t.id), ...betikSecililer.map((b) => kilitKimligi(okul, b.x.tahta))], seciliSayi + ' tahta') }, { ad: 'Ayarları geri al…', alt: 'Yalnız seçtiklerin geri alınır', ikon: 'geri', f: secimIsi('geri') }]],
    ['Güncelleme', [{ ad: 'Uygulamayı güncelle', alt: 'Sürüm listeden seçilir', ikon: 'yukle', renk: 'yesil', kapali: !!toplu || yaySurer || surumSec.iniyor, f: () => topluSec(secililer, betikSecililer) }, { ad: "Pardus'u güncelle", ikon: 'yenile', f: secimIsi('sistem') }]],
    ['Güç', [secimKapali.length && { ad: 'Kapalı olanları başlat', alt: secimKapali.length + ' tahta uzaktan açılabilir', ikon: 'guc', f: () => baslat(secimKapali) }, { ad: 'Yeniden başlat', ikon: 'yenile', f: secimIsi('yeniden-baslat') }, { ad: 'Kapat', ikon: 'guc', renk: 'kirmizi', f: secimIsi('kapat') }]]
  ]

  const yenile = () => { arkaKes(); setDurumlar({}); setYenileTur((x) => x + 1) }
  // Sağlık (v2.64): yalnız açık ve güncel tahtalara sorulur
  const saglikTahtalari = () => [
    ...buOkul.map((t) => { const d = dur(t.id); return { id: t.id, ad: t.ad, kat: katYazi(ayar, t.id), sebep: !bagli(d) ? 'Kapalı ya da bağlı değil' : !saglikDestekli({ kilit: d.surum || '', betik: d.betik && d.betik.surum }) ? 'Önce güncelleyin' : null,
      getir: async () => { const b = baglar.current[t.id], r = b && await b.komut('saglik'); return r && r.ok ? r.veri : null } } }),
    ...betikSatirlar.map((b) => ({ id: 'b:' + b.x.tahta, ad: b.ad, kat: katYazi(ayar, kilitKimligi(okul, b.x.tahta)), sebep: betikAcik[b.x.tahta] !== true ? 'Kapalı ya da bağlı değil' : !saglikDestekli({ betik: b.x.betik }) ? 'Önce güncelleyin' : null,
      getir: async () => { const r = await istekGonder({ okul, tahta: b.x.tahta, is: 'saglik', gizli: kasa.gizli }); return r.sonuc === 'tamam' ? r.durum : null } }))]
  const secimAc = () => { setSecim(!secim); setSecili({}) }
  const kapaliTahta = [...buOkul.filter((t) => durumBilgi(dur(t.id)).tur === 'yok' && !dur(t.id).kimlik && !dur(t.id).baslatildi), ...betikPlan.liste.filter((t) => betikAcik[t.betik] === false && !betikBaslat[t.betik])], baslar = kapaliTahta.filter((t) => !baslatBilgi(t).sebep)
  const guncelKapali = !topluYenilenir(toplu) || yaySurer || bg.surer || surumSec.iniyor
  // Uyarı isteyen tahtalar (v2.72): üstteki kırmızı kart ve karedeki sağlık yuvarlağı
  const hepsi = [...buOkul.map((t) => { const d = dur(t.id), b = (d && d.betik) || {}; return { id: t.id, ad: t.ad, takildi: b.takildi, ani: b.ani, ac: () => detayAc(t.id) } }),
    ...betikSatirlar.map((b) => ({ id: paketKimligi(okul, b.x.tahta), ad: b.ad, takildi: takildi[b.x.tahta], ani: aniKap[b.x.tahta], ac: () => betikAc(b.x.tahta) }))]
  const sik = aniUyarilari(hepsi.map((o) => ({ id: o.id, ani: o.ani, gorulen: takildiGor['ani:' + o.id] })))
  const tk = hepsi.map((o) => ({ ...o, gor: o.id, u: takildiUyari(o.takildi, takildiGor[o.id]) })).filter((o) => o.u), an = hepsi.filter((o) => sik[o.id]).map((o) => ({ ...o, gor: 'ani:' + o.id, u: sik[o.id] }))
  const uyarilar = [...tk, ...an].sort((a, b) => b.u.z - a.u.z)
  const sorunlu = new Set(uyarilar.map((o) => o.id)), uyariOf = (id) => uyarilar.filter((o) => o.id === id)
  const digerGruplar = [
    ['Tahtalar', [
      { ad: 'Tahta ekle', alt: "Kurulumun sonunda çıkan QR'ı okut", ikon: 'arti', renk: 'yesil', f: () => setEkle(true) },
      buOkul.length + kilitsizler.length > 0 && { ad: 'Birkaç tahta seç', alt: 'Ya da bir tahtaya basılı tut · seçtiklerine ortak iş yap', ikon: 'kutu', f: secimAc },
      buOkul.length && { ad: 'Adları düzenle', alt: 'Sınıf adlarını tek pencerede değiştir', ikon: 'kalem', f: () => adDuzenle(buOkul) },
      buOkul.length + betikSatirlar.length > 0 && { ad: 'Katları düzenle', alt: 'Hangi tahta kaçıncı katta', ikon: 'kalem', f: () => katDuzenle([...buOkul, ...betikSatirlar.map((b) => ({ id: kilitKimligi(okul, b.x.tahta), ad: b.ad }))]) },
      kapaliTahta.length && { ad: 'Kapalı tahtaları başlat', alt: baslar.length ? baslar.length + ' / ' + kapaliTahta.length + ' tahta uzaktan açılabilir' : SEBEP_YAZI[baslatBilgi(kapaliTahta[0]).sebep], ikon: 'guc', renk: 'yesil', kapali: !baslar.length, f: () => baslat(kapaliTahta) },
      buOkul.length + kilitsizler.length > 0 && { ad: 'Tahtaların sağlığına bak', alt: 'Açık tahtaları ölçer, sorunlular üstte', ikon: 'acil', renk: 'yesil', f: () => setSaglikAcik(true) },
      { ad: 'Bağlantıları yenile', ikon: 'yenile', f: yenile }]],
    ['Ayar gönder', [
      buOkul.length && { ad: 'Kilitli tahtalara ayar', alt: 'Önce bir tahtada denenir, sonra hepsine gider', ikon: 'ayar', renk: 'camgobegi', kapali: !topluYenilenir(toplu) || yaySurer, f: () => yay.baslat(buOkul) },
      { ad: 'Kilitsiz tahtalara ayar', ikon: 'ayar', renk: 'camgobegi', kapali: bg.surer, f: () => bg.gonder(null) },
      { ad: 'Kilitsiz tahtalara yer imleri', alt: okulImleri(ayar, okul).length + ' site', ikon: 'liste', renk: 'mor', kapali: bg.surer, f: () => bg.gonder(null, { ekler: ['imler'], sormadan: true }) },
      gonderilirDuzen(ayar, okul) && { ad: 'Kilitsiz tahtalara masaüstü düzeni', alt: duzenYazi(kayitliDuzen(ayar, okul)), ikon: 'yukle', renk: 'mor', kapali: bg.surer, f: () => bg.gonder(null, { ekler: ['duzen'] }) },
      kayitliDuzen(ayar, okul) && { ad: 'Masaüstü düzenini okullara gönder…', alt: 'Kilitli ve kilitsiz tahtalar, okulları siz seçersiniz', ikon: 'okul', renk: 'mor', kapali: dagit.surer, f: dagit.gonder }]],
    ['Sürüm ve kurulum', [
      { ad: 'Hepsini güncelle', alt: surumSec.iniyor ? 'İndiriliyor…' : 'Sürüm listeden seçilir', ikon: 'yukle', renk: 'yesil', kapali: guncelKapali, f: () => topluSec(buOkul) },
      surumler.length && { ad: 'USB kurulum paketini indir', alt: 'Sürüm ' + surumler[0].surum + ". ZIP içindekileri belleğe kopyala, tahtada Kilit-Pano simgesine çift tıkla. GitHub'a giriş yapmış olmalısın, yoksa 404 çıkar.", ikon: 'indir', renk: 'camgobegi', href: usbPaketAdresi(surumler[0].surum) }]]]

  const kilitliKart = (t) => <TahtaKart soluk={!filtreUyar(filtre, durumBilgi(dur(t.id)).tur)} sorun={sorunlu.has(t.id)} kat={katYazi(ayar, t.id)} key={t.id} uyg={uygulamaDurumu(surumler, { kilit: surumlu[t.id] && surumlu[t.id].surum, bekleyen: dur(t.id).bekleyenSurum })} t={t} d={dur(t.id)} adlar={adlar} usbler={ayar.usbler} secim={secim} secili={!!secili[t.id]} sec={sec} basili={basili} detay={detayAc} hizli={hizli} baslatOlmaz={() => baslatNeden(t.ad, t, () => { const k = baglar.current[t.id]; if (k) k.yenidenDene() })} baslat={baslatBilgi(t).sebep ? null : baslat} kimlikOnay={kimlikOnay} aktif={!secim && detayId === t.id} />
  const betikKart = (b) => <BetikKart soluk={!filtreUyar(filtre, b.tur)} pardus={pardusSayi[b.x.tahta]} sorun={sorunlu.has(paketKimligi(okul, b.x.tahta))} karanlik={karanlik[b.x.tahta] === true} kat={katYazi(ayar, kilitKimligi(okul, b.x.tahta))} kurulum={kurulumDurum(kilitKimligi(okul, b.x.tahta), betikAcik[b.x.tahta])} key={'b:' + b.x.tahta} secim={secim} secili={!!secili['b:' + b.x.tahta]} sec={sec} basili={basili} is={betikIs(b.x)} uyg={uygulamaDurumu(surumler, { betik: b.x.betik, gonderildi: yeniBetikBekler(betikIs(b.x)) })} x={b.x} ad={b.ad} yeniBetik={toplu && (toplu.kilitsiz || []).includes(b.x.tahta) && !betikGuncel(b.x) ? toplu.betikSurum : null} acik={zilDestekli(b.x.betik) ? betikAcik[b.x.tahta] : false} detay={betikAc} aktif={!secim && betikDetay === b.x.tahta} baslatOlmaz={() => baslatNeden(b.ad, betikHedef(b.x.tahta), async () => { const r = await zilCal(okul, [b.x.tahta], { govde: 'selam', sureMs: 8000 }); if (r[b.x.tahta]) setBetikAcik((x) => ({ ...x, ...r })) })} basliyor={!!betikBaslat[b.x.tahta]} baslat={b.tur === 'yok' && !baslatBilgi(betikHedef(b.x.tahta)).sebep ? () => baslat([betikHedef(b.x.tahta)]) : null} />
  // Bina: kilitli ve kilitsiz tahtalar aynı katta yan yana (v2.84)
  const katlar = genis ? binaKatlari([...buOkul.map((t) => ({ id: t.id, t })), ...betikSatirlar.map((b) => ({ id: kilitKimligi(okul, b.x.tahta), b }))], ayar, (o) => o.id) : []
  // Sağdaki ayrıntı boş kalmasın: seçim yoksa binadaki ilk tahta açılır
  const ilk = ikili && sekme === 'tahta' && liste !== null && !secim && !detay && !betikSecili && katlar.length ? katlar[0][1][0] : null
  ilkAc.current = ilk && (() => (ilk.t ? detayAc(ilk.t.id) : betikAc(ilk.b.x.tahta)))
  const okulBas = (() => { const ic = <><span className="kp-okul-ik"><Ikon ad="okul" boy={20} /></span><b>{okulAdi}</b></>
    return schools.length > 1 ? <button type="button" className="kp-okul" onClick={okulDegistir} aria-label={'Okul: ' + okulAdi + '. Değiştirmek için dokunun'}>{ic}<span className="kp-okul-sec">Değiştir</span></button> : <p className="kp-okul">{ic}</p> })()
  const onayBekler = !!bekleyenSayi && <button type="button" className="kp-onay-bekler" onClick={() => sekmeSec('ogretmen')}>{bekleyenSayi} öğretmen onay bekliyor<Ikon ad="sag" boy={16} /></button>
  const suzgec = <div className="kp-serit" role="group" aria-label="Duruma göre süz">
    {FILTRELER.map(([f, ad]) => <button type="button" key={f} aria-pressed={filtre === f} className={'f-' + f + (f === 'yok' && sayi('yok') ? ' uyari' : '')} onClick={() => setFiltre(f)}><small>{ad}</small><b>{sayi(f)}</b></button>)}
  </div>
  const icte = genis && sekme === 'tahta'   // bilgisayarda okul adı ve düğmeler binanın üstünde, tek satırda

  return (
    <>
      {ust}
      {tumu.map((t, i) => <TahtaBag key={t.id + ':' + yenileTur} t={t} sira={i} kasa={kasa} ayar={ayar} schools={schools} kayit={kayit} durumYaz={durumYaz} denendi={denendi} />)}
      <div className={'kp-cerceve' + (seciliSayi && sekme === 'tahta' ? ' cubuklu' : '')}>
        <nav className="kp-nav" role="tablist" aria-label="Kilit-Pano bölümleri" onKeyDown={sekmeTus}>
          {SEKMELER.map(([k, i, l]) => (
            <button type="button" key={k} role="tab" data-sekme={k} aria-selected={sekme === k} tabIndex={sekme === k ? 0 : -1} onClick={() => sekmeSec(k)}>
              <span className="kp-nav-ik"><Ikon ad={i} boy={20} /></span><span>{l}</span>
              {k === 'tahta' && <span className="kp-nav-sayi">{buOkul.length + kilitsizler.length}</span>}
              {k === 'ogretmen' && bekleyenSayi ? <span className="kp-rozet" aria-label={bekleyenSayi + ' onay bekliyor'}>{bekleyenSayi}</span> : null}
            </button>))}
        </nav>
        <main className="kp-govde" role="tabpanel">
          {/* Hangi okuldayım (v2.75): birden çok okul varsa dokununca değişir */}
          {!icte && okulBas}
          {sekme === 'tahta' ? !genis && onayBekler
            : <p className="kp-sayfa-alt">{buOkul.length + kilitsizler.length} tahta · {basvurular.filter((b) => b.okul === okul && b.durum === 'onayli').length} öğretmen{bekleyenSayi ? <> · <em>{bekleyenSayi} onay bekliyor</em></> : null}</p>}

          {sekme === 'tahta' && <div className={'kp-ikili' + (detay || betikSecili ? ' detayli' : '')}>
            <div className="kp-liste-alani">
              {icte && (liste === null || !(buOkul.length + kilitsizler.length)) && okulBas}
              {liste === null ? (
                <div className="kp-tablo-kap"><table className="kp-tablo kp-iskelet" aria-label="Tahtalar yükleniyor"><tbody>
                  {[0, 1, 2].map((i) => <tr key={i}><td style={{ height: 52 }}><span style={{ width: 80 }} /></td><td><span style={{ width: '60%' }} /></td></tr>)}</tbody></table></div>
              ) : !buOkul.length && !kilitsizler.length ? (
                <Bos baslik="Bu okulda tahta yok" metin="Kilitli tahta: kurulumun sonunda çıkan QR'ı okutun. Kilitsiz tahta: USB'den Yalnız betik ile kurun; okula bir ayar gönderin, tahta açılışta uygulayıp listeye girer.">
                  <button type="button" className="kp-btn kp-btn-birincil" onClick={() => setEkle(true)}><Ikon ad="arti" boy={18} />Tahta ekle</button>
                  <div style={{ marginTop: 10 }}>{kilitsizEylemler}</div>{usbIndir}</Bos>
              ) : <>
                {!genis && suzgec}
                <div className="kp-ust-satir">{icte && okulBas}
                {secim ? <div className="kp-toplu kp-secim-bas"><b>Tahtalara dokunup seç</b>
                  <button type="button" className="kp-btn" onClick={() => setSecili((x) => { const y = { ...x }; gorunenIdler.forEach((id) => { y[id] = !hepsiSecili }); return y })}>{hepsiSecili ? 'Seçimi kaldır' : 'Hepsini seç'}</button>
                  <button type="button" className="kp-btn kp-btn-birincil" onClick={secimAc}>Bitti</button></div>
                : <div className="kp-toplu">
                  {!!buOkul.length && <><button type="button" className="kp-btn kp-btn-kilitle kp-btn-buyuk" onClick={() => herkese('kilitle')}><Ikon ad="kilit" boy={20} />Hepsini kilitle</button>
                  <button type="button" className="kp-btn kp-btn-ac kp-btn-buyuk" onClick={() => hepsiniAc(buOkul)}><Ikon ad="kilitAcik" boy={20} />Hepsini aç</button></>}
                  <button type="button" className="kp-btn kp-btn-buyuk kp-diger-btn" aria-haspopup="dialog" onClick={() => setDiger(true)}><Ikon ad="ayarlar" boy={20} />Diğer</button>
                </div>}</div>
                {icte && onayBekler}
                {surumSec.el}
                {!secim && (() => {
                  const l = uyarilar
                  return l.length ? <div className="kp-takildi" role="alert">
                    <div className="kp-takildi-bas"><Ikon ad="acil" boy={20} /><b>{tk.length && an.length ? 'Dikkat isteyen tahtalar' : an.length ? 'Sık sık düzgün kapanmıyor' : l.length === 1 ? 'Tahta takıldı' : l.length + ' tahta takıldı'}</b>
                      <button type="button" className="kp-ikonbtn" aria-label="Uyarıyı kapat" title="Gördüm, kapat" onClick={() => takildiKapat(l)}><Ikon ad="kapat" boy={18} /></button></div>
                    {(takildiHepsi ? l : l.slice(0, 2)).map((o) => <button type="button" key={o.gor} className="kp-takildi-satir" onClick={o.ac}><span><b>{o.ad}</b><small>{o.gor !== o.id ? o.u.alt + ' · son: ' + o.u.zaman : (an.length ? 'Tahta takıldı bildirimi · ' : '') + o.u.zaman + ' · ' + o.u.alt}</small></span><Ikon ad="sag" boy={18} /></button>)}
                    {l.length > 2 && <button type="button" className="kp-takildi-satir kp-takildi-hepsi" aria-expanded={takildiHepsi} onClick={() => setTakildiHepsi(!takildiHepsi)}>{takildiHepsi ? 'Daralt' : (l.length - 2) + ' uyarı daha'}</button>}
                  </div> : null })()}
                {!secim && !toplu && eskiTahta > 0 && <div className="kp-yeni-surum" role="status" title={surumler[0].not || undefined}>
                  <span><b>{eskiTahta} tahta eski sürümde</b><small>Yeni sürüm {surumler[0].surum}</small></span>
                  <button type="button" className="kp-btn kp-btn-birincil" disabled={yaySurer || bg.surer || surumSec.iniyor} onClick={() => topluSec(buOkul)}>{surumSec.iniyor ? 'İndiriliyor…' : 'Güncelle'}</button>
                </div>}
                {!secim && Date.now() - pardusGizli > 7 * 86400000 && (() => {
                  const kl = buOkul.filter((t) => { const d = dur(t.id); return bagli(d) && d.betik && d.betik.pardus > 0 }).map((t) => ({ t, d: dur(t.id) }))
                  const bl = betikSatirlar.filter((b) => betikAcik[b.x.tahta] === true && pardusSayi[b.x.tahta] > 0).map((b) => ({ x: b.x, ad: b.ad, acik: true })), n = kl.length + bl.length
                  return n ? <div className="kp-yeni-surum kp-pardus-kart" role="status">
                    <span><b>{n} tahtada Pardus güncellemesi</b><small>En çok {Math.max(...kl.map((o) => o.d.betik.pardus), ...bl.map((o) => pardusSayi[o.x.tahta]))} paket</small></span>
                    <button type="button" className="kp-btn" disabled={secimIs.surer || bg.surer} onClick={() => secimIs.yap('sistem', kl, bl)}>Güncelle…</button>
                    <button type="button" className="kp-ikonbtn" aria-label="Bu kartı 7 gün gizle" title="7 gün gizle" onClick={() => { const z = Date.now(); setPardusGizli(z); try { localStorage.setItem('kp-pardus-gizli', z) } catch (e) {} }}><Ikon ad="kapat" boy={18} /></button>
                  </div> : null })()}
                {toplu && (() => {
                  // Listeden silinmiş tahta sayılmaz. Kilitsiz tahtalar betiğin sürümüyle sayılır.
                  const is = { ...toplu, ids: toplu.ids.filter((id) => tumu.some((t) => t.id === id)) }, o = topluOzet(is, surumlu), adi = (id) => (tumu.find((t) => t.id === id) || { ad: id }).ad
                  const ks = betikSatirlar.filter((b) => (toplu.kilitsiz || []).includes(b.x.tahta)), ksTamam = (b) => betikGuncel(b.x), ksBekleyen = ks.filter((b) => !ksTamam(b))
                  const g = toplu.gonderen && tumu.find((t) => t.id === toplu.gonderen), yuzde = g && dur(g.id).ilerleme
                  const hal = (h) => is.ids.filter((id) => topluHal(id, surumlu[id], is) === h), tamam = [...hal('kuruldu'), ...hal('guncel')], kapali = hal('bagli-degil'), eskiler = kapali.filter((id) => surumlu[id] && surumlu[id].surum), belirsiz = kapali.filter((id) => !eskiler.includes(id))
                  return (
                    <div className="kp-toplu-guncel" role="status">
                      <div><b>Toplu güncelleme {toplu.surum}</b> <span className="kp-soluk">· {topluSayi(o, is.ids.length, ks.filter(ksTamam).length, ks.length)} güncel{o.hata ? ' · ' + o.hata + ' olmadı' : ''}</span></div>
                      {g && <div><small>{g.ad} gönderiliyor{yuzde != null ? ' · %' + yuzde : ''}</small><div className="kp-ilerleme"><i style={{ width: (yuzde || 0) + '%' }} /></div></div>}
                      {!g && !!o.sirada && topluGonderen(isler) && <small className="kp-soluk kp-blok">Sırada: başka okuldaki gönderim bitince başlar.</small>}
                      {!!hal('alindi').length && <small className="kp-blok">Paket tahtada, kilitlenince kurulacak: {hal('alindi').map(adi).join(', ')} (panel açık kalmasa da olur)</small>}
                      {!!hal('acik').length && <small className="kp-soluk kp-blok">Kilitlenince güncellenecek: {hal('acik').map(adi).join(', ')}. Panel açık olmalı.</small>}
                      {!!eskiler.length && <small className="kp-soluk kp-blok">Bağlanınca güncellenecek: {eskiler.map((id) => adi(id) + ' (' + surumlu[id].surum + ')').join(', ')}. Panel açık olmalı.</small>}
                      {!!belirsiz.length && <small className="kp-soluk kp-blok">Şu an bağlı değil, sürümü bilinmiyor: {belirsiz.map(adi).join(', ')}. Bağlanınca bakılır, eskiyse güncellenir.</small>}
                      {!!o.hata && <small className="kp-blok">Olmayan: {is.ids.filter((id) => ['hata', 'reddedildi'].includes(topluHal(id, surumlu[id], is))).map(adi).join(', ')}</small>}
                      {!!tamam.length && <small className="kp-blok">Güncel: {tamam.map(adi).join(', ')}</small>}
                      {ks.length > ksBekleyen.length && <small className="kp-blok">Kilitsizlerden güncel: {ks.filter(ksTamam).map((b) => b.ad).join(', ')}</small>}
                      {!!ksBekleyen.length && <small className="kp-soluk kp-blok">Kendisi güncellenecek: {ksBekleyen.map((b) => b.ad).join(', ')} (açıksa birkaç dakikada, kapalıysa açılınca; panel açık kalmasa da olur)</small>}
                      <div className="kp-eylemler">{o.bitti
                        ? <button type="button" className="kp-btn" onClick={topluKapat}>Kapat</button>
                        : <button type="button" className="kp-btn kp-btn-sade kp-btn-kirmizi" onClick={topluDurdur}>Durdur</button>}</div>
                    </div>)
                })()}
                <YayilimKart y={yay} okul={okul} tumu={tumu} durumlar={durumlar} />
                {genis && <Bina cati={suzgec} katlar={katlar} ciz={(o) => (o.t ? kilitliKart(o.t) : betikKart(o.b))} kilitlenir={(l) => l.filter((o) => o.t).map((o) => o.t)} katiKilitle={(h) => herkese('kilitle', {}, h)}
                  katSec={() => katDuzenle(katlar[katlar.length - 1][1].map((o) => ({ id: o.id, ad: o.t ? o.t.ad : o.b.ad })))} />}
                {!genis && !!buOkul.length && <ul className="kp-izgara" aria-label="Kilitli tahtalar">
                  {katli(gorunen, ayar, (t) => t.id, kilitliKart)}
                </ul>}
                {!genis && !!betikGorunen.length && <>
                  <h2 className="kp-bolum-bas">Kilitsiz tahtalar</h2>
                  <ul className="kp-izgara" aria-label="Kilitsiz tahtalar">
                    {katli(betikGorunen, ayar, (b) => kilitKimligi(okul, b.x.tahta), betikKart)}
                  </ul></>}
                {!genis && !gorunen.length && !betikGorunen.length && <p className="kp-bolum-bos">Bu süzgeçte tahta yok.</p>}
                {!!seciliSayi && (
                  <div className="kp-secim-cubuk" role="region" aria-label="Seçili tahtalar için işlemler">
                    <b>{seciliSayi} seçili</b>
                    {!!secililer.length && <button type="button" className="kp-btn kp-btn-kilitle" onClick={() => herkese('kilitle', {}, secililer)}><Ikon ad="kilit" boy={17} />Kilitle</button>}
                    {!!secililer.length && <AcDugmesi ac={(dk) => herkese('ac', acmaVerisi(dk), secililer)} />}
                    <button type="button" className="kp-btn kp-btn-birincil" disabled={secimIs.surer || bg.surer} onClick={() => setSecimIs(true)}><Ikon ad="ayarlar" boy={17} />{secimIs.surer ? 'Gönderiliyor…' : 'İşlem seç…'}</button>
                    <button type="button" className="kp-ikonbtn" aria-label="Seçimi bitir" title="Bitir" onClick={secimBitir}><Ikon ad="kapat" boy={20} /></button>
                  </div>)}
              </>}
            </div>
            {betikSecili && <BetikDetay okul={okul} kasa={kasa} ayar={ayar} uyarilar={uyariOf(paketKimligi(okul, betikSecili.tahta))} pardus={pardusSayi[betikSecili.tahta]} karanlik={karanlik[betikSecili.tahta] === true} agNotu={agNotu(betikHedef(betikSecili.tahta))} kat={katYazi(ayar, kilitKimligi(okul, betikSecili.tahta))} kurulum={kurulumDurum(kilitKimligi(okul, betikSecili.tahta), betikAcik[betikSecili.tahta])} is={betikIs(betikSecili)} duzenMod={{ yazi: duzenModYazi(ayar, okul, kilitKimligi(okul, betikSecili.tahta)), f: (ad) => duzenModu([kilitKimligi(okul, betikSecili.tahta)], ad) }} duzen={gonderilirDuzen(ayar, okul, kilitKimligi(okul, betikSecili.tahta)) && duzenSatirYazi(ayar, schools)} duzenGonder={betikDuzenGonder} guc={betikGuc} mesaj={betikMesaj} istek={betikIstek} duzenAl={betikDuzenAl} sifirla={bg.sifirla} kilitKur={kilitKur} depo={betikDepo[betikSecili.tahta]} key={'b:' + betikSecili.tahta} surumler={surumler} say={say} x={betikSecili} ad={betikAdi(ayar, okul, betikSecili, kilitAdlari)} acik={betikAcik[betikSecili.tahta]} surer={bg.surer} otoGiris={bg.otoGiris} gonder={bg.gonder} dosyaGonder={betikDosya} yokla={betikYokla} basliyor={!!betikBaslat[betikSecili.tahta]} baslat={() => baslat([betikHedef(betikSecili.tahta)])} baslatSebep={baslatBilgi(betikHedef(betikSecili.tahta)).sebep}
              imSayi={(((ayar.yerImleri || {})[paketKimligi(okul, betikSecili.tahta)]) || okulImleri(ayar, okul)).length} adDegistir={betikAdDegistir} sil={betikSil} geri={() => setBetikDetay(null)} />}
            {detay && <TahtaDetay uyarilar={uyariOf(detay.id)} kat={katYazi(ayar, detay.id)} kurulum={kurulumDurum(detay.id)} kilitKalkti={kilitKalkti} key={detay.id} surumler={surumler} t={detay} d={dur(detay.id)} durumYazBir={(f) => durumYaz(detay.id, f)} b={baglar.current[detay.id]} kimlikOnay={() => kimlikOnay(detay)} adDuzenle={() => adDuzenle([detay])} yenidenKur={() => setEkle(detay)} dene={() => dene(detay)} baslat={() => baslat([detay])} baslatSebep={baslatBilgi(detay).sebep} agNotu={agNotu(detay)} kasa={kasa} ayar={ayar} adlar={adlar} schools={schools} say={say}
              geri={() => setDetayId(null)} sil={(id) => kaydet(tumu.filter((x) => x.id !== id))} durumYaz={durumYaz} />}
          </div>}
          {sekme === 'ogretmen' && <Ogretmenler okul={okul} kasa={kasa} kasaKaydet={kasaKaydet} basvurular={basvurular} say={say} />}
          {sekme === 'usb' && <UsbBellekler gizli={kasa.gizli} okul={okul} schools={schools} ayar={ayar} say={say} tahtalar={tumu} />}
          {sekme === 'ayar' && <Ayarlar duzenDagit={dagit} duzenOzel={ozelModlar(ayar, [...buOkul.map((t) => t.id), ...betikSatirlar.map((b) => kilitKimligi(okul, b.x.tahta))]).length} ayar={ayar} kasa={kasa} kasaKaydet={kasaKaydet} schools={schools} okul={okul} dersSurumleri={buOkul.map((t) => dur(t.id).dersSurum)} say={say} kilitle={() => { hatirlaYaz(''); setKasaDurum(null) }} />}
        </main>
      </div>
      {bg.el}
      {secimIs.el}
      {secimAcik && <DigerIsler baslik={seciliSayi + ' tahtaya işlem'} gruplar={secimGruplar} kapat={() => setSecimIs(false)} />}
      {diger && <DigerIsler gruplar={digerGruplar} kapat={() => setDiger(false)} />}
      {saglikAcik && <TopluSaglik tahtalar={saglikTahtalari()} kapat={() => setSaglikAcik(false)} />}
      {ekle && <TahtaEkle okul={okul} okulAdi={okulAdi} liste={tumu} kaydet={kaydet} say={say} hedef={ekle === true ? null : ekle} kapat={() => setEkle(false)} />}
      <Bildirim msg={msg} kapat={() => say('')} yukari={!!seciliSayi && sekme === 'tahta'} />
    </>)
}

export function TahtalarEditor(p) {
  return <div className="kp-app kp-ui"><DiyalogSaglayici><Uygulama {...p} /></DiyalogSaglayici></div>
}
