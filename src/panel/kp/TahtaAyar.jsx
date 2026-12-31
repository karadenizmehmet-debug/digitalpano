// Kilit-Pano: Tahta Ayar betiği (ayrı depo) tahta ayrıntısında, v2.15 (çok tahta: TopluAyar.jsx, v2.16). Mehmet Karadeniz, 2026-2027
// Komutlar imzalı ve beyaz listeli: panel adım seçer, yer imi listesi gönderir; serbest komut yoktur.
// Uygula / yer imleri / sıfırla tahtada kuyruğa girer, tahta kilitliyken ya da açılışta çalışır. Durum hemen yanıt verir.
import { useRef, useState } from 'react'
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { duzenTemiz, yerImleriTemiz, tahtaAdiTemiz, AZAMI_YER_IMI, DUZEN_BETIK } from '../../tahta/protokol.js'
import { alinacakDuzen, alinacakYazi, duzenModYazi, SIFIR_KILIT, SIFIR_SECENEK, duzenAktifMi, duzenBetikDestekli, duzenKaydet, duzenEngel, duzenYazi, kayitliDuzen, simgeSayisi, sistemEngel, ADIMLAR, BETIK_KILIT_SURUM, ISLEM_AD, SONUC_AD, betikDestekli, betikManifestoYap, betikOzet, betikSurumOku, hataYazi, kuyrukYazi, yerImiSatirlari, zamanCoz, AZAMI_BETIK } from '../../tahta/betik.js'
import { pardusYazi } from '../../tahta/saglik.js'
import { surumYazi } from '../../tahta/surumler.js'
import { seciliSifirDestekli } from '../../tahta/betikOkul.js'
import { surumKarsilastir } from '../../tahta/toplu.js'
import { bagli, tarih, useDiyalog, Bolum } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'
import { duzenSatirYazi, useDuzenModu, useDuzenSec } from './DuzenGonder.jsx'

function Satir({ ikon, renk, ad, alt, f, ok, acik, sinif }) {
  return (
    <button type="button" className={'kp-satir' + (sinif ? ' ' + sinif : '')} onClick={f} aria-expanded={acik === undefined ? undefined : acik}>
      <span className={'kp-kutu-ik ' + (renk || '')}><Ikon ad={ikon} boy={19} /></span>
      <span className="kp-satir-ad"><b>{ad}</b>{alt && <small>{alt}</small>}</span>
      {ok && <span className="kp-ok-ikon"><Ikon ad={ok} boy={18} /></span>}
    </button>)
}

// Ortak komut: hazır değilse söyler, tahtanın hata kodunu Türkçe yazar.
function useBetikKomut(t, d, b, say) {
  return async (adi, veri) => {
    if (!b || !bagli(d)) { say(t.ad + ': bağlı değil'); return null }
    if (!betikDestekli(d.surum)) { say(t.ad + ': önce uygulamayı güncelleyin.'); return null }
    try {
      const r = await b.komut(adi, veri)
      if (!r.ok) { say(t.ad + ': ' + hataYazi(r.veri)); return null }
      return r.veri || {}
    } catch (e) { say(t.ad + ': ' + e.message); return null }
  }
}


