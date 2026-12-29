// Kilit-Pano: kilitsiz (yalnız betik) tahtanın ayrıntısı, v2.28. Kilitli tahtanın ayrıntısıyla (Detay.jsx) aynı düzen;
// yalnız betiğin yapabildikleri var. Ayarlar tahtaya özel paketle gider: tahta açıksa hemen, kapalıysa açılışta. Mehmet Karadeniz, 2026-2027
import { useState } from 'react'
import { ISTEK_BETIK, istekDestekli, MESAJ_BETIK, mesajDestekli, GUC_BETIK, ZIL_BETIK, betikTur, KILIT_KUR_BETIK, OTO_GIRIS_BETIK, gucDestekli, kilitKurDestekli, otoGirisDestekli, zilDestekli } from '../../tahta/betikOkul.js'
import { SEBEP_YAZI } from '../../tahta/uyandir.js'
import { duzenBetikDestekli } from '../../tahta/betik.js'
import { IsDurumu, Katman } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'
import { useSurumSec } from './SurumSec.jsx'
import { DurumTablo } from './TahtaAyar.jsx'

function Satir({ ikon, renk = '', ad, alt, f, ok = 'sag', kapali }) {
  return (
    <button type="button" className={'kp-satir' + (renk === 'kirmizi' ? ' kirmizi' : '')} disabled={kapali} onClick={f}>
      <span className={'kp-kutu-ik ' + renk}><Ikon ad={ikon} boy={19} /></span>
      <span className="kp-satir-ad"><b>{ad}</b>{alt && <small>{alt}</small>}</span>
      {ok && <span className="kp-ok-ikon"><Ikon ad={ok} boy={18} /></span>}
    </button>)
}

