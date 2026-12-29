// Kilit-Pano: kilitsiz (yalnız betikli) okul, v2.19. Mehmet Karadeniz, 2026-2027
// Bu okulda kilit yok; Tahta Ayar betiği (2.5.0+) açılışta panelin imzalı okul paketini bir kez okur ve uygular.
// 1) Kurulum: Kilit-Pano USB belleğinden ("Yalnız betik, panelden yönetilir"); v2.22'den beri panelden dosya inmez.
//    Kilitli tahtada kilit kaldırılınca betik bu okula kendiliğinden geçer (tahta-kilit 1.0.32).
//    Paketteki "güncelleme dosyası" .sh ya da kilitli tahtalara giden tahta-kilit-X.Y.Z.tar.gz olabilir (içinden betik çıkar).
// 2) Okul paketi: adımlar, yer imleri, sistem güncellemesi, isteğe bağlı yeni betik. "Gönder" sürümü bir artırır.
// 3) Tahtalar: paketi uygulayan tahtaların yazdığı sonuç (yalnız iş yapınca yazılır; Firestore yükü küçük).
// 4) Tahta paketi (v2.20, betik 2.6.0+): listedeki bir tahtaya ayrı paket, betikPaket/<okul>--<tahta>. Tahta önce okul
//    paketini, sonra kendininkini uygular. Tahtanın kendi yer imi listesi ayar.yerImleri['<okul>--<tahta>']'da durur.
// 5) Zil (v2.21, betik 2.7.0+): paket yazılınca tahtalara yedek hattan zil gider; açık tahta hemen uygular (kilitteki gibi),
//    kapalı tahta açılışta. Sistem güncellemesi için "hemen" ya da "açılışta" (ders bölünmesin) her pakette seçilir.
import { useEffect, useRef, useState } from 'react'
import { betikDurumlari, betikPaketOku, betikPaketYaz, tahtaAyarIslem } from '../../lib/firebase.js'
import { SIFIR_AD, SIFIR_SECENEK, okulImleri, ADIMLAR, SONUC_AD, duzenBetikDestekli, duzenYazi, gonderilirDuzen } from '../../tahta/betik.js'
import { seciliSifirDestekli, AZAMI_PAKET_BETIK, TAHTA_PAKET_BETIK, ZIL_BETIK, betikDosyaSurum, betikDosyasiAyikla, betikPaketYap, durumCoz, paketKimligi, tahtaPaketDestekli, zilCal, zilDestekli } from '../../tahta/betikOkul.js'
import { DUZEN_BETIK } from '../../tahta/protokol.js'
import { useDiyalog, tarih } from './ortak.jsx'
import { YerImleriDuzen } from './TahtaAyar.jsx'
import { Ikon } from '../Ikon.jsx'

const ADIM_AD = Object.fromEntries(ADIMLAR)

function paketOzet(z) {
  try {
    const g = JSON.parse(z).govde, p = []
    if (g.betik) p.push('betik v' + g.betik.surum)
    if (Array.isArray(g.yerImleri)) p.push(g.yerImleri.length + ' yer imi')
    if (g.adimlar && g.adimlar.length) p.push(g.adimlar.map((a) => ADIM_AD[a] || a).join(', '))
    if (g.duzen) p.push('masaüstü düzeni')
    if (g.otoGiris) p.push('otomatik giriş ' + (g.otoGiris === 'ac' ? 'açık' : 'kapalı'))
    if (g.sifirla) p.push(Array.isArray(g.sifirla) ? g.sifirla.map((a) => SIFIR_AD[a] || a).join(', ') + ' geri alma' : g.sifirla === 'fabrika' ? 'fabrika ayarları' : 'betik ayarlarını geri alma')
    if (g.sistem) p.push('sistem güncellemesi' + (g.sistemZaman === 'hemen' ? ' (hemen)' : g.sistemZaman === 'acilista' ? ' (açılışta)' : ''))
    return { surum: g.surum, zaman: g.zaman, yazi: p.join(' · ') }
  } catch (e) { return null }
}

