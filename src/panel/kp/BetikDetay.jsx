// Kilit-Pano: kilitsiz (yalnız betik) tahtanın ayrıntısı, v2.28. Kilitli tahtanın ayrıntısıyla (Detay.jsx) aynı düzen;
// yalnız betiğin yapabildikleri var. Ayarlar tahtaya özel paketle gider: tahta açıksa hemen, kapalıysa açılışta. Mehmet Karadeniz, 2026-2027
import { useState } from 'react'
import { istekDestekli, mesajDestekli, betikTur, gucDestekli, kilitKurDestekli, otoGirisDestekli, zilDestekli } from '../../tahta/betikOkul.js'
import { SEBEP_YAZI } from '../../tahta/uyandir.js'
import { duzenBetikDestekli } from '../../tahta/betik.js'
import { IsDurumu, Katman, onceYazi } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'
import { surumYazi, yeniBetikBekler, uygulamaDurumu } from '../../tahta/surumler.js'
import { useSurumSec } from './SurumSec.jsx'
import { pardusYazi, saglikDestekli, sogutmaDestekli } from '../../tahta/saglik.js'
import { SaglikBolum } from './Saglik.jsx'
import { DurumTablo } from './TahtaAyar.jsx'

function Satir({ ikon, renk = '', ad, alt, f, ok = 'sag', kapali }) {
  return (
    <button type="button" className={'kp-satir' + (renk === 'kirmizi' ? ' kirmizi' : '')} disabled={kapali} onClick={f}>
      <span className={'kp-kutu-ik ' + renk}><Ikon ad={ikon} boy={19} /></span>
      <span className="kp-satir-ad"><b>{ad}</b>{alt && <small>{alt}</small>}</span>
      {ok && <span className="kp-ok-ikon"><Ikon ad={ok} boy={18} /></span>}
    </button>)
}