// surum: kilitli tahtanın kendi bildirdiği uygulama sürümü. Aynı betiği taşıyan iki uygulama olabilir (1.0.64 ve 1.0.65), başlıktakiyle aynı yazılsın (v2.80.1).
// yol: panelin tahtaya hangi hattan bağlı olduğu; başlıkta arıza gibi göründüğü için burada yazar (v2.81.1).
export function DurumTablo({ v, surum, yol }) {
  if (!v.kurulu) return <p className="kp-soluk" style={{ margin: 0 }}>Bu tahtada Tahta Ayar betiği kurulu değil. Aşağıdan betik dosyası gönderin.</p>
  const son = v.son && v.son.islem ? v.son : v.son_uygulama
  const sz = son && zamanCoz(son.zaman), a = v.ayarlar || {}
  const liste = (l) => (Array.isArray(l) && l.length ? l : null)
  const iyi = son && son.sonuc === 'tamam', kotu = son && son.sonuc === 'hata'
  const satirlar = [
    ['Sürüm', surum || surumYazi(v.kurulu_surum || v.surum)],
    ...(yol ? [['Bağlantı', yol]] : []),
    ['Tür', v.mod === 'yonetilen' ? 'Kilit kurulu' : v.mod === 'tek-basina' ? 'Yalnız betikli' : v.mod || '—'],
    ['Kurulum', v.kurulum_yolu === 'usb' ? "USB'den" : v.kurulum_yolu === 'panel' ? 'Panelden' : v.kurulum_yolu || '—'],
    ['Son işlem', son ? <>{ISLEM_AD[son.islem] || son.islem}<small><em className={kotu ? 'kotu' : iyi ? 'iyi' : 'uyari'}>{SONUC_AD[son.sonuc] || son.sonuc}</em>{sz && tarih(sz)}</small></> : 'Yok'],
    ['Bekleyen iş', liste(v.bekleyen) ? v.bekleyen.map((x) => ISLEM_AD[x] || x).join(', ') : 'Yok'],
    ['Otomatik giriş', a.otomatik_giris ? <>Açık<small>{a.otomatik_giris} hesabı</small></> : 'Kapalı'],
    ['Chrome', a.chrome ? 'Ayarlı' : 'Ayarsız'],
    ['Firefox', a.firefox ? 'Ayarlı' : 'Ayarsız'],
    ['Ana sayfa', v.ana_sayfa ? String(v.ana_sayfa).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : '—'],
    ['Masaüstü', duzenTemiz(v.masaustu) ? <>{v.masaustu_modu === 'pasif' ? 'Pasif' : v.masaustu_modu === 'sabit' ? 'Taşınabilir' : 'Kilitli'}<small>{simgeSayisi(v.masaustu)} simge</small></> : 'Serbest'],
    ['Yer imleri', liste(v.yer_imleri) ? v.yer_imleri.map((x) => x.ad).join(', ') : 'Yok']
  ]
  return (
    <>
      <dl className="kp-bilgi">{satirlar.map(([k, d]) => <div key={k}><dt>{k}</dt><dd>{d}</dd></div>)}</dl>
      {son && liste(son.hatalar) && <p className="kp-uyari kirmizi">{son.hatalar.join(' · ')}</p>}
      {son && liste(son.uyarilar) && <p className="kp-uyari">{son.uyarilar.join(' · ')}</p>}
    </>)
}

