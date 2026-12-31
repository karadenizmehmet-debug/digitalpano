// Kilit-Pano: tek tahtanın ayrıntısı. Telefonda sayfa, geniş ekranda listenin yanında panel. Mehmet Karadeniz, 2026-2027
import { useState } from 'react'
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { usbJetonYap, manifestoYap, kalanYazi, acanYazi } from '../../tahta/usb.js'
import { YOL, usbKaydiAc, usbKaydiSil, usbSor } from './yardim.js'
import { AcDugmesi, DURUM_IKON, Bolum, DetaySekmeler, IsDurumu, acmaVerisi, bagli, durumBilgi, kalanSn, onceYazi, tarih, useDiyalog } from './ortak.jsx'
import { uygulamaDurumu } from '../../tahta/surumler.js'
import { kilitIsDurumu } from '../../tahta/betik.js'
import { Ikon } from '../Ikon.jsx'
import { useSurumSec } from './SurumSec.jsx'
import { acikkenAlir, guncellemeDosyasi, redNedeni, surumKarsilastir } from '../../tahta/toplu.js'

const KILIT_KALDIR = '1.0.52'
import { SEBEP_YAZI } from '../../tahta/uyandir.js'
import { saglikDestekli, sogutmaDestekli } from '../../tahta/saglik.js'
import { SaglikBolum, useSaglikNokta } from './Saglik.jsx'
import { azYerYazi } from '../../tahta/panelDosya.js'
import { yansitYazi } from '../../tahta/yansit.js'
import { DosyaGonder } from './DosyaGonder.jsx'
import { UzakSatir } from './Uzak.jsx'
import { ekranIletim } from '../../tahta/onay.js'
import { TahtaAyarBolum, BetikPaket, useFabrika } from './TahtaAyar.jsx'

const ILETIM = { tamam: 'Tahtada uygulandı ✓', gidiyor: 'Tahtaya gönderiliyor… Bitene kadar paneli açık tutun.', bekliyor: 'Kaydedildi. Panel açıkken tahta bağlanınca gider.' }