// Paket gönderme akışı (v2.22): Betikli sekmesi ve Tahtalar listesindeki kilitsiz satırlar aynısını kullanır.
// tahtalar: zil gidecek tahtalar (betikDurum'dan), yukle: gönderimden sonra listeyi yenileyen işlev.
export function useBetikGonder({ okul, okulAdi, kasa, ayar, say, tahtalar, yukle, dosyaRef = null }) {
  const dlg = useDiyalog()
  const [surer, setSurer] = useState(false)
  // Son gönderilen paket (v2.54): tahtanın bildirdiği sürümle karşılaştırılır, "bekliyor / bitti" buradan bilinir.
  const gonderimYaz = (kimlik, zarf) => { const { surum, zaman, yazi } = paketOzet(zarf); tahtaAyarIslem((a) => ({ ...a, betikGonderim: { ...(a.betikGonderim || {}), [kimlik]: { surum, zaman, yazi } } })).catch(() => {}) }
  // Yer imi listesi (v2.26): Ayar gönder penceresinde "Yer imleri" seçilince liste düzenleyici açılır; kaydedilen liste pakete girer.
  const [yd, setYd] = useState(null)
  const listeSor = (ad, ilk, metin) => new Promise((coz) => setYd({ ad, ilk, metin, coz }))
  const el = yd && <YerImleriDuzen ad={yd.ad} ilk={yd.ilk} metin={yd.metin} tamamYazi="Kaydet ve gönder"
    gonder={(l) => { yd.coz(l); setYd(null) }} kapat={() => { yd.coz(null); setYd(null) }} />
    // hedef: null = okul paketi; { tahta, ad, betik } = yalnız o tahta.
    // on (v2.28): pencerede hazır seçili gelecek ekler; sormadan: pencere açılmaz (yer imlerinde liste düzenleyici zaten onaydır).
    const gonder = async (hedef = null, on = {}) => {
      const kimlik = paketKimligi(okul, hedef && hedef.tahta)
      const kendi = hedef && ayar.yerImleri && ayar.yerImleri[kimlik]
      const imler = kendi || okulImleri(ayar, okul)
      const f = dosyaRef && dosyaRef.current
      let dosya = null, dosyaSurum = null
      if (f) {
        try { dosya = await betikDosyasiAyikla(new Uint8Array(await f.arrayBuffer())) } catch (e) { return say(e.message) }
        if (!dosya.length || dosya.length > AZAMI_PAKET_BETIK) return say('Betik 600 KB\'tan büyük olamaz.')
        dosyaSurum = betikDosyaSurum(new TextDecoder().decode(dosya.subarray(0, 1024)))
        if (!dosyaSurum) return say('Seçilen dosya Tahta Ayar betiği değil.')
      }
      const ekler = [{ deger: 'sistem', ad: 'Sistemi güncelle (Pardus/ETAP)' }]
      ekler.unshift({ deger: 'imler', ad: 'Yer imleri (sık kullanılanlar)', alt: (imler ? imler.length + ' site' + (hedef ? (kendi ? ', bu tahtanın listesi' : ', okulun listesi') : '') : 'Liste boş') + '. Gönder\'e basınca liste açılır: site ekleyip çıkarabilirsiniz.' })
      const kd = gonderilirDuzen(ayar, okul)
      if (kd) ekler.push({ deger: 'duzen', ad: 'Masaüstü düzeni', alt: duzenYazi(kd) + '. Tahta yeniden başlayınca yerleşir (betik v' + DUZEN_BETIK + '+).' })
      const eskiBetik = hedef && !tahtaPaketDestekli(hedef.betik) && !(dosyaSurum && tahtaPaketDestekli(dosyaSurum))
      const metin = hedef
        ? 'Yalnız bu tahta, okul paketinden sonra bir kez uygular: açıksa hemen (betik v' + ZIL_BETIK + '+), kapalıysa açılışta. Okul paketi değişmez; aynı ayarda bu tahtanınki geçerli olur. Yeniden başlatma yapılmaz.'
          + (eskiBetik ? ' Dikkat: tahtada betik v' + hedef.betik + ' var, tahta paketini v' + TAHTA_PAKET_BETIK + ' ve sonrası okur. Önce okul paketiyle yeni betiği gönderin.' : '')
        : 'Açık tahtalar paketi hemen (betik v' + ZIL_BETIK + '+), kapalılar açılışta bir kez uygular. Yeniden başlatma yapılmaz.' + (dosya ? ' Pakette betik v' + dosyaSurum + ' var; daha eski betikli tahtalar önce onu kurar.' : '')
      const r = on.sormadan ? { adimlar: [], ekler: on.ekler, sistemZaman: 'acilista' } : await dlg.form({ baslik: hedef ? hedef.ad + ': tahta paketi gönderilsin mi?' : okulAdi + ': okul paketi gönderilsin mi?', tamam: 'Gönder', metin,
        alanlar: [
          { ad: 'adimlar', tur: 'kutular', etiket: 'Ayar adımları', deger: [], secenekler: ADIMLAR.map(([a, ad]) => ({ deger: a, ad })) },
          { ad: 'ekler', tur: 'kutular', etiket: 'Ayrıca', deger: on.ekler || [], secenekler: ekler },
          { ad: 'sistemZaman', tur: 'radyo', etiket: 'Sistem güncellemesi seçiliyse ne zaman yapılsın?', deger: 'acilista', secenekler: [
            { deger: 'acilista', ad: 'Tahta açılırken', alt: 'Ders bölünmez. Açık tahta öteki ayarları hemen uygular, güncellemeyi bir sonraki açılışta yapar.' },
            { deger: 'hemen', ad: 'Hemen', alt: 'Açık tahta güncellemeyi şimdi başlatır; ders sırasında tahta yavaşlayabilir.' }] }] })
      if (!r) return
      if (r.ekler.includes('duzen') && hedef && !duzenBetikDestekli(hedef.betik)) return say(hedef.ad + ': masaüstü düzeni için betik v' + DUZEN_BETIK + ' ya da sonrası gerekir. Önce güncelleme gönderin.')
      let gidenImler = null
      if (r.ekler.includes('imler')) {
        gidenImler = await listeSor(hedef ? hedef.ad : okulAdi, imler || [], hedef ? 'Yalnız bu tahtanın sık kullanılanları. Chrome ve Firefox çubuğundaki siteler bu listeyle değişir; liste panelde saklanır.' : 'Okuldaki kilitsiz tahtaların sık kullanılanları. Chrome ve Firefox çubuğundaki siteler bu listeyle değişir; liste panelde saklanır.')
        if (!gidenImler) return
        try { await tahtaAyarIslem((a) => ({ ...a, yerImleri: { ...(a.yerImleri || {}), [kimlik]: gidenImler } })) } catch (e) { return say('Liste kaydedilemedi: ' + (e.code || e.message)) }
      }
      setSurer(true)
      try {
        const once = await betikPaketOku(kimlik), onceki = once && paketOzet(once.zarf)
        const alanlar = await betikPaketYap({ okul, tahta: hedef ? hedef.tahta : null, surum: ((onceki && onceki.surum) || 0) + 1, adimlar: r.adimlar, yerImleri: gidenImler, sistem: r.ekler.includes('sistem'), sistemZaman: r.sistemZaman, duzen: r.ekler.includes('duzen') ? kd.duzen : null, otoGiris: on.otoGiris || null, sifirla: on.sifirla || null, dosya }, kasa.gizli)
        await betikPaketYaz(kimlik, alanlar); gonderimYaz(kimlik, alanlar.zarf)
        // Zil: listede v2.7.0+ olan tahtalara. Teslim alan tahta hemen uygular, ötekiler açılışta.
        const hedefler = (hedef ? [hedef] : (tahtalar || [])).filter((t) => zilDestekli(t.betik)).map((t) => t.tahta)
        say('Paket kaydedildi, tahtalara haber veriliyor…')
        const z = hedefler.length ? await zilCal(okul, hedefler) : {}
        const anlik = Object.values(z).filter(Boolean).length
        const toplam = hedef ? 1 : (tahtalar || []).length
        say(hedef
          ? (anlik ? 'Paket gönderildi ✓ ' + hedef.ad + ' şimdi uyguluyor.' : 'Paket gönderildi ✓ ' + hedef.ad + ' kapalı ya da v' + ZIL_BETIK + ' öncesi: açılışta uygular.')
          : 'Paket gönderildi ✓ ' + anlik + ' tahta şimdi uyguluyor' + (toplam - anlik > 0 ? ', ' + (toplam - anlik) + ' tahta açılışta uygular.' : '.'))
        await yukle()
        // Sonuçlar birkaç saniyede gelir: bir kez daha bakılır (Firestore: tahta başına 1 okuma).
        if (anlik) setTimeout(() => { yukle().catch(() => {}) }, 20000)
      } catch (e) { say('Gönderilemedi: ' + (e.code || e.message)) } finally { setSurer(false) }
    }
  // Otomatik oturum açma (v2.50): yalnız bu tahta. Paket kutusunda tek seçim olduğu için ayrı pencere.
  const otoGiris = async (hedef) => {
    const r = await dlg.form({ baslik: hedef.ad + ': otomatik giriş', tamam: 'Gönder', metin: 'Tahta yeniden başlayınca geçerli olur. Öteki ayarlar değişmez, tahta panelden yönetilmeye devam eder.',
      alanlar: [{ ad: 'secim', tur: 'radyo', etiket: 'Tahta açılınca', deger: 'kapat', secenekler: [
        { deger: 'kapat', ad: 'Giriş ekranı gelsin', alt: 'Otomatik giriş kapanır.' },
        { deger: 'ac', ad: 'ogretmen hesabı kendiliğinden açılsın', alt: 'Otomatik giriş açılır.' }] }] })
    if (r) await gonder(hedef, { sormadan: true, ekler: [], otoGiris: r.secim })
  }
  // Sıfırlama (v2.55, betik 2.19.0+): kilitli tahtadakiyle aynı iki iş; otomatik girişe ve panel bağlantısına dokunulmaz.
  const sifirla = async (hedef, tur) => {
    if (tur === 'fabrika') {
      const ad = await dlg.sor({ baslik: hedef.ad + ': fabrika ayarlarına dönülsün mü?', tamam: 'Fabrika ayarlarına dön', tehlike: true, etiket: 'Onay için tahtanın adını yazın: ' + hedef.ad, max: 60,
        metin: 'Betiğin ayarları geri alınır; tahta yeniden başlayınca öğretmen hesabının masaüstü ve görev çubuğu ayarları ilk haline döner. Öğretmen dosyaları, otomatik giriş ve panel bağlantısı kalır. Geri alınamaz.',
        dogrula: (v) => (String(v.d).replace(/\s+/g, ' ').trim() === hedef.ad ? '' : 'Ad tutmuyor. ' + hedef.ad + ' yazın.') })
      if (ad === null) return
    } else if (seciliSifirDestekli(hedef.betik)) {
      const r = await dlg.form({ baslik: hedef.ad + ': hangi ayarlar geri alınsın?', tamam: 'Geri al', metin: 'Yalnız seçtikleriniz geri alınır. Otomatik giriş, panel bağlantısı ve öğretmen dosyaları değişmez. Tahta kapalıysa açılınca yapılır.',
        alanlar: [{ ad: 'adimlar', tur: 'kutular', etiket: 'Geri alınacaklar', deger: [], zorunlu: true, secenekler: SIFIR_SECENEK }] })
      if (!r) return
      tur = r.adimlar.length === SIFIR_SECENEK.length ? 'betik' : r.adimlar
    } else if (!(await dlg.onay({ baslik: hedef.ad + ': betik ayarları geri alınsın mı?', tamam: 'Geri al',
      metin: 'Tarayıcı ayarları, eklenen yer imleri, varsayılan tarayıcı ve sabitlenen masaüstü düzeni geri alınır. Otomatik giriş, panel bağlantısı ve öğretmen dosyaları kalır. Tahta kapalıysa açılınca yapılır.' }))) return
    await gonder(hedef, { sormadan: true, ekler: [], sifirla: tur })
  }
  // Güncelleme dosyası (v2.25): Tahtalar'daki "Hepsini güncelle…" ile seçilen tahta-kilit tar.gz ya da .sh, okul paketiyle
  // kilitsiz tahtalara gider (yalnız betik; adım yok). Onay çağıranda alınır. Dönen: { anlik, toplam } ya da null.
  // hedef (v2.28): verilirse yalnız o tahtaya, tahta paketiyle gider.
  const dosyaGonder = async (f, hedef = null) => {
    let dosya
    try { dosya = await betikDosyasiAyikla(new Uint8Array(await f.arrayBuffer())) } catch (e) { say(e.message); return null }
    if (!dosya.length || dosya.length > AZAMI_PAKET_BETIK || !betikDosyaSurum(new TextDecoder().decode(dosya.subarray(0, 1024)))) { say('Dosyada Tahta Ayar betiği yok.'); return null }
    setSurer(true)
    try {
      const kimlik = paketKimligi(okul, hedef && hedef.tahta)
      const once = await betikPaketOku(kimlik), onceki = once && paketOzet(once.zarf)
      const alanlar = await betikPaketYap({ okul, tahta: hedef ? hedef.tahta : null, surum: ((onceki && onceki.surum) || 0) + 1, adimlar: [], dosya }, kasa.gizli)
      await betikPaketYaz(kimlik, alanlar); gonderimYaz(kimlik, alanlar.zarf)
      const hedefler = (hedef ? [hedef] : (tahtalar || [])).filter((t) => zilDestekli(t.betik)).map((t) => t.tahta)
      const z = hedefler.length ? await zilCal(okul, hedefler) : {}
      const anlik = Object.values(z).filter(Boolean).length
      await yukle()
      if (anlik) setTimeout(() => { yukle().catch(() => {}) }, 20000)
      return { anlik, surum: betikDosyaSurum(new TextDecoder().decode(dosya.subarray(0, 1024))), toplam: hedef ? 1 : (tahtalar || []).length }
    } catch (e) { say('Kilitsiz tahtalara gönderilemedi: ' + (e.code || e.message)); return null } finally { setSurer(false) }
  }
  // Seçilen tahtalara (v2.57): her tahtaya kendi paketi. l: [{ x, ad, alan }], alan betikPaketYap alanları (dosya da olabilir).
  // Dönen: { giden: [tahta], anlik, olmayan: [ad] }. Panel kaydı tek yazmada, zil hepsine birden.
  const topluGonder = async (l) => {
    const giden = [], olmayan = [], kayit = {}
    setSurer(true)
    try {
      for (const { x, ad, alan } of l) {
        const kimlik = paketKimligi(okul, x.tahta)
        try {
          const once = await betikPaketOku(kimlik), onceki = once && paketOzet(once.zarf)
          const alanlar = await betikPaketYap({ okul, tahta: x.tahta, surum: ((onceki && onceki.surum) || 0) + 1, ...alan }, kasa.gizli)
          await betikPaketYaz(kimlik, alanlar)
          const { surum, zaman, yazi } = paketOzet(alanlar.zarf); kayit[kimlik] = { surum, zaman, yazi }; giden.push(x.tahta)
        } catch (e) { olmayan.push(ad) }
      }
      if (!giden.length) return { giden, anlik: 0, olmayan }
      tahtaAyarIslem((a) => ({ ...a, betikGonderim: { ...(a.betikGonderim || {}), ...kayit } })).catch(() => {})
      const z = await zilCal(okul, l.map((o) => o.x).filter((x) => giden.includes(x.tahta) && zilDestekli(x.betik)).map((x) => x.tahta))
      const anlik = Object.values(z).filter(Boolean).length
      if (anlik) setTimeout(() => { yukle().catch(() => {}) }, 20000)
      return { giden, anlik, olmayan }
    } finally { setSurer(false) }
  }
  return { gonder, otoGiris, sifirla, topluGonder, dosyaGonder, surer, el }
}