export function BetikDetay({ kat, kurulum, x, ad, acik, imSayi, surer, gonder, otoGiris, dosyaGonder, yokla, adDegistir, sil, geri, surumler, say, duzen, baslat, agNotu, karanlik, pardus, baslatSebep, basliyor, guc, kilitKur, depo, is, mesaj, istek, duzenAl, sifirla }) {
  const sec = useSurumSec({ surumler, say, accept: '.gz,.sh' }), [deneniyor, setDeneniyor] = useState(false), [tablo, setTablo] = useState(null), [mesgul, setMesgul] = useState('')
  const eski = !zilDestekli(x.betik), hedef = { ...x, ad }
  const kuruluyor = !!kurulum && kurulum.tur === 'suruyor' && acik !== true   // kurulumda betik susar, tahta kapalı değildir (v2.59)
  const tur = kuruluyor ? 'baglaniyor' : eski ? 'yok' : betikTur(acik), durum = kuruluyor ? (kurulum.kaldir ? 'Kaldırılıyor…' : 'Kuruluyor…') : eski ? 'Bilinmiyor' : acik === true ? 'Açık' : acik === false ? 'Kapalı' : 'Soruluyor…'
  const gucAlt = !gucDestekli(x.betik) ? 'Önce uygulamayı güncelleyin' : acik !== true ? 'Tahta açık ve bağlı olmalı' : 'Onay sorar, tahtada 1 dakika geri sayar', gucKapali = !gucDestekli(x.betik) || acik !== true || surer
  const kurSebep = kurulum && kurulum.tur === 'suruyor' ? 'Kilit kuruluyor…' : !kilitKurDestekli(x.betik) ? 'Önce uygulamayı güncelleyin' : acik !== true ? 'Tahta açık ve bağlı olmalı' : depo === undefined ? 'Tahtaya soruluyor…' : !depo ? 'Tahtada kilit paketi yok: bir kez USB ile kurun' : null
  // Karart, uyandır, durum, düzeni al (v2.55): tahtaya hemen sorulur, tahta açık olmalı
  const sebep = (destekli) => (!destekli ? 'Önce uygulamayı güncelleyin' : acik !== true ? 'Tahta açık ve bağlı olmalı' : null)
  const mesajSebep = sebep(mesajDestekli(x.betik)), istekSebep = sebep(istekDestekli(x.betik))
  const sifirSebep = istekDestekli(x.betik) ? null : 'Önce uygulamayı güncelleyin'
  const yap = async (is, f) => { setMesgul(is); try { return await f() } finally { setMesgul('') } }
  const durumGetir = async () => { if (tablo) return setTablo(null); const v = await yap('durum', () => istek(x, ad, 'durum')); if (v) setTablo(v) }
  const uyg = uygulamaDurumu(surumler, { betik: x.betik, gonderildi: yeniBetikBekler(is) })
  const dene = async () => { setDeneniyor(true); try { await yokla(x.tahta) } finally { setDeneniyor(false) } }
  return (
    <section className="kp-detay" aria-label={ad + ' ayrıntısı'}>
      <div className="kp-detay-bas">
        <button type="button" className="kp-ikonbtn" onClick={geri} aria-label="Listeye dön"><Ikon ad="geri" boy={20} /></button>
        <h2>{ad}<small>{kat && kat + ' · '}Kilitsiz · sürüm {surumYazi(x.betik)}</small></h2>
      </div>
      <div className="kp-detay-ic">
        <div className={'kp-buyuk-durum ' + tur}>
          <span className={'kp-tahta-ik ' + tur}><Ikon ad="ayar" boy={24} /></span>
          <div><em>DURUM</em><b>{durum}</b>
            <small>{kuruluyor ? 'İşlem sürerken tahta yanıt vermez.' : eski ? 'Bu bilgi için önce uygulamayı güncelleyin.' : acik === true ? 'Gönderdiğiniz ayar hemen uygulanır.' : acik === false ? 'Gönderdiğiniz ayarı tahta açılınca uygular.' : ''}</small></div>
        </div>
        {uyg && uyg.tur === 'uyari' && !(is && is.yarim) && <IsDurumu v={uyg} />}
        <IsDurumu v={kurulum} />
        {!kurulum && <IsDurumu v={is} zaman={is && !is.yarim && (is.tur === 'tamam' || is.tur === 'uyari' || is.tur === 'hata') ? x.zaman : null} />}
        {x.yenidenBaslat && is && is.tur !== 'suruyor' && <p className="kp-ipucu" style={{ margin: '0 0 12px' }}>Tahta yeniden başlatma bekliyor.</p>}
        {!eski && acik === false && !kuruluyor && <div className="kp-detay-eylem">
          {(basliyor ? <span className="kp-bekliyor" role="status"><i className="kp-don" aria-hidden="true" />Başlatılıyor, bir iki dakika sürebilir…</span>
            : !baslatSebep ? <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={baslat}><Ikon ad="guc" boy={18} />Uzaktan başlat</button>
            : <small className="kp-soluk">Uzaktan başlatılamaz. {SEBEP_YAZI[baslatSebep]}.{baslatSebep === 'gonderen-yok' && agNotu ? ' ' + agNotu + '.' : ''}</small>)}
          <button type="button" className="kp-btn kp-btn-buyuk" disabled={deneniyor} onClick={dene}>{deneniyor ? <><i className="kp-don" aria-hidden="true" />Deneniyor…</> : <><Ikon ad="yenile" boy={18} />Şimdi dene</>}</button>
        </div>}

        <div className="kp-hizli">
          {[['mesaj', 'Mesaj', mesajSebep || 'Mesaj gönder, tahtada 15 sn görünür', !!mesajSebep, () => mesaj(x, ad)], ['karart', 'Karart', istekSebep || 'Ekranı karart', !!istekSebep, () => yap('ekran', () => istek(x, ad, 'karart'))],
            ['gunes', 'Uyandır', istekSebep || 'Ekranı uyandır', !!istekSebep, () => yap('ekran', () => istek(x, ad, 'uyandir'))], ['kalem', 'Ad', 'Adı ve katı değiştir', false, () => adDegistir(x, ad)]].map(([ik, yazi, uzun, kapali, f]) => (
            <button type="button" key={yazi} className={ik === 'karart' && karanlik && acik === true ? 'secili' : undefined} title={uzun} aria-label={uzun} disabled={kapali || !!mesgul} onClick={f}><span><Ikon ad={ik} boy={22} /></span>{yazi}</button>))}
        </div>
        {acik === true && karanlik && <p className="kp-ipucu" role="status" style={{ margin: '-6px 0 14px' }}>Ekran karartılmış. Uyandır deyince ya da tahtaya dokununca açılır.</p>}
        {acik === true && istekSebep && <p className="kp-ipucu" style={{ margin: '-6px 0 14px' }}>{istekSebep}</p>}

        {/* v2.56: kilitli tahtanın ayrıntısıyla (Detay.jsx + TahtaAyar.jsx) aynı başlıklar, aynı sıra */}
        <SaglikBolum kimlik={'b:' + x.tahta} ad={ad} sogut={() => istek(x, ad, 'sogutma')} sogutSebep={sebep(sogutmaDestekli({ betik: x.betik }))} getir={() => istek(x, ad, 'saglik')} sebep={sebep(saglikDestekli({ betik: x.betik }))} />
        <Katman ikon="yukle" renk="yesil" baslik="Güncelleme" acik={!!uyg && uyg.tur === 'uyari'} alt={uyg ? uyg.baslik + (uyg.tur === 'tamam' ? ' · ' + surumler[0].surum : '') : 'Uygulama ve Pardus'} altTur={uyg && uyg.tur !== 'tamam' ? 'kp-oz-uyari' : ''}><div className="kp-satirlar">
          <Satir ikon="yukle" renk="yesil" ad="Uygulamayı güncelle" alt={sec.iniyor ? 'Paket indiriliyor…' : (uyg ? uyg.alt + ' · ' : '') + 'sürüm listeden seçilir'} kapali={surer || sec.iniyor} f={() => sec.ac('Yalnız ' + ad + ' tahtasına gidecek.', (f) => dosyaGonder(f, hedef))} />
          {sec.el}
          <Satir ikon="yenile" ad="Pardus'u güncelle" alt={pardusYazi(pardus)} kapali={surer} f={() => gonder(hedef, { ekler: ['sistem'] })} />
        </div></Katman>
        <Katman ikon="ayar" renk="camgobegi" baslik="Tarayıcı ayarları" alt="Chrome, Firefox, yer imleri, geri alma"><div className="kp-satirlar">
          <Satir ikon="ayar" renk="camgobegi" ad="Ayarları uygula…" alt="Tarayıcılar, varsayılan tarayıcı, klasörler, temizlik, saat" kapali={surer} f={() => gonder(hedef)} />
          <Satir ikon="liste" renk="mor" ad="Yer imleri" alt={imSayi + ' site · düzenleyip gönder'} kapali={surer} f={() => gonder(hedef, { ekler: ['imler'], sormadan: true })} />
          <Satir ikon="geri" ad="Ayarları geri al…" alt={sifirSebep || 'Chrome, Firefox, varsayılan tarayıcı, masaüstü düzeni: seçtiğiniz geri alınır'} kapali={surer || !!sifirSebep} f={() => sifirla(hedef, 'betik')} />
        </div></Katman>
        <Katman ikon="duzen" renk="mor" baslik="Masaüstü" alt="Simge düzeni"><div className="kp-satirlar">
          <Satir ikon="indir" ad="Düzeni bu tahtadan al" alt={mesgul === 'duzen' ? 'Tahtaya soruluyor…' : istekSebep || 'Sabitlenen simge yerlerini panele kaydeder'} kapali={!!istekSebep || !!mesgul} f={() => yap('duzen', () => duzenAl(x, ad))} />
          {duzen && <Satir ikon="yukle" renk="mor" ad="Düzeni bu tahtaya gönder" alt={duzenBetikDestekli(x.betik) ? duzen : 'Önce uygulamayı güncelleyin'} kapali={surer || !duzenBetikDestekli(x.betik)} f={() => gonder(hedef, { ekler: ['duzen'] })} />}
        </div></Katman>
        <Katman ikon="kilit" renk="civit" baslik="Kilit ve giriş" alt="Otomatik giriş, bu tahtaya kilit kurma"><div className="kp-satirlar">
          <Satir ikon="kilit" ad="Otomatik giriş" alt={otoGirisDestekli(x.betik) ? 'Aç ya da kapat · yeniden başlayınca geçerli olur' : 'Önce uygulamayı güncelleyin'} kapali={surer || !otoGirisDestekli(x.betik)} f={() => otoGiris(hedef)} />
          <Satir ikon="kilit" ad="Kilidi kur" alt={kurSebep || 'USB gerekmez, kurulum dosyası tahtada'} kapali={!!kurSebep || surer} f={() => kilitKur(x, ad)} />
        </div></Katman>
        <Katman ikon="goz" baslik="Bilgi ve bakım" alt={'Sürüm ' + surumYazi(x.betik) + (x.zaman ? ' · son sonuç ' + onceYazi(x.zaman) : '')}><div className="kp-satirlar">
          <Satir ikon="goz" ad="Durum" alt={mesgul === 'durum' ? 'Tahtaya soruluyor…' : istekSebep || 'Sürüm, son işlem, tarayıcılar, yer imleri'} kapali={!tablo && (!!istekSebep || !!mesgul)} f={durumGetir} ok={tablo ? 'asagi' : 'sag'} />
          {tablo && <div className="kp-satir-ic"><DurumTablo v={tablo} /></div>}
        </div></Katman>
        <Katman ikon="guc" renk="kirmizi" baslik="Kapat, sıfırla, sil" alt="Yeniden başlat, kapat, fabrika, listeden sil · onay sorar" sinif="tehlike"><div className="kp-satirlar kp-tehlikeli">
          <Satir ikon="yenile" ad="Yeniden başlat" alt={gucAlt} kapali={gucKapali} f={() => guc(x, ad, 'yeniden-baslat')} />
          <Satir ikon="guc" renk="kirmizi" ad="Tahtayı kapat" alt={gucKapali || !baslatSebep || baslatSebep === 'gonderen-yok' ? gucAlt : gucAlt + '. Uzaktan yeniden açılamaz'} kapali={gucKapali} f={() => guc(x, ad, 'kapat')} />
          <Satir ikon="yenile" renk="kirmizi" ad="Fabrika ayarları" alt={sifirSebep || 'Tahta Ayar betiği; tahtanın adı yazılarak onaylanır'} kapali={surer || !!sifirSebep} f={() => sifirla(hedef, 'fabrika')} />
          <Satir ikon="cop" renk="kirmizi" ad="Listeden sil" alt="Tahtadaki betiğe dokunmaz" ok={null} f={() => sil(x, ad)} />
        </div></Katman>
      </div>
    </section>)
}