export function BetikDetay({ x, ad, acik, imSayi, surer, gonder, otoGiris, dosyaGonder, yokla, adDegistir, sil, geri, surumler, say, duzen, baslat, baslatSebep, basliyor, guc, kilitKur, depo, is, mesaj, istek, duzenAl, sifirla }) {
  const sec = useSurumSec({ surumler, say, accept: '.gz,.sh' }), [deneniyor, setDeneniyor] = useState(false), [tablo, setTablo] = useState(null), [mesgul, setMesgul] = useState('')
  const eski = !zilDestekli(x.betik), hedef = { ...x, ad }
  const tur = eski ? 'yok' : betikTur(acik), durum = eski ? 'Bilinmiyor' : acik === true ? 'Açık' : acik === false ? 'Kapalı' : 'Soruluyor…'
  const gucAlt = !gucDestekli(x.betik) ? 'Betik v' + GUC_BETIK + ' gerekir: önce güncelleme gönderin' : acik !== true ? 'Tahta açık ve bağlı olmalı' : 'Onay sorar, tahtada 1 dakika geri sayar', gucKapali = !gucDestekli(x.betik) || acik !== true || surer
  const kurSebep = !kilitKurDestekli(x.betik) ? 'Betik v' + KILIT_KUR_BETIK + ' gerekir: önce güncelleme gönderin' : acik !== true ? 'Tahta açık ve bağlı olmalı' : depo === undefined ? 'Tahtaya soruluyor…' : !depo ? 'Tahtada kilit paketi yok: bir kez USB ile kurun' : null
  // Karart, uyandır, durum, düzeni al (v2.55): tahtaya hemen sorulur, tahta açık olmalı
  const sebep = (destekli, surum) => (!destekli ? 'Betik v' + surum + ' gerekir: önce güncelleme gönderin' : acik !== true ? 'Tahta açık ve bağlı olmalı' : null)
  const mesajSebep = sebep(mesajDestekli(x.betik), MESAJ_BETIK), istekSebep = sebep(istekDestekli(x.betik), ISTEK_BETIK)
  const sifirSebep = istekDestekli(x.betik) ? null : 'Betik v' + ISTEK_BETIK + ' gerekir: önce güncelleme gönderin'
  const yap = async (is, f) => { setMesgul(is); try { return await f() } finally { setMesgul('') } }
  const durumGetir = async () => { if (tablo) return setTablo(null); const v = await yap('durum', () => istek(x, ad, 'durum')); if (v) setTablo(v) }
  const dene = async () => { setDeneniyor(true); try { await yokla(x.tahta) } finally { setDeneniyor(false) } }
  return (
    <section className="kp-detay" aria-label={ad + ' ayrıntısı'}>
      <div className="kp-detay-bas">
        <button type="button" className="kp-ikonbtn" onClick={geri} aria-label="Listeye dön"><Ikon ad="geri" boy={20} /></button>
        <h2>{ad}<small>Kilitsiz, yalnız betik{x.betik !== '?' ? ' · v' + x.betik : ''}</small></h2>
      </div>
      <div className="kp-detay-ic">
        <div className={'kp-buyuk-durum ' + tur}>
          <span className={'kp-tahta-ik ' + tur}><Ikon ad="ayar" boy={24} /></span>
          <div><em>DURUM</em><b>{durum}</b>
            <small>{eski ? 'Bu bilgi için betik v' + ZIL_BETIK + ' ya da sonrası gerekir. Aşağıdan güncelleme gönderin.' : acik === true ? 'Gönderdiğiniz ayar hemen uygulanır.' : acik === false ? 'Gönderdiğiniz ayarı tahta açılınca uygular.' : ''}</small></div>
        </div>
        <IsDurumu v={is} zaman={is && (is.tur === 'tamam' || is.tur === 'uyari' || is.tur === 'hata') ? x.zaman : null} />
        {x.yenidenBaslat && is && is.tur !== 'suruyor' && <p className="kp-ipucu" style={{ margin: '0 0 12px' }}>Tahta yeniden başlatma bekliyor.</p>}
        <div className="kp-detay-eylem">
          {!eski && acik === false && (basliyor ? <span className="kp-bekliyor" role="status"><i className="kp-don" aria-hidden="true" />Başlatılıyor, bir iki dakika sürebilir…</span>
            : !baslatSebep ? <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={baslat}><Ikon ad="guc" boy={18} />Uzaktan başlat</button>
            : <small className="kp-soluk">Uzaktan başlatılamaz. {SEBEP_YAZI[baslatSebep]}.</small>)}
          <button type="button" className={'kp-btn kp-btn-buyuk' + (!eski && acik === false && !baslatSebep ? '' : ' kp-btn-birincil')} disabled={surer} onClick={() => gonder(hedef)}><Ikon ad="yukle" boy={18} />Ayar gönder…</button>
          {!eski && acik === false && <button type="button" className="kp-btn kp-btn-buyuk" disabled={deneniyor} onClick={dene}>{deneniyor ? <><i className="kp-don" aria-hidden="true" />Deneniyor…</> : <><Ikon ad="yenile" boy={18} />Şimdi dene</>}</button>}
        </div>

        <div className="kp-hizli">
          {[['mesaj', 'Mesaj', mesajSebep || 'Mesaj gönder, tahtada 15 sn görünür', !!mesajSebep, () => mesaj(x, ad)], ['karart', 'Karart', istekSebep || 'Ekranı karart', !!istekSebep, () => yap('ekran', () => istek(x, ad, 'karart'))],
            ['gunes', 'Uyandır', istekSebep || 'Ekranı uyandır', !!istekSebep, () => yap('ekran', () => istek(x, ad, 'uyandir'))], ['kalem', 'Ad', 'Adı değiştir', false, () => adDegistir(x, ad)]].map(([ik, yazi, uzun, kapali, f]) => (
            <button type="button" key={yazi} title={uzun} aria-label={uzun} disabled={kapali || !!mesgul} onClick={f}><span><Ikon ad={ik} boy={22} /></span>{yazi}</button>))}
        </div>
        {acik === true && istekSebep && <p className="kp-ipucu" style={{ margin: '-6px 0 14px' }}>{istekSebep}</p>}

        <div className="kp-bolum"><h3>Tahta ayarları</h3><div className="kp-satirlar">
          <Satir ikon="liste" renk="mor" ad="Yer imleri" alt={imSayi + ' site · düzenleyip bu tahtaya gönder'} kapali={surer} f={() => gonder(hedef, { ekler: ['imler'], sormadan: true })} />
          <Satir ikon="indir" ad="Masaüstü düzenini al" alt={mesgul === 'duzen' ? 'Tahtaya soruluyor…' : istekSebep || 'Bu tahtada sabitlenen simge yerlerini panele kaydeder'} kapali={!!istekSebep || !!mesgul} f={() => yap('duzen', () => duzenAl(x, ad))} />
          {duzen && <Satir ikon="yukle" renk="mor" ad="Masaüstü düzenini gönder" alt={duzenBetikDestekli(x.betik) ? duzen : 'Betik v2.13.0 gerekir: önce güncelleme gönderin'} kapali={surer || !duzenBetikDestekli(x.betik)} f={() => gonder(hedef, { ekler: ['duzen'] })} />}
          <Satir ikon="kilit" ad="Otomatik giriş" alt={otoGirisDestekli(x.betik) ? 'Aç ya da kapat · yeniden başlayınca geçerli olur' : 'Betik v' + OTO_GIRIS_BETIK + ' gerekir: önce güncelleme gönderin'} kapali={surer || !otoGirisDestekli(x.betik)} f={() => otoGiris(hedef)} />
          <Satir ikon="yenile" ad="Sistemi güncelle" alt="Pardus/ETAP güncellemeleri" kapali={surer} f={() => gonder(hedef, { ekler: ['sistem'] })} />
          <Satir ikon="goz" ad="Durum" alt={mesgul === 'durum' ? 'Tahtaya soruluyor…' : istekSebep || 'Betik sürümü, son uygulama, tarayıcılar, yer imleri'} kapali={!tablo && (!!istekSebep || !!mesgul)} f={durumGetir} ok={tablo ? 'asagi' : 'sag'} />
          {tablo && <div className="kp-satir-ic"><DurumTablo v={tablo} /></div>}
          <Satir ikon="yenile" ad="Sıfırla (betik)" alt={sifirSebep || 'Betiğin yaptığı ayarlar geri alınır, otomatik giriş kalır'} kapali={surer || !!sifirSebep} f={() => sifirla(hedef, 'betik')} />
        </div></div>

        <Katman ikon="yenile" baslik="Bakım" alt="Ad, güncelleme"><div className="kp-satirlar">
          <Satir ikon="kalem" ad="Adı değiştir" alt="Yalnız panelde görünür" f={() => adDegistir(x, ad)} />
          <Satir ikon="yukle" ad="Güncelleme gönder" alt={sec.iniyor ? 'Paket indiriliyor…' : 'Sürüm listeden seçilir · yalnız betik yenilenir'} kapali={surer || sec.iniyor} f={() => sec.ac('Yalnız ' + ad + ' tahtasına gidecek.', (f) => dosyaGonder(f, hedef))} />
          {sec.el}
        </div></Katman>

        <Katman ikon="kilit" baslik="Kilit" alt="Bu tahtaya kilit kur"><div className="kp-satirlar">
          <Satir ikon="kilit" ad="Kilidi kur" alt={kurSebep || 'USB gerekmez, paket tahtada (v' + depo + ')'} kapali={!!kurSebep || surer} f={() => kilitKur(x, ad)} />
        </div></Katman>

        <Katman ikon="guc" renk="kirmizi" baslik="Kapat, yeniden başlat, sıfırla" alt="Önce onay sorar" sinif="tehlike"><div className="kp-satirlar kp-tehlikeli">
          <Satir ikon="yenile" ad="Yeniden başlat" alt={gucAlt} kapali={gucKapali} f={() => guc(x, ad, 'yeniden-baslat')} />
          <Satir ikon="guc" renk="kirmizi" ad="Tahtayı kapat" alt={gucKapali || !baslatSebep || baslatSebep === 'gonderen-yok' ? gucAlt : gucAlt + '. Uzaktan yeniden açılamaz'} kapali={gucKapali} f={() => guc(x, ad, 'kapat')} />
          <Satir ikon="yenile" renk="kirmizi" ad="Fabrika ayarları" alt={sifirSebep || 'Tahta Ayar betiği; tahtanın adı yazılarak onaylanır'} kapali={surer || !!sifirSebep} f={() => sifirla(hedef, 'fabrika')} />
        </div></Katman>

        <Katman ikon="cop" renk="kirmizi" baslik="Listeden sil" alt="Önce onay sorar" sinif="tehlike"><div className="kp-satirlar kp-tehlikeli">
          <Satir ikon="cop" renk="kirmizi" ad="Listeden sil" alt="Tahtadaki betiğe dokunmaz" ok={null} f={() => sil(x, ad)} />
        </div></Katman>
      </div>
    </section>)
}