export function BetikliOkul({ okul, okulAdi, kasa, ayar, say }) {
  const dlg = useDiyalog()
  const [paket, setPaket] = useState(undefined), [tahtalar, setTahtalar] = useState(null)
  const [yer, setYer] = useState(null), [tPaket, setTPaket] = useState({})
  const paketDosya = useRef(null)
  const [paketAd, setPaketAd] = useState('')
  const okulKimligi = /^[a-z0-9-]{1,45}$/.test(okul)

  const yukle = async () => {
    try { setPaket(await betikPaketOku(okul)) } catch (e) { setPaket(null); say('Paket okunamadı: ' + (e.code || e.message)) }
    let l = []
    try { l = (await betikDurumlari(okul)).map(durumCoz).filter(Boolean).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')); setTahtalar(l) } catch (e) { setTahtalar([]); say('Tahta sonuçları okunamadı: ' + (e.code || e.message)) }
    // Tahtaya özel paketler: tahta başına 1 okuma, yalnız sekme açılınca ve Yenile'de.
    const p = await Promise.all(l.map((x) => betikPaketOku(paketKimligi(okul, x.tahta)).then((b) => [x.tahta, b && paketOzet(b.zarf)], () => [x.tahta, null])))
    setTPaket(Object.fromEntries(p))
  }
  useEffect(() => { setPaket(undefined); setTahtalar(null); setTPaket({}); yukle() }, [okul])

  const { gonder, surer } = useBetikGonder({ okul, okulAdi, kasa, ayar, say, tahtalar, yukle, dosyaRef: paketDosya })
  // yer: { kimlik, ad, ilk } — kimlik okul ya da '<okul>--<tahta>'.
  const yerKaydet = async (l) => {
    try { await tahtaAyarIslem((a) => ({ ...a, yerImleri: { ...(a.yerImleri || {}), [yer.kimlik]: l } })); setYer(null); say('Yer imi listesi kaydedildi. Pakete eklemek için Gönder\'de seçin.') }
    catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  const tahtaYer = (x) => { const k = paketKimligi(okul, x.tahta), y = ayar.yerImleri || {}; setYer({ kimlik: k, ad: x.ad, ilk: y[k] || okulImleri(ayar, okul) }) }

  if (!okulKimligi) return <section className="kp-bolum"><div className="kp-yuzey ic"><p className="kp-uyari">Bu okulun kimliği ({okul}) betikli okul için uygun değil.</p></div></section>
  const oz = paket && paketOzet(paket.zarf)
  const imSayi = okulImleri(ayar, okul).length
  return (
    <>
      <section className="kp-bolum"><h2><span className="kp-kutu-ik civit"><Ikon ad="indir" boy={16} /></span>Kurulum</h2><div className="kp-yuzey ic">
        <p className="kp-ipucu">{okulAdi} tahtaları Kilit-Pano USB belleğinden kurulur: <b>Yalnız betik, panelden yönetilir</b> seçilip bu okul işaretlenir. Kilitli bir tahtada Kilit-Pano kaldırılırsa betik kendiliğinden bu sekmeye geçer.</p>
      </div></section>

      <section className="kp-bolum"><h2><span className="kp-kutu-ik yesil"><Ikon ad="yukle" boy={16} /></span>Okul paketi</h2><div className="kp-yuzey ic">
        <p className="kp-ipucu" style={{ marginBottom: 12 }}>Seçtikleriniz imzalanıp tek pakette gider. Açık tahtalar hemen, kapalılar açılışta bir kez uygular; siz yeniden gönderene kadar bir daha uygulamaz. Hemen alma Tahta Ayar v{ZIL_BETIK} ister: eski tahtalara önce "Yeni betik" ile v{ZIL_BETIK} gönderin (iki açılış sonra zil çalışır).</p>
        <p role="status" style={{ margin: '0 0 12px' }}>{paket === undefined ? 'Okunuyor…' : oz ? <><b>Son paket {oz.surum}</b> · {tarih(oz.zaman)}{oz.yazi ? ' · ' + oz.yazi : ''}</> : 'Henüz paket gönderilmedi.'}</p>
        <div className="kp-eylemler" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="kp-btn" onClick={() => setYer({ kimlik: okul, ad: okulAdi, ilk: okulImleri(ayar, okul) })}><Ikon ad="liste" boy={18} />Yer imleri ({imSayi})</button>
          <label className="kp-dosya" style={{ margin: 0 }}><input type="file" accept=".sh,.gz,text/x-shellscript,application/x-sh,application/gzip" onChange={(e) => { paketDosya.current = e.target.files[0] || null; setPaketAd(paketDosya.current ? paketDosya.current.name : '') }} />
            <span className="kp-btn">Güncelleme dosyası (isteğe bağlı)</span><span>{paketAd || 'Seçilmedi'}</span></label>
          {paketAd && <button type="button" className="kp-btn kp-btn-sade" onClick={() => { paketDosya.current = null; setPaketAd('') }}>Betiği çıkar</button>}
          <button type="button" className="kp-btn kp-btn-birincil" disabled={surer} onClick={() => gonder()}>{surer ? 'Gönderiliyor…' : 'Gönder…'}</button>
        </div>
      </div></section>

      <section className="kp-bolum"><div className="kp-bolum-bas"><h2><span className="kp-kutu-ik camgobegi"><Ikon ad="tahta" boy={16} /></span>Tahtalar</h2>
        <button type="button" className="kp-btn kp-btn-sade" onClick={yukle}><Ikon ad="yenile" boy={18} />Yenile</button></div>
        {tahtalar === null ? <p className="kp-soluk">Okunuyor…</p> : !tahtalar.length ? <p className="kp-soluk">Henüz paket uygulayan tahta yok. Tahta paketi ilk uyguladığında burada görünür.</p> : (
          <div className="kp-tablo-kap"><table className="kp-tablo"><thead><tr><th>Tahta</th><th>Betik</th><th>Paket</th><th>Sonuç</th><th>Zaman</th><th aria-label="Eylemler"></th></tr></thead><tbody>
            {tahtalar.map((t) => { const tp = tPaket[t.tahta], kendiIm = ayar.yerImleri && ayar.yerImleri[paketKimligi(okul, t.tahta)]; return (
              <tr key={t.tahta}>
                <td><b>{t.ad}</b><br /><small className="kp-soluk kp-mono">{t.tahta}</small></td>
                <td>v{t.betik}</td>
                <td>{t.paket ?? '—'}{oz && t.paket !== null && t.paket < oz.surum ? <><br /><span className="kp-etiket turuncu">yeni paket bekliyor</span></> : null}
                  {tp ? <><br /><small>Tahta paketi {tp.surum}{t.tahtaPaket !== null ? (t.tahtaPaket < tp.surum ? '' : ' ✓') : ''}{tp.yazi ? ' · ' + tp.yazi : ''}</small>
                    {t.tahtaPaket !== null && t.tahtaPaket < tp.surum ? <><br /><span className="kp-etiket turuncu">tahta paketi bekliyor</span></> : null}</> : null}</td>
                <td><span className={'kp-etiket ' + (t.sonuc === 'hata' ? 'kirmizi' : t.sonuc === 'uyari' ? 'turuncu' : 'yesil')}>{SONUC_AD[t.sonuc] || t.sonuc}</span>
                  {t.paketSayisi !== null ? <> · {t.paketSayisi} paket</> : null}{t.yenidenBaslat ? <><br /><span className="kp-etiket turuncu">yeniden başlatma bekliyor</span></> : null}
                  {t.ozet && <><br /><small>{t.ozet}</small></>}</td>
                <td>{t.zaman ? tarih(t.zaman) : '—'}</td>
                <td><div className="kp-eylemler" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button type="button" className="kp-btn" disabled={surer} onClick={() => gonder(t)}><Ikon ad="yukle" boy={16} />Bu tahtaya gönder…</button>
                  <button type="button" className="kp-btn kp-btn-sade" onClick={() => tahtaYer(t)}><Ikon ad="liste" boy={16} />Yer imleri{kendiIm ? ' (' + kendiIm.length + ')' : ''}</button>
                  {!tahtaPaketDestekli(t.betik) ? <small className="kp-soluk">Betik v{TAHTA_PAKET_BETIK}+ gerekir</small>
                    : !zilDestekli(t.betik) && <small className="kp-soluk">Açılışta alır (hemen alma v{ZIL_BETIK}+)</small>}
                </div></td>
              </tr>) })}
          </tbody></table></div>)}
      </section>
      {yer && <YerImleriDuzen ad={yer.ad} ilk={yer.ilk} gonder={yerKaydet} kapat={() => setYer(null)} tamamYazi="Kaydet"
        metin={yer.kimlik === okul ? 'Okulun yer imi listesi. Kaydettikten sonra pakete eklemek için Gönder penceresinde Yer imleri kutusunu işaretleyin.'
          : 'Yalnız bu tahtanın yer imi listesi (ilk açılışta okulun listesiyle dolar). Kaydettikten sonra Bu tahtaya gönder penceresinde Yer imleri kutusunu işaretleyin.'} />}
    </>)
}
