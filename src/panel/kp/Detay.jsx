// Kilit-Pano: tek tahtanın ayrıntısı. Telefonda sayfa, geniş ekranda listenin yanında panel. Mehmet Karadeniz, 2026-2027
import { useRef, useState } from 'react'
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { usbJetonYap, manifestoYap, kalanYazi, acanYazi } from '../../tahta/usb.js'
import { YOL, usbKaydiAc, usbKaydiSil, usbSor } from './yardim.js'
import { AcDugmesi, DURUM_IKON, acmaVerisi, bagli, durumBilgi, kalanSn, onceYazi, tarih, useDiyalog } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'
import { guncellemeDosyasi } from '../../tahta/toplu.js'
import { ekranIletim } from '../../tahta/onay.js'
import { TahtaAyarBolum, BetikPaket, useFabrika } from './TahtaAyar.jsx'

const ILETIM = { tamam: 'Tahtada uygulandı ✓', gidiyor: 'Tahtaya gönderiliyor… Bitene kadar paneli açık tutun.', bekliyor: 'Kaydedildi. Panel açıkken tahta bağlanınca gider.' }

export function TahtaDetay({ t, d, b, kasa, ayar, adlar, schools, say, geri, sil, durumYaz, kimlikOnay, adDuzenle, yenidenKur, dene }) {
  const dlg = useDiyalog()
  const fabrika = useFabrika(t, d, b, say)
  const [kayitlar, setKayitlar] = useState(null), [guncelAcik, setGuncelAcik] = useState(false), [paketAd, setPaketAd] = useState(''), paket = useRef({})
  const kom = async (adi, veri, onay) => {
    if (onay && !(await dlg.onay(onay))) return
    if (!b) return say(t.ad + ': bağlı değil')
    try { const r = await b.komut(adi, veri); say(t.ad + ': ' + (r.ok ? 'tamam ✓' : 'olmadı')) } catch (e) { say(t.ad + ': ' + e.message) }
  }
  const mesaj = async () => {
    const m = await dlg.sor({ baslik: t.ad + ' tahtasına mesaj', etiket: 'Mesaj', coksatir: true, max: 500, tamam: 'Gönder', ipucu: 'Tahtada 15 saniye görünür.' })
    if (m) kom('mesaj', { metin: m.slice(0, 500), sn: 15 })
  }
  const kayitGetir = async () => {
    if (kayitlar) return setKayitlar(null)
    if (!b) return say(t.ad + ': bağlı değil')
    try { const r = await b.komut('kayitlar'); setKayitlar(r.ok && r.veri ? r.veri.kayitlar.slice().reverse() : []) } catch (e) { say(t.ad + ': ' + e.message) }
  }
  // Manifesto panelde imzalanır: yalnız paket seçilir, sürüm dosya adından (tahta-kilit-1.2.3.tar.gz) okunur.
  const guncelle = async () => {
    const { tar } = paket.current
    if (!tar) return say('Önce paketi (.tar.gz) seçin.')
    if (!b) return say(t.ad + ': bağlı değil')
    const gd = guncellemeDosyasi(tar.name, tar.size)
    if (gd.hata && !/olmalı\.$/.test(gd.hata)) return say(gd.hata)
    const surum = gd.surum ? gd.surum : ((await dlg.sor({ baslik: 'Paketin sürümü', etiket: 'Sürüm (ör. 1.2.3)', tamam: 'Devam' })) || '').trim()
    if (!/^\d+\.\d+\.\d+$/.test(surum)) return say('Sürüm X.Y.Z olmalı.')
    if (!(await dlg.onay({ baslik: 'Güncelleme gönderilsin mi?', metin: t.ad + ' tahtasına v' + surum + ' gönderilecek. Kilit ekranı birkaç saniyeliğine kapanıp yeni sürümle kilitli açılır.', tamam: 'Gönder' }))) return
    try {
      const buf = await tar.arrayBuffer()
      const r = await b.guncellemeGonder(buf, await manifestoYap(buf, surum, kasa.gizli), (o) => durumYaz(t.id, (x) => ({ ...x, ilerleme: Math.round(o * 100) })))
      say(t.ad + ': güncelleme ' + (r.ok ? 'kuruldu, kilit ekranı yeni sürümle yeniden açılıyor ✓' : 'reddedildi'))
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
  const ac = (dk) => kom('ac', acmaVerisi(dk))
  const ks = kalanSn(d)
  const buyuk = acik ? kalanYazi(ks).replace(/^süresiz$/, 'Süresiz açık') : db.tur === 'kilitli' ? 'Kilitli' : db.tur === 'bekliyor' ? 'Bağlandı' : db.ad
  const satir = (ikon, renk, ad, alt, f, ok, ekSinif) => (
    <button type="button" className={'kp-satir' + (ekSinif ? ' ' + ekSinif : '')} onClick={f}><span className={'kp-kutu-ik ' + renk}><Ikon ad={ikon} boy={19} /></span><span className="kp-satir-ad"><b>{ad}</b>{alt && <small>{alt}</small>}</span>{ok && <span className="kp-ok-ikon"><Ikon ad={ok} boy={18} /></span>}</button>)
  return (
    <section className="kp-detay" aria-label={t.ad + ' ayrıntısı'}>
      <div className="kp-detay-bas">
        <button type="button" className="kp-ikonbtn" onClick={geri} aria-label="Listeye dön"><Ikon ad="geri" boy={20} /></button>
        <h2>{t.ad}<small>{bagli(d) ? 'Bağlı · ' + (d.yol || 'doğrudan') : d.durum}{d.surum ? ' · v' + d.surum : ''}</small></h2>
      </div>
      <div className="kp-detay-ic">
        <div className={'kp-buyuk-durum ' + db.tur}>
          <span className={'kp-tahta-ik ' + db.tur}><Ikon ad={DURUM_IKON[db.tur]} boy={24} /></span>
          <div>
            <em>{acik ? 'AÇIK' : d.kimlik && !bagli(d) ? 'KİMLİK DEĞİŞTİ' : db.tur === 'yok' ? 'BAĞLANTI YOK' : db.tur === 'baglaniyor' ? 'BAĞLANIYOR' : 'DURUM'}</em>
            <b>{buyuk}</b>
            {acik && d.acan && <small>{acanYazi(d.acan, t.okul, adlar, ayar.usbler)} açtı</small>}
            {!bagli(d) && d.kimlik && <small>Tahta yeni bir kimlikle çalışıyor. Onaylayınca panel bağlanır; yeniden eklemek gerekmez.</small>}
            {!bagli(d) && !d.kimlik && <small>{d.sonDeneme && !d.deneniyor ? 'Son deneme: ' + onceYazi(d.sonDeneme) + ', yanıt gelmedi. ' : ''}{d.alindi ? 'Son durum ' + onceYazi(d.alindi) + ' alındı. ' : ''}Panel kendiliğinden yeniden deniyor. Uzun sürerse tahtanın açık olduğuna ve kilit ekranında sağ alttaki noktanın yeşil olduğuna bakın.</small>}
          </div>
        </div>
        {d.anaVar === false && <p className={'kp-uyari' + (t.yardimciAcik ? '' : ' kirmizi')}>{t.yardimciAcik ? 'Ana anahtar yükleniyor…' : 'Ana anahtar yok: kurulum bilgisinde kutu anahtarı eksik.'}</p>}
        {d.ilerleme != null && <div style={{ margin: '0 0 12px' }}><small className="kp-soluk">Güncelleme gönderiliyor · %{d.ilerleme}</small><div className="kp-ilerleme"><i style={{ width: d.ilerleme + '%' }} /></div></div>}
        <div className="kp-detay-eylem">
          {d.kimlik && !bagli(d) ? <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={kimlikOnay}>Yeni kimliği onayla…</button>
            : !bagli(d) ? <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" disabled={!!d.deneniyor} onClick={dene}>{d.deneniyor ? <><i className="kp-don" aria-hidden="true" />Deneniyor…</> : <><Ikon ad="yenile" boy={18} />Şimdi dene</>}</button>
            : acik
            ? <><button type="button" className="kp-btn kp-btn-koyu kp-btn-buyuk" onClick={() => kom('kilitle')}><Ikon ad="kilit" boy={18} />Şimdi kilitle</button>
              <AcDugmesi etiket="Yeni süre" buyuk ac={ac} /></>
            : <><AcDugmesi birincil buyuk ac={ac} />
              {db.tur !== 'kilitli' && <button type="button" className="kp-btn kp-btn-buyuk" onClick={() => kom('kilitle')}><Ikon ad="kilit" boy={18} />Kilitle</button>}</>}
        </div>

        <div className="kp-bolum"><h3>Kilitliyken ekranda</h3>
          <div className="kp-secenekler" role="radiogroup" aria-label="Bu tahtanın kilit ekranı">
            {[['', 'Okulun genel ayarı', 'Şu an: ' + (genelMod === 'sade' ? 'sade ekran' : 'dijital pano')], ['pano', 'Bu tahtada hep pano', ''], ['sade', 'Bu tahtada sade ekran', 'Yalnız okul adı ve saat']].map(([m, ad, alt]) => (
              <label key={m} className={ekranOzel === m ? 'secili' : ''}><input type="radio" name={'ekran-' + t.id} checked={ekranOzel === m} onChange={() => ekranSec(m)} /><span>{ad}{alt && <small>{alt}</small>}</span></label>))}
          </div>
          {iletim && <p className="kp-ipucu" role="status" style={{ margin: '8px 0 0' }}>{ILETIM[iletim]}</p>}
        </div>

        <div className="kp-bolum"><h3>Ekran ve mesaj</h3>
          <div className="kp-satirlar">
            {satir('mesaj', 'camgobegi', 'Mesaj gönder', 'Tahtada 15 sn görünür', mesaj, 'sag')}
            {satir('karart', '', 'Ekranı karart', 'Kilit durumu değişmez', () => kom('ekran-kapat'))}
            {satir('tahta', '', 'Ekranı uyandır', '', () => kom('ekran-ac'))}
          </div>
        </div>

        <TahtaAyarBolum t={t} d={d} b={b} ayar={ayar} say={say} />

        <div className="kp-bolum"><h3>Bakım</h3>
          <div className="kp-satirlar">
            {satir('kalem', '', 'Adı değiştir', 'Kilit ekranında ve öğretmen telefonunda da değişir', adDuzenle, 'sag')}
            {satir('usb', 'mor', 'USB bellek tanıt', 'Belleği önce bu tahtaya takın', usbTanit, 'sag')}
            {satir('qr', '', 'Yeniden kuruldu, QR okut', 'Pardus baştan kurulduysa: ad ve ayarlar kalır', yenidenKur, 'sag')}
            <button type="button" className="kp-satir" aria-expanded={!!kayitlar} onClick={kayitGetir}><span className="kp-kutu-ik"><Ikon ad="liste" boy={19} /></span><span className="kp-satir-ad"><b>Açılış kaydı</b><small>Son 30 açılış: kim, ne zaman, nasıl</small></span><span className="kp-ok-ikon"><Ikon ad={kayitlar ? 'asagi' : 'sag'} boy={18} /></span></button>
            {kayitlar && <div className="kp-satir-ic" style={{ paddingLeft: 14 }}>{!kayitlar.length ? <small className="kp-soluk">Kayıt yok.</small> : (
              <table className="kp-tablo sabit"><thead><tr><th>Zaman</th><th>Yol</th><th>Kim</th></tr></thead>
                <tbody>{kayitlar.slice(0, 30).map((k, i) => <tr key={i}><td>{tarih(k.zaman)}</td><td>{YOL[k.yol] || k.yol}</td><td>{k.kim ? kimAdi(k.kim) : '—'}</td></tr>)}</tbody></table>)}</div>}
            <button type="button" className="kp-satir" aria-expanded={guncelAcik} onClick={() => setGuncelAcik(!guncelAcik)}><span className="kp-kutu-ik"><Ikon ad="yukle" boy={19} /></span><span className="kp-satir-ad"><b>Güncelleme gönder</b><small>tahta-kilit-X.Y.Z.tar.gz</small></span><span className="kp-ok-ikon"><Ikon ad={guncelAcik ? 'asagi' : 'sag'} boy={18} /></span></button>
            {guncelAcik && <div className="kp-satir-ic" style={{ paddingLeft: 14 }}>
              <label className="kp-dosya"><input type="file" accept=".gz" onChange={(e) => { paket.current.tar = e.target.files[0]; setPaketAd(e.target.files[0] ? e.target.files[0].name : '') }} />
                <span className="kp-btn">Paket seç</span><span>{paketAd || 'Seçilmedi'}</span></label>
              <div className="kp-eylemler" style={{ marginTop: 10 }}><button type="button" className="kp-btn kp-btn-birincil" onClick={guncelle}>Bu tahtaya gönder</button></div></div>}
            <BetikPaket t={t} d={d} b={b} kasa={kasa} say={say} durumYaz={durumYaz} />
            {satir('yenile', '', 'Yeniden başlat', 'Onay sorar', () => kom('yeniden-baslat', {}, { baslik: t.ad + ' yeniden başlatılsın mı?', metin: 'Tahta kapanıp açılır; açık oturum kapanır.', tamam: 'Yeniden başlat' }))}
          </div>
        </div>

        <div className="kp-bolum tehlike"><h3>Tehlikeli</h3>
          <div className="kp-satirlar kp-tehlikeli">
            {satir('guc', 'kirmizi', 'Tahtayı kapat', 'Uzaktan yeniden açılamaz', () => kom('kapat', {}, { baslik: t.ad + ' kapatılsın mı?', metin: 'Tahta tamamen kapanır. Uzaktan yeniden açılamaz; biri gidip açmalı.', tamam: 'Tahtayı kapat', tehlike: true }), null, 'kirmizi')}
            {satir('yenile', 'kirmizi', 'Fabrika ayarları', 'Tahta Ayar betiği; tahtanın adı yazılarak onaylanır', fabrika, null, 'kirmizi')}
            {satir('cop', 'kirmizi', 'Listeden sil', 'Yeniden eklemek için kurulum QR\'ı gerekir', async () => { if (await dlg.onay({ baslik: t.ad + ' listeden silinsin mi?', metin: 'Tahta bu panelden kaldırılır. Yeniden eklemek için kurulum QR\'ı gerekir.', tamam: 'Listeden sil', tehlike: true })) { sil(t.id); geri() } }, null, 'kirmizi')}
          </div>
        </div>
      </div>
    </section>)
}