// Tahta ayrıntısındaki "Tahta ayarları" bölümü.
// uyg: uygulamaDurumu. guncelleme, dosya, kilit, kayit, paket: ayrıntı sayfasının kendi satırları (v2.56: betikli tahtayla aynı başlık ve sıra).
export function TahtaAyarBolum({ schools = [], t, d, b, ayar, say, uyg, surum, guncelleme, dosya, kilit, kayit, paket }) {
  const dlg = useDiyalog()
  const kom = useBetikKomut(t, d, b, say), duzenModu = useDuzenModu({ ayar, okul: t.okul, say }), duzenSec = useDuzenSec({ ayar, schools, say })
  const [durum, setDurum] = useState(null), [yerAcik, setYerAcik] = useState(null)
  const oz = betikOzet(d.betik, d.surum)
  const uygula = async () => {
    const r = await dlg.form({ baslik: t.ad + ': ayarlar uygulansın mı?', tamam: 'Uygula',
      metin: d.kilitli ? 'Tahta kilitli, hemen uygulanır.' : 'Tahta açık: ders bölünmesin diye kilitlenince uygulanır.',
      alanlar: [{ ad: 'adimlar', tur: 'kutular', etiket: 'Adımlar', deger: ADIMLAR.map((x) => x[0]), zorunlu: true, secenekler: ADIMLAR.map(([a, ad]) => ({ deger: a, ad })) }] })
    if (!r) return
    const veri = r.adimlar.length === ADIMLAR.length ? {} : { adimlar: r.adimlar }
    if (await kom('ayar-uygula', veri)) say(t.ad + ': ' + kuyrukYazi(d.kilitli))
  }
  const durumGetir = async () => {
    if (durum) return setDurum(null)
    const v = await kom('ayar-durum')
    if (v) setDurum(v)
  }
  // Yer imi listesi okulun ayarında durur (her tahtaya aynı); yoksa tahtadaki liste açılır.
  const yerImleri = async () => {
    const kayitli = ayar.yerImleri && ayar.yerImleri[t.okul]
    if (Array.isArray(kayitli)) return setYerAcik(kayitli)
    const v = await kom('ayar-durum')
    if (!v) return
    if (!v.kurulu) return say(t.ad + ': ' + hataYazi({ hata: 'betik-yok' }))
    setYerAcik(Array.isArray(v.yer_imleri) ? v.yer_imleri : [])
  }
  const yerGonder = async (l) => {
    tahtaAyarIslem((a) => ({ ...a, yerImleri: { ...(a.yerImleri || {}), [t.okul]: l } })).catch(() => {})
    if (await kom('ayar-yer-imleri', { liste: l })) { setYerAcik(null); say(t.ad + ': yer imleri ' + kuyrukYazi(d.kilitli).toLocaleLowerCase('tr')) }
  }
  // Masaüstü düzeni (v2.48): Tahta Ayar'da kaydedilen simge yerleri buradan alınır, başka tahtalara gönderilir.
  const kd = kayitliDuzen(ayar, t.okul)
  const duzenAl = async () => {
    if (!duzenBetikDestekli(d.betik && d.betik.surum)) return say(t.ad + ': önce uygulamayı güncelleyin.')
    const v = await kom('ayar-durum')
    if (!v) return
    const alinan = alinacakDuzen(v), duzen = alinan && alinan.duzen
    if (!duzen) return say(t.ad + ': masaüstü okunamadı. Tahtayı güncelleyip yeniden deneyin.')
    if (!(await dlg.onay({ baslik: t.ad + ' tahtasının düzeni alınsın mı?', tamam: 'Al', metin: alinacakYazi(alinan) + ' panele kaydedilir' + (kd ? ', şimdiki kayıt (' + duzenYazi(kd) + ') değişir' : '') + '. Dosya alınmaz.' }))) return
    try { await tahtaAyarIslem((a) => duzenKaydet(a, t.okul, { duzen, tahta: t.ad, zaman: Date.now() })); say('✓ ' + t.ad + ' düzeni alındı. Şimdi öteki tahtalara gönderebilirsiniz.') } catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  const duzenGonder = async () => {
    if (!duzenAktifMi(ayar, t.okul, t.id)) return say(t.ad + ': masaüstü düzeni pasif. Önce yukarıdaki Masaüstü düzeni satırından Kilitli ya da Taşınabilir yapın.')
    const engel = duzenEngel(d.surum, d.betik && d.betik.surum)
    if (engel) return say(t.ad + ': ' + engel)
    const kayit = await duzenSec('Masaüstü düzeni ' + t.ad + ' tahtasına gönderilsin mi?', (d.kilitli ? 'Tahta kilitli, hemen alır.' : 'Tahta açık, kilitlenince alır.') + ' Simgeler tahta yeniden başlayınca yerine geçer. Tahtada kurulu olmayan kısayollar atlanır; öğretmen dosyaları silinmez.')
    if (!kayit) return
    if (await kom('ayar-masaustu', { duzen: kayit.duzen })) say(t.ad + ': masaüstü düzeni ' + kuyrukYazi(d.kilitli).toLocaleLowerCase('tr'))
  }
  // Pardus/ETAP sistem güncellemesi (v2.18): tahta kilitliyken çalışır; yeniden başlatma gerekirse kilitliyse kendisi başlar.
  const sistem = async () => {
    const engel = sistemEngel(d.surum, d.betik && d.betik.surum)
    if (engel) return say(t.ad + ': ' + engel)
    if (!(await dlg.onay({ baslik: t.ad + ': Pardus/ETAP güncellensin mi?', tamam: 'Güncelle',
      metin: (d.kilitli ? 'Tahta kilitli, hemen başlar.' : 'Tahta açık: ders bölünmesin diye kilitlenince başlar.') + ' Birkaç dakika ile bir saat sürebilir; kilit ekranının altında görünür. Önemli bir paket kaldırılacaksa tam güncelleme yapılmaz. Yeniden başlatma gerekirse tahta kilitliyse kendisi yeniden başlar.' }))) return
    if (await kom('ayar-sistem-guncelle', {})) say(t.ad + ': sistem güncellemesi ' + kuyrukYazi(d.kilitli).toLocaleLowerCase('tr'))
  }
  const sifirla = async () => {
    if (/^\d/.test(d.surum || '') && surumKarsilastir(d.surum, SIFIR_KILIT) >= 0 && seciliSifirDestekli(d.betik && d.betik.surum)) {
      const r = await dlg.form({ baslik: t.ad + ': hangi ayarlar geri alınsın?', tamam: 'Geri al', metin: 'Yalnız seçtikleriniz geri alınır. Kilit, otomatik giriş ve öğretmen dosyaları değişmez. ' + (d.kilitli ? 'Tahta kilitli, hemen yapılır.' : 'Tahta kilitlenince yapılır.'),
        alanlar: [{ ad: 'adimlar', tur: 'kutular', etiket: 'Geri alınacaklar', deger: [], zorunlu: true, secenekler: SIFIR_SECENEK }] })
      if (!r) return
      if (await kom('ayar-sifirla', r.adimlar.length === SIFIR_SECENEK.length ? { tur: 'betik' } : { tur: 'secili', adimlar: r.adimlar })) say(t.ad + ': geri alma ' + kuyrukYazi(d.kilitli).toLocaleLowerCase('tr'))
      return
    }
    if (!(await dlg.onay({ baslik: t.ad + ': betik ayarları geri alınsın mı?', tamam: 'Geri al',
      metin: 'Betiğin yaptığı tarayıcı ve masaüstü ayarları geri alınır. Kilit, otomatik giriş ve öğretmen dosyaları değişmez. ' + (d.kilitli ? 'Tahta kilitli, hemen yapılır.' : 'Tahta kilitlenince yapılır.') }))) return
    if (await kom('ayar-sifirla', { tur: 'betik' })) say(t.ad + ': sıfırlama ' + kuyrukYazi(d.kilitli).toLocaleLowerCase('tr'))
  }
  return (
    <>
      <Bolum sekme="guncelle"><div className="kp-satirlar">
        {guncelleme}
        <Satir ikon="yenile" ad="Pardus'u güncelle" alt={pardusYazi(d.betik && d.betik.pardus)} f={sistem} ok="sag" />
        {paket}
      </div></Bolum>
      <Bolum sekme="ayarlar" baslik="Tarayıcı"><div className="kp-satirlar">
        <Satir ikon="ayar" renk="camgobegi" ad="Ayarları uygula…" alt="Tarayıcılar, klasörler, temizlik, saat" f={uygula} ok="sag" />
        <Satir ikon="liste" renk="mor" ad="Yer imleri" alt={'Sık kullanılan siteler (en çok ' + AZAMI_YER_IMI + ')'} f={yerImleri} ok="sag" />
        <Satir ikon="geri" ad="Ayarları geri al…" alt="Seçtiğiniz ayar geri alınır" f={sifirla} ok="sag" />
      </div></Bolum>
      <Bolum sekme="ayarlar" baslik="Masaüstü ve dosya"><div className="kp-satirlar">
        {dosya}
        <Satir ikon="duzen" renk="mor" ad="Masaüstü düzeni" alt={duzenModYazi(ayar, t.okul, t.id)} f={() => duzenModu([t.id], t.ad)} ok="sag" />
        <Satir ikon="indir" ad="Düzeni bu tahtadan al" alt="Masaüstünün şu anki hâlini panele kaydeder" f={duzenAl} ok="sag" />
        {kd && <Satir ikon="yukle" renk="mor" ad="Düzeni bu tahtaya gönder" alt={duzenAktifMi(ayar, t.okul, t.id) ? duzenSatirYazi(ayar, schools) : 'Bu tahtada düzen pasif'} f={duzenGonder} ok="sag" />}
      </div></Bolum>
      {kilit}
      <Bolum sekme="durum" baslik="Kayıtlar" not={oz.yazi}><div className="kp-satirlar">
        {kayit}
        <Satir ikon="goz" ad="Ayar durumu" alt="Son işlem, bekleyen iş, tarayıcılar, yer imleri" f={durumGetir} ok={durum ? 'asagi' : 'sag'} acik={!!durum} />
        {durum && <div className="kp-satir-ic tam"><DurumTablo v={durum} surum={d.surum} yol={bagli(d) ? d.yol || 'Doğrudan' : null} /></div>}
      </div></Bolum>
      {yerAcik && <YerImleriDuzen ad={t.ad} ilk={yerAcik} gonder={yerGonder} kapat={() => setYerAcik(null)} />}
    </>)
}

// Yer imi düzenleyici: satır satır ad + adres; gönderirken tahtanın da kullandığı denetimden geçer.
export function YerImleriDuzen({ ad, ilk, gonder, kapat, tamamYazi = 'Tahtaya gönder', metin }) {
  const [l, setL] = useState(() => (ilk.length ? ilk : [{ ad: '', url: '' }]).map((x) => ({ ad: x.ad || '', url: x.url || '' })))
  const [hata, setHata] = useState(''), [gidiyor, setGidiyor] = useState(false)
  const yaz = (i, k, v) => { setHata(''); setL((x) => x.map((y, j) => (j === i ? { ...y, [k]: v } : y))) }
  const tamam = async () => {
    const s = yerImiSatirlari(l)
    const bozuk = s.findIndex((x) => !yerImleriTemiz([x]))
    if (bozuk >= 0) return setHata((bozuk + 1) + '. satır olmadı: ad 1-60 karakter, adres https:// ile başlamalı.')
    const temiz = yerImleriTemiz(s)
    if (!temiz) return setHata('En çok ' + AZAMI_YER_IMI + ' yer imi olabilir.')
    setGidiyor(true); await gonder(temiz); setGidiyor(false)
  }
  return (
    <div className="kp-ui kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) kapat() }}>
      <div className="kp-dlg kp-dlg-genis" role="dialog" aria-modal="true" aria-labelledby="kp-yer-baslik" onKeyDown={(e) => { if (e.key === 'Escape') kapat() }}>
        <h2 id="kp-yer-baslik">{ad}: yer imleri</h2>
        <p className="kp-dlg-metin">{metin || "Chrome ve Firefox'taki sık kullanılanlar bu listeyle değişir. Liste okulun ayarına da kaydedilir; öteki tahtalarda aynısı açılır."}</p>
        <div className="kp-yer-liste">
          {l.map((x, i) => (
            <div key={i} className="kp-yer-satir">
              <input type="text" value={x.ad} maxLength={60} placeholder="Ad (ör. EBA)" aria-label={(i + 1) + '. yer iminin adı'} onChange={(e) => yaz(i, 'ad', e.target.value)} />
              <input type="url" value={x.url} maxLength={500} placeholder="https://…" aria-label={(i + 1) + '. yer iminin adresi'} className="kp-mono" onChange={(e) => yaz(i, 'url', e.target.value)} />
              <button type="button" className="kp-ikonbtn" aria-label={(i + 1) + '. yer imini sil'} title="Sil" onClick={() => setL((y) => y.filter((_, j) => j !== i))}><Ikon ad="kapat" boy={18} /></button>
            </div>))}
        </div>
        <button type="button" className="kp-btn kp-btn-sade kp-btn-mavi" disabled={l.length >= AZAMI_YER_IMI} onClick={() => setL((y) => y.concat({ ad: '', url: '' }))}><Ikon ad="arti" boy={18} />Yer imi ekle</button>
        {hata && <p className="kp-hata" role="alert">{hata}</p>}
        <div className="kp-dlg-alt">
          <button type="button" className="kp-btn" onClick={kapat}>Vazgeç</button>
          <button type="button" className="kp-btn kp-btn-birincil" disabled={gidiyor} onClick={tamam}>{gidiyor ? 'Gönderiliyor…' : tamamYazi}</button>
        </div>
      </div>
    </div>)
}

// Bakım: betik sürümü gönder. Dosya tahta-kurulum.sh; sürüm içinden okunur, panel imzalar.
export function BetikPaket({ t, d, b, kasa, say, durumYaz }) {
  const dlg = useDiyalog()
  const [acik, setAcik] = useState(false), [dosyaAd, setDosyaAd] = useState(''), dosya = useRef(null)
  const gonder = async () => {
    const f = dosya.current
    if (!f) return say('Önce betiği (tahta-kurulum.sh) seçin.')
    if (!b || !bagli(d)) return say(t.ad + ': bağlı değil')
    if (!betikDestekli(d.surum)) return say(t.ad + ': önce uygulamayı güncelleyin.')
    if (!f.size || f.size > AZAMI_BETIK) return say('Bu dosya Tahta Ayar betiği değil (boyut).')
    const buf = await f.arrayBuffer(), surum = betikSurumOku(new TextDecoder().decode(buf))
    if (!surum) return say('Bu dosya Tahta Ayar betiği değil.')
    const kurulu = d.betik && d.betik.surum
    if (!(await dlg.onay({ baslik: t.ad + ' tahtasına betik v' + surum + ' gönderilsin mi?', tamam: 'Gönder',
      metin: (kurulu ? 'Tahtadaki betik v' + kurulu + '. ' : 'Tahtada betik yok, ilk kez kurulur. ') + 'Tahta betiği denetler, eskisini yedekler; yeni sürüm çalışmazsa eskisine döner. Yer imleri korunur. Kilit yeniden başlamaz.' }))) return
    try {
      const r = await b.guncellemeGonder(buf, await betikManifestoYap(buf, surum, kasa.gizli), (o) => durumYaz(t.id, (x) => ({ ...x, ilerleme: Math.round(o * 100) })), 'ayar-guncelle')
      const v = r.veri || {}
      say(t.ad + ': ' + (!r.ok ? hataYazi(v) : v.sonuc === 'zaten-kurulu' ? 'betik zaten v' + v.surum + ' (aynı ya da yeni), kurulmadı.' : 'betik v' + v.surum + ' kuruldu ✓'))
    } catch (e) { say(t.ad + ': betik gitmedi (' + e.message + ')') }
    durumYaz(t.id, (x) => ({ ...x, ilerleme: null }))
  }
  return (
    <>
      <Satir ikon="yukle" ad="Betik dosyası gönder" alt="Gerekmez, uygulama güncellemesi bunu da yeniler" f={() => setAcik(!acik)} ok={acik ? 'asagi' : 'sag'} acik={acik} />
      {acik && <div className="kp-satir-ic" style={{ paddingLeft: 14 }}>
        <label className="kp-dosya"><input type="file" accept=".sh,text/x-shellscript,application/x-sh" onChange={(e) => { dosya.current = e.target.files[0] || null; setDosyaAd(dosya.current ? dosya.current.name : '') }} />
          <span className="kp-btn">Betik seç</span><span>{dosyaAd || 'Seçilmedi'}</span></label>
        <div className="kp-eylemler" style={{ marginTop: 10 }}><button type="button" className="kp-btn kp-btn-birincil" onClick={gonder}>Bu tahtaya gönder</button></div></div>}
    </>)
}

// Tehlikeli: fabrika ayarları. Yalnız tek tahtaya, tahtanın adı yazılarak (tahta da adı denetler).
export function useFabrika(t, d, b, say) {
  const dlg = useDiyalog()
  const kom = useBetikKomut(t, d, b, say)
  return async () => {
    const ad = await dlg.sor({ baslik: t.ad + ': fabrika ayarlarına dönülsün mü?', tamam: 'Fabrika ayarlarına dön', tehlike: true, etiket: 'Onay için tahtanın adını yazın: ' + t.ad, max: 40,
      metin: 'Betiğin ayarları geri alınır; tahta yeniden başlayınca kullanıcıların masaüstü ve görev çubuğu ayarları ilk haline döner. Öğretmen dosyaları ve kilit kalır. Geri alınamaz.',
      dogrula: (v) => (tahtaAdiTemiz(v.d) === t.ad ? '' : 'Ad tutmuyor. ' + t.ad + ' yazın.') })
    if (ad === null) return
    if (await kom('ayar-sifirla', { tur: 'fabrika', onay: tahtaAdiTemiz(ad) })) say(t.ad + ': fabrika ayarları ' + kuyrukYazi(d.kilitli).toLocaleLowerCase('tr'))
  }
}