export function TahtaDetay({ uyarilar, t, d, b, kasa, ayar, adlar, schools, say, geri, sil, durumYaz, kimlikOnay, adDuzenle, yenidenKur, dene, baslat, agNotu, durumYazBir, baslatSebep, surumler, kilitKalkti, kurulum, kat }) {
  const dlg = useDiyalog(), saglikNokta = useSaglikNokta(t.id)
  const fabrika = useFabrika(t, d, b, say)
  const [kayitlar, setKayitlar] = useState(null), sec = useSurumSec({ surumler, say })
  const kom = async (adi, veri, onay) => {
    if (onay && !(await dlg.onay(onay))) return
    if (!b) return say(t.ad + ': bağlı değil')
    try { const r = await b.komut(adi, veri); say(t.ad + ': ' + (r.ok ? 'tamam ✓' : 'olmadı')); if (r.ok && /^ekran-(kapat|ac)$/.test(adi) && saglikDestekli({ kilit: d.surum || '', betik: '99.0.0' }) && surumKarsilastir(d.surum, '1.0.68') >= 0) durumYazBir((x) => ({ ...x, karanlik: adi === 'ekran-kapat' })) } catch (e) { say(t.ad + ': ' + e.message) }
  }
  // Kilidi kaldır (v2.44, kilit 1.0.52+): tahta kilitliyken, adı yazılarak. Betik tahtayı devralır, paket tahtada kalır.
  const kaldirSebep = kurulum && kurulum.kaldir && kurulum.tur === 'suruyor' ? 'Kilit kaldırılıyor…' : !bagli(d) ? 'Tahta açık ve bağlı olmalı' : !/^\d/.test(d.surum || '') || surumKarsilastir(d.surum, KILIT_KALDIR) < 0 ? 'Önce uygulamayı güncelleyin' : d.kilitli === false ? 'Önce tahtayı kilitleyin' : null
  const kilitKaldir = async () => {
    const y = await dlg.sor({ baslik: t.ad + ' tahtasından kilit kaldırılsın mı?', etiket: 'Onay için tahtanın adını yazın: ' + t.ad, tamam: 'Kilidi kaldır', max: 40,
      ipucu: 'Kilit kalkınca tahta herkese açık kalır. Tahta Kilitsiz tahtalar bölümüne geçer, oradan yönetirsiniz ve kilidi istediğinizde yeniden kurarsınız.' })
    if (y === null) return
    if (y.replace(/\s+/g, ' ').trim() !== t.ad) return say('Ad tutmadı, kilit kaldırılmadı.')
    if (!b) return say(t.ad + ': bağlı değil')
    try {
      const r = await b.komut('kilit-kaldir', { onay: t.ad })
      if (r.ok) { say('✓ ' + t.ad + ': kilit kaldırılıyor. Durumu burada yazar.'); kilitKalkti(t); window.scrollTo(0, 0); return }
      say(t.ad + ': ' + ({ acik: 'tahta açık. Önce kilitleyin.', 'betik-yok': 'tahtada betik kurulu değil; kilit kalkarsa panelden yönetilemez. Önce betiği USB ile kurun.', 'betik-eski': 'betik eski, önce tahtayı güncelleyin.', mesgul: 'tahta ayarı ya da güncelleme sürüyor, bitince yeniden deneyin.', onay: 'tahtadaki ad farklı, birkaç saniye sonra yeniden deneyin.' }[r.veri && r.veri.hata] || 'kilit kaldırılamadı.'))
    } catch (e) { say(t.ad + ': ' + e.message) }
  }
  const mesaj = async () => {
    const m = await dlg.sor({ baslik: t.ad + ' tahtasına mesaj', etiket: 'Mesaj', coksatir: true, max: 500, tamam: 'Gönder', ipucu: 'Tahtada 15 saniye görünür.' })
    if (m) kom('mesaj', { metin: m.slice(0, 500), sn: 15 })
  }
  const saglikGetir = async (is) => {
    if (!b) { say(t.ad + ': bağlı değil'); return null }
    try { const r = await b.komut(is === 'sogutma' ? is : 'saglik'); if (r.ok && r.veri) return r.veri; say(t.ad + ': ' + (r.veri && r.veri.hata === 'acik' ? 'tahta açık, önce kilitleyin.' : 'ölçülemedi, birazdan yeniden deneyin.')) } catch (e) { say(t.ad + ': ' + e.message) }
    return null
  }
  const kayitGetir = async () => {
    if (kayitlar) return setKayitlar(null)
    if (!b) return say(t.ad + ': bağlı değil')
    try { const r = await b.komut('kayitlar'); setKayitlar(r.ok && r.veri ? r.veri.kayitlar.slice().reverse() : []) } catch (e) { say(t.ad + ': ' + e.message) }
  }
  // Manifesto panelde imzalanır: sürüm paketin adından (tahta-kilit-1.2.3.tar.gz) okunur.
  const guncelle = async (tar) => {
    if (!b) return say(t.ad + ': bağlı değil')
    const gd = guncellemeDosyasi(tar.name, tar.size)
    if (gd.hata && !/olmalı\.$/.test(gd.hata)) return say(gd.hata)
    const surum = gd.surum ? gd.surum : ((await dlg.sor({ baslik: 'Paketin sürümü', etiket: 'Sürüm (ör. 1.2.3)', tamam: 'Devam' })) || '').trim()
    if (!/^\d+\.\d+\.\d+$/.test(surum)) return say('Sürüm X.Y.Z olmalı.')
    if (!(await dlg.onay({ baslik: 'Güncelleme gönderilsin mi?', metin: t.ad + ' tahtasına ' + surum + ' gönderilecek. ' + (d.kilitli === false && acikkenAlir(d.surum) ? 'Tahta açık: paketi şimdi alır, kilitlenince kurar.' : 'Kilit ekranı birkaç saniyeliğine kapanıp yeni sürümle kilitli açılır.'), tamam: 'Gönder' }))) return
    try {
      const buf = await tar.arrayBuffer()
      const r = await b.guncellemeGonder(buf, await manifestoYap(buf, surum, kasa.gizli), (o) => durumYaz(t.id, (x) => ({ ...x, ilerleme: Math.round(o * 100) })))
      say(t.ad + ': güncelleme ' + (r.ok && r.veri && r.veri.bekliyor ? 'tahtada, kilitlenince kurulacak ✓' : r.ok ? 'kuruldu, kilit ekranı yeni sürümle yeniden açılıyor ✓' : 'reddedildi: ' + redNedeni(r.veri)))
    } catch (e) { say(t.ad + ': güncelleme gitmedi (' + e.message + ')') }
    durumYaz(t.id, (x) => ({ ...x, ilerleme: null }))
  }
  // Belleği bu tahtaya takın: tahta serisini okur, panel jetonu imzalar, tahta üç yere yazar.
  const usbTanit = async () => {
    if (!b) return say(t.ad + ': bağlı değil')
    try {
      const r = await b.komut('usb-bilgi')
      const l = (r.ok && r.veri && r.veri.aygitlar) || []
      if (!l.length) return say(t.ad + ': takılı USB bellek bulunamadı.')
      let a = l[0]
      if (l.length > 1) {
        const i = await dlg.sec({ baslik: 'Birden çok bellek takılı', metin: 'Hangisi tanıtılsın?', tamam: 'Seç',
          secenekler: l.map((x, j) => ({ deger: j, ad: x.baglanti.split('/').pop(), alt: x.seri ? 'seri ' + x.seri : 'serisiz' })) })
        if (i === null) return
        a = l[i]
        if (!a) return
        if (!a.seri) return say('Birden çok bellek takılıyken serisiz bellek tanıtılamaz. Yalnız onu takın.')
      }
      if (!a.seri && !(await dlg.onay({ baslik: 'Serisiz bellek', metin: 'Bu bellek seri numarası vermiyor: kopyalanırsa kopyası da açar. Kaybolursa USB listesinden iptal edersiniz.', tamam: 'Devam' }))) return
      const s = await usbSor(dlg, schools, t.okul)
      if (!s) return
      const no = await usbKaydiAc({ ad: s.ad, okul: s.okul, seri: a.seri, yol: 'tahta' })
      const y = await b.komut('usb-tanit', { jeton: usbJetonYap({ okul: s.okul, seri: a.seri, belgeNo: no }, kasa.gizli) })
      if (!y.ok) { await usbKaydiSil(no); return say(t.ad + ': belleğe yazılamadı.') }
      say(s.ad + ' tanıtıldı (USB #' + no + ': ' + y.veri.dosya + ' dosya' + (y.veri.sektor ? ' + gizli bölge' : '') + ') ✓')
    } catch (e) { say(t.ad + ': ' + e.message) }
  }
  // Kilit ekranı: genel ayarı izle ya da bu tahtaya özel pano/sade (§7.12)
  const ekranOzel = (ayar.ekran && ayar.ekran.ozel && ayar.ekran.ozel[t.id]) || ''
  const ekranSec = (mod) => tahtaAyarIslem((a) => {
    const e = a.ekran || { surum: 0, varsayilan: 'pano', ozel: {} }, ozel = { ...(e.ozel || {}) }
    if (mod) ozel[t.id] = mod; else delete ozel[t.id]
    return { ...a, ekran: { ...e, surum: (e.surum || 0) + 1, ozel } }
  }).then(() => say(t.ad + ': kilit ekranı kaydedildi ✓'), (e) => say('Olmadı: ' + (e.code || e.message)))
  const iletim = ekranIletim(ayar, d.ekranSurum, bagli(d))
  const kimAdi = (k) => {
    if (k && k.indexOf('no:') === 0) return adlar[t.okul + ':' + k.slice(3)] || 'Öğretmen ' + k.slice(3)
    const m = k && /^USB #(\d+)/.exec(k), u = m && ayar.usbler && ayar.usbler[m[1]]   // 'USB #3' ya da 'USB #3 · iptal edilmiş'
    return u ? u.ad + ' (' + k + ')' : k || ''
  }
  const db = durumBilgi(d), acik = db.tur === 'acik', genelMod = (ayar.ekran && ayar.ekran.varsayilan) || 'pano'
  // Kapatmadan önce: bu tahta geri açılabilir mi (v2.40). BIOS ayarı panelden görülmez.
  const aginfo = ayar.aglar && ayar.aglar[t.id], uzakYazi = aginfo && aginfo.wol === 'acik' ? 'Aynı ağda açık bir tahta ve BIOS ayarı varsa uzaktan başlatılabilir' : 'Uzaktan yeniden açılamaz; biri gidip açmalı'
  const ac = (dk) => kom('ac', acmaVerisi(dk))
  const ks = kalanSn(d)
  const uyg = uygulamaDurumu(surumler, { kilit: d.surum || (ayar.surumler || {})[t.id], bekleyen: d.bekleyenSurum })
  const isD = kilitIsDurumu(d.betik, d.kilitli)
  const kalkiyor = !!kurulum && kurulum.kaldir && kurulum.tur === 'suruyor'
  const buyuk = kalkiyor ? 'Kaldırılıyor…' : acik ? kalanYazi(ks).replace(/^süresiz$/, 'Süresiz açık') : db.tur === 'kilitli' ? 'Kilitli' : db.tur === 'bekliyor' ? 'Bağlandı' : db.ad
  const satir = (ikon, renk, ad, alt, f, ok, ekSinif) => (
    <button type="button" className={'kp-satir' + (ekSinif ? ' ' + ekSinif : '')} onClick={f}><span className={'kp-kutu-ik ' + renk}><Ikon ad={ikon} boy={19} /></span><span className="kp-satir-ad"><b>{ad}</b>{alt && <small>{alt}</small>}</span>{ok && <span className="kp-ok-ikon"><Ikon ad={ok} boy={18} /></span>}</button>)
  return (
    <section className="kp-detay" aria-label={t.ad + ' ayrıntısı'}>
      <div className="kp-detay-bas">
        <button type="button" className="kp-ikonbtn" onClick={geri} aria-label="Listeye dön"><Ikon ad="geri" boy={20} /></button>
        <h2>{t.ad}<small>{kat && kat + ' · '}{bagli(d) ? 'Bağlı' : d.durum}{d.surum ? ' · sürüm ' + d.surum : ''}</small></h2>
        <button type="button" className="kp-ikonbtn" onClick={adDuzenle} aria-label="Adı ve katı değiştir" title="Adı değiştir, kilit ekranında ve öğretmen telefonunda da değişir"><Ikon ad="kalem" boy={19} /></button>
      </div>
      <div className="kp-detay-ic">
        <div className={'kp-buyuk-durum ' + db.tur}>
          <span className={'kp-tahta-ik ' + db.tur}><Ikon ad={DURUM_IKON[db.tur]} boy={24} /></span>
          <div>
            <em>{acik ? 'AÇIK' : d.kimlik && !bagli(d) ? 'KİMLİK DEĞİŞTİ' : db.tur === 'yok' ? 'BAĞLANTI YOK' : db.tur === 'baglaniyor' ? 'BAĞLANIYOR' : 'DURUM'}</em>
            <b>{buyuk}</b>
            {acik && d.acan && <small>{acanYazi(d.acan, t.okul, adlar, ayar.usbler)} açtı</small>}
            {!bagli(d) && d.kimlik && <small>Tahta yeni bir kimlikle çalışıyor. Onaylayınca panel bağlanır; yeniden eklemek gerekmez.</small>}
            {!bagli(d) && !d.kimlik && !kalkiyor && <small>{d.sonDeneme && !d.deneniyor ? 'Son deneme: ' + onceYazi(d.sonDeneme) + ', yanıt gelmedi. ' : ''}{d.alindi ? 'Son durum ' + onceYazi(d.alindi) + ' alındı. ' : ''}Panel kendiliğinden yeniden deniyor. Uzun sürerse tahtanın açık olduğuna ve kilit ekranında sağ alttaki noktanın yeşil olduğuna bakın.</small>}
          </div>
        </div>
        {d.anaVar === false && <p className={'kp-uyari' + (t.yardimciAcik ? '' : ' kirmizi')}>{t.yardimciAcik ? 'Ana anahtar yükleniyor…' : 'Ana anahtar yok: kurulum bilgisinde kutu anahtarı eksik.'}</p>}
        {bagli(d) && azYerYazi(d.bosMb) && <p className="kp-uyari">{azYerYazi(d.bosMb)}</p>}
        {bagli(d) && yansitYazi(d.yansit) && <p className="kp-uyari">{yansitYazi(d.yansit)}</p>}
        {d.ilerleme != null && <div style={{ margin: '0 0 12px' }}><small className="kp-soluk">Güncelleme gönderiliyor · %{d.ilerleme}</small><div className="kp-ilerleme"><i style={{ width: d.ilerleme + '%' }} /></div></div>}
        {d.ilerleme == null && uyg && uyg.tur !== 'tamam' && <IsDurumu v={uyg} />}
        <IsDurumu v={kurulum} />
        {bagli(d) && <IsDurumu v={isD} zaman={isD && isD.zaman} />}
        {!kalkiyor && <div className="kp-detay-eylem">
          {d.kimlik && !bagli(d) ? <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={kimlikOnay}>Yeni kimliği onayla…</button>
            : !bagli(d) ? <>
              {d.baslatildi ? <span className="kp-bekliyor" role="status"><i className="kp-don" aria-hidden="true" />Başlatılıyor, bir iki dakika sürebilir…</span>
                : !baslatSebep && db.tur === 'yok' ? <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={baslat}><Ikon ad="guc" boy={18} />Uzaktan başlat</button> : null}
              <button type="button" className={'kp-btn kp-btn-buyuk' + (baslatSebep ? ' kp-btn-birincil' : '')} disabled={!!d.deneniyor} onClick={dene}>{d.deneniyor ? <><i className="kp-don" aria-hidden="true" />Deneniyor…</> : <><Ikon ad="yenile" boy={18} />Şimdi dene</>}</button>
              {baslatSebep && db.tur === 'yok' && <small className="kp-soluk">Uzaktan başlatılamaz. {SEBEP_YAZI[baslatSebep]}.{baslatSebep === 'gonderen-yok' && agNotu ? ' ' + agNotu + '.' : ''}</small>}</>
            : acik
            ? <><button type="button" className="kp-btn kp-btn-kilitle kp-btn-buyuk" onClick={() => kom('kilitle')}><Ikon ad="kilit" boy={18} />Şimdi kilitle</button>
              <AcDugmesi etiket="Yeni süre" buyuk ac={ac} /></>
            : <><AcDugmesi birincil buyuk ac={ac} />
              {db.tur !== 'kilitli' && <button type="button" className="kp-btn kp-btn-kilitle kp-btn-buyuk" onClick={() => kom('kilitle')}><Ikon ad="kilit" boy={18} />Kilitle</button>}</>}
        </div>}

        <div className="kp-hizli">
          {[['mesaj', 'Mesaj', 'Mesaj gönder, tahtada 15 sn görünür', mesaj], ['karart', 'Karart', 'Ekranı karart, kilit durumu değişmez', () => kom('ekran-kapat')], ['gunes', 'Uyandır', 'Ekranı uyandır', () => kom('ekran-ac')],
            ['yenile', 'Yeniden başlat', 'Yeniden başlat, onay sorar', () => kom('yeniden-baslat', {}, { baslik: t.ad + ' yeniden başlatılsın mı?', metin: 'Tahta kapanıp açılır; açık oturum kapanır.', tamam: 'Yeniden başlat' })],
            ['guc', 'Kapat', 'Tahtayı kapat, onay sorar', () => kom('kapat', {}, { baslik: t.ad + ' kapatılsın mı?', metin: 'Tahta tamamen kapanır. ' + uzakYazi + '.', tamam: 'Tahtayı kapat', tehlike: true })]].map(([ik, ad, uzun, f]) => (
            <button type="button" key={ad} className={ik === 'guc' ? 'kirmizi' : ik === 'karart' && bagli(d) && d.karanlik ? 'secili' : undefined} disabled={!bagli(d)} title={uzun} aria-label={uzun} onClick={f}><span><Ikon ad={ik} boy={21} /></span>{ad}</button>))}
        </div>
        {bagli(d) && d.karanlik && <p className="kp-ipucu" role="status" style={{ margin: '-6px 0 14px' }}>Ekran karartılmış. Uyandır deyince ya da tahtaya dokununca açılır.</p>}

        {!kalkiyor && <div className="kp-satirlar" style={{ marginBottom: 14 }}><UzakSatir t={t} d={d} b={b} kasa={kasa} say={say} /></div>}

        <DetaySekmeler nokta={{ durum: saglikNokta, guncelle: (uyg && uyg.tur === 'uyari') || (d.betik && d.betik.pardus > 0) ? 'uyari' : null }}>
        <SaglikBolum uyarilar={uyarilar} kimlik={t.id} ad={t.ad} sogut={() => saglikGetir('sogutma')} sogutSebep={!bagli(d) ? 'Tahta açık ve bağlı olmalı' : !sogutmaDestekli({ kilit: d.surum || '', betik: d.betik && d.betik.surum }) ? 'Önce uygulamayı güncelleyin' : d.kilitli === false ? 'Tahta kilitliyken yapılır' : null} getir={saglikGetir} sebep={!bagli(d) ? 'Tahta açık ve bağlı olmalı' : !saglikDestekli({ kilit: d.surum || '', betik: d.betik && d.betik.surum }) ? 'Önce uygulamayı güncelleyin' : null} />
        <TahtaAyarBolum schools={schools} t={t} d={d} b={b} ayar={ayar} say={say} uyg={uyg} surum={d.surum || (ayar.surumler || {})[t.id]}
          guncelleme={<>
            {satir('yukle', 'yesil', uyg && uyg.tur === 'tamam' ? 'Uygulama güncel ✓' : 'Uygulamayı güncelle', sec.iniyor ? 'Paket indiriliyor…' : uyg && uyg.tur === 'tamam' ? uyg.alt + ' · göndermek gerekmez' : (uyg ? uyg.alt + ' · ' : '') + 'sürüm listeden seçilir', () => { if (!b) return say(t.ad + ': bağlı değil'); if (!sec.iniyor) sec.ac('Yalnız ' + t.ad + ' tahtasına gidecek.', guncelle, d.surum) }, 'sag')}
            {sec.el}
          </>}
          dosya={<DosyaGonder t={t} d={d} b={b} say={say} />}
          kilit={<><Bolum sekme="ayarlar" baslik="Kilit ekranı" not={iletim && ILETIM[iletim]}>
          <div className="kp-secenekler" role="radiogroup" aria-label="Bu tahtanın kilit ekranı">
            {[['', 'Okulun genel ayarı', 'Şu an: ' + (genelMod === 'sade' ? 'sade ekran' : 'dijital pano')], ['pano', 'Bu tahtada hep pano', ''], ['sade', 'Bu tahtada sade ekran', 'Yalnız okul adı ve saat']].map(([m, ad, alt]) => (
              <label key={m} className={ekranOzel === m ? 'secili' : ''}><input type="radio" name={'ekran-' + t.id} checked={ekranOzel === m} onChange={() => ekranSec(m)} /><span>{ad}{alt && <small>{alt}</small>}</span></label>))}
          </div>
        </Bolum>
        <Bolum sekme="ayarlar" baslik="USB ile açma"><div className="kp-satirlar">
            {satir('usb', 'mor', 'USB bellek tanıt', 'Belleği önce bu tahtaya takın', usbTanit, 'sag')}
        </div></Bolum></>}
          kayit={<>
            <button type="button" className="kp-satir" aria-expanded={!!kayitlar} onClick={kayitGetir}><span className="kp-kutu-ik"><Ikon ad="liste" boy={19} /></span><span className="kp-satir-ad"><b>Açılış kaydı</b><small>Son 30 açılış: kim, ne zaman, nasıl</small></span><span className="kp-ok-ikon"><Ikon ad={kayitlar ? 'asagi' : 'sag'} boy={18} /></span></button>
            {kayitlar && <div className="kp-satir-ic" style={{ paddingLeft: 14 }}>{!kayitlar.length ? <small className="kp-soluk">Kayıt yok.</small> : (
              <table className="kp-tablo sabit"><thead><tr><th>Zaman</th><th>Yol</th><th>Kim</th></tr></thead>
                <tbody>{kayitlar.slice(0, 30).map((k, i) => <tr key={i}><td>{tarih(k.zaman)}</td><td>{YOL[k.yol] || k.yol}</td><td>{k.kim ? kimAdi(k.kim) : '—'}</td></tr>)}</tbody></table>)}</div>}
          </>}
          paket={<BetikPaket t={t} d={d} b={b} kasa={kasa} say={say} durumYaz={durumYaz} />} />

        <Bolum sekme="kurulum" baslik="Kilit uygulaması"><div className="kp-satirlar">
            {satir('qr', '', 'Yeniden kuruldu, QR okut', 'Pardus baştan kurulduysa: ad ve ayarlar kalır', yenidenKur, 'sag')}
            {satir('kilitAcik', '', 'Kilidi kaldır', kaldirSebep || 'Tahta betikle yönetilir, sonra yeniden kurulabilir', () => (kaldirSebep ? say(t.ad + ': ' + kaldirSebep) : kilitKaldir()), 'sag')}
        </div></Bolum>
        <Bolum sekme="kurulum" baslik="Sıfırla ve sil" sinif="tehlike">
          <div className="kp-satirlar kp-tehlikeli">
            {satir('yenile', 'kirmizi', 'Fabrika ayarları', 'Tahta Ayar betiği; tahtanın adı yazılarak onaylanır', fabrika, null, 'kirmizi')}
            {satir('cop', 'kirmizi', 'Listeden sil', 'Yeniden eklemek için kurulum QR\'ı gerekir', async () => { if (await dlg.onay({ baslik: t.ad + ' listeden silinsin mi?', metin: 'Tahta bu panelden kaldırılır. Yeniden eklemek için kurulum QR\'ı gerekir.', tamam: 'Listeden sil', tehlike: true })) { sil(t.id); geri() } }, null, 'kirmizi')}
          </div>
        </Bolum>
        </DetaySekmeler>
      </div>
    </section>)
}
