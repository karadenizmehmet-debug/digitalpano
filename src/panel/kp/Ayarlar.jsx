// Kilit-Pano: ayarlar — süreler, kilit ekranı, güvenlik. Mehmet Karadeniz, 2026-2027
import { useEffect, useState } from 'react'
import { okulAyariOku, tahtaAyarIslem } from '../../lib/firebase.js'
import { acikAnahtar, anaBirlestir, dersIletim, dersSaatiKoy } from '../../tahta/onay.js'
import { sifreOzeti } from '../../tahta/ogretmen.js'
import { b64, indir, rastgele } from './yardim.js'
import { Imza } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'

// Bütün tahtaların kilit ekranı: pano ya da sade (okul adı + saat). Tahta ayrıntısında tek tahtaya özel seçilebilir.
function KilitEkrani({ ayar, say }) {
  const e = ayar.ekran || { varsayilan: 'pano', ozel: {} }, ozelSayi = Object.keys(e.ozel || {}).length
  const sec = (mod) => tahtaAyarIslem((a) => {
    const x = a.ekran || { surum: 0, ozel: {} }
    return { ...a, ekran: { ...x, surum: (x.surum || 0) + 1, varsayilan: mod } }
  }).then(() => say('Kilit ekranı: ' + (mod === 'sade' ? 'sade' : 'pano') + '. Tahtalar bağlanınca uygulanır.'), (er) => say('Olmadı: ' + (er.code || er.message)))
  return (
    <section className="kp-bolum"><h2><span className="kp-kutu-ik civit"><Ikon ad="tahta" boy={16} /></span>Kilit ekranı</h2><div className="kp-yuzey ic">
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>Pano: kilitliyken dijital pano görünür; pano açılamazsa (internet ya da Firebase sorunu) tahta kendiliğinden sade ekrana geçer. Sade: yalnız okul adı, saat ve tarih; Firebase hiç okunmaz.</p>
      <div className="kp-seg" role="group" aria-label="Bütün tahtaların kilit ekranı">{[['pano', 'Pano'], ['sade', 'Sade']].map(([m, ad]) => <button type="button" key={m} aria-pressed={(e.varsayilan || 'pano') === m} onClick={() => sec(m)}>{ad}</button>)}</div>
      {!!ozelSayi && <p className="kp-ipucu" style={{ marginTop: 8 }}>{ozelSayi} tahtada özel ayar var (tahta ayrıntısından değiştirilir).</p>}
    </div></section>)
}

// Sade ekranın ders saatleri: "Gönder" deyince panodaki zil sayacından bir kez okunur, tahtalara imzalı komutla gider ve orada saklanır.
function DersSaatleri({ ayar, okul, okulAdi, surumler, say }) {
  const [surer, setSurer] = useState(false)
  const d = (ayar.ders || {})[okul], L = d ? d.satirlar.split('\n') : []
  const gonder = async () => {
    setSurer(true)
    try {
      const pano = await okulAyariOku(okul), s = dersSaatiKoy(ayar, okul, pano)
      if (s.hata) return say(s.hata)
      if (s.ayni) return say('Ders saatleri değişmemiş; tahtalara gönderilecek yeni bir şey yok.')
      await tahtaAyarIslem((a) => dersSaatiKoy(a, okul, pano).ayar)
      say('Ders saatleri kaydedildi ✓ Bağlı tahtalara gidiyor, kapalı olanlar bağlanınca alır.')
    } catch (e) { say('Gönderilemedi: ' + (e.code || e.message)) } finally { setSurer(false) }
  }
  const i = d && dersIletim(d, surumler)
  return (
    <section className="kp-bolum"><h2><span className="kp-kutu-ik camgobegi"><Ikon ad="zil" boy={16} /></span>Ders saatleri</h2><div className="kp-yuzey ic">
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>Sade ekranda kaçıncı ders, teneffüs ya da öğle arası olduğu ve sıradakine kalan süre yazar. Saatler {okulAdi} panosundaki zil sayacından alınır. Zil saatleri değişince panoda yayınlayın, sonra burada bir kez gönderin.</p>
      {d && <p style={{ margin: '0 0 4px' }}><b>{L.length} satır</b> · {L[0].slice(0, 5)} – {L[L.length - 1].slice(6, 11)}</p>}
      {d && surumler.length > 0 && <p className="kp-ipucu" role="status" style={{ margin: '0 0 12px' }}>{i.alan} / {surumler.length} tahta aldı.{i.bekleyen ? ' ' + i.bekleyen + ' tahta panel açıkken bağlanınca alacak.' : ''}{i.eski ? ' ' + i.eski + ' tahta önce 1.0.18 sürümüne güncellenmeli.' : ''}</p>}
      <button type="button" className={'kp-btn' + (d ? '' : ' kp-btn-birincil')} disabled={surer} onClick={gonder}>{surer ? 'Gönderiliyor…' : 'Ders saatlerini tahtalara gönder'}</button>
    </div></section>)
}

// QR / kodla açılışta tahtadaki varsayılan süre ve öğretmenin seçebileceği en uzun süre (bütün okullar).
function Sureler({ ayar, say }) {
  const s = { varsayilan: 40, azami: 120, ...(ayar.sure || {}) }
  const kp = String(s.kapanma || 0)
  const [v, setV] = useState(String(s.varsayilan)), [a, setA] = useState(String(s.azami)), [k, setK] = useState(kp)
  useEffect(() => { setV(String(s.varsayilan)); setA(String(s.azami)); setK(kp) }, [s.varsayilan, s.azami, kp])
  const kaydet = async () => {
    const vs = Number(v), az = Number(a), ka = Number(k || 0)
    if (!Number.isInteger(vs) || !Number.isInteger(az) || az < 5 || az > 480 || vs < 5 || vs > az) return say('Süreler 5–480 dk arasında olmalı; varsayılan en uzun süreyi geçmemeli.')
    if (!Number.isInteger(ka) || (ka !== 0 && (ka < 5 || ka > 600))) return say('Kapanma süresi 0 (kapalı) ya da 5–600 dk olmalı.')
    try { await tahtaAyarIslem((x) => ({ ...x, sure: { surum: ((x.sure && x.sure.surum) || 0) + 1, varsayilan: vs, azami: az, kapanma: ka } })); say('Süreler kaydedildi. Tahtalar bağlanınca uygulanır.') }
    catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  const degisti = String(s.varsayilan) !== v || String(s.azami) !== a || kp !== String(k)
  return (
    <section className="kp-bolum"><h2><span className="kp-kutu-ik camgobegi"><Ikon ad="saat" boy={16} /></span>Açık kalma süreleri</h2><div className="kp-yuzey ic">
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>Öğretmen QR ya da kodla açınca tahta, QR'ın altında seçilen süre kadar açık kalır. USB ile açılan tahta bellek çekilince kilitlenir; yönetici şifresi süresiz açar.</p>
      <div className="kp-yanyana" style={{ maxWidth: 460 }}>
        <label className="kp-alan"><span>Varsayılan (dk)</span><input inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} /></label>
        <label className="kp-alan"><span>En uzun (dk)</span><input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} /></label>
      </div>
      <p className="kp-ipucu" style={{ margin: '12px 0' }}>Kilitli kalan tahta bu süre boyunca açılmazsa kendiliğinden kapanır; her kilitlenişte süre baştan başlar ve tahtanın sağ altında geri sayım görünür. 0 yazarsanız kapanmaz.</p>
      <div className="kp-yanyana" style={{ maxWidth: 460 }}>
        <label className="kp-alan"><span>Kilitliyken kapanma (dk)</span><input inputMode="numeric" value={k} onChange={(e) => setK(e.target.value)} /></label>
      </div>
      <button type="button" className={'kp-btn' + (degisti ? ' kp-btn-birincil' : '')} onClick={kaydet}>Süreleri kaydet</button>
    </div></section>)
}

function YoneticiSifre({ ayar, say }) {
  const [s1, setS1] = useState(''), [s2, setS2] = useState('')
  const kaydet = async () => {
    if (!/^\d{10,12}$/.test(s1) || s1 !== s2) return say('Şifre 10–12 rakam olmalı ve iki kez aynı yazılmalı.')
    const tuz = b64(rastgele(16)), ozet = await sifreOzeti(s1, tuz)
    try { await tahtaAyarIslem((a) => ({ ...a, yonetici: { surum: ((a.yonetici && a.yonetici.surum) || 0) + 1, tuz, ozet } })); setS1(''); setS2(''); say('Yönetici şifresi kaydedildi. Tahtalar bağlanınca yüklenir.') }
    catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  return (
    <div className="kp-yuzey ic" style={{ marginBottom: 12 }}>
      <div className="kp-bolum-bas"><h2 style={{ fontSize: 14.5 }}>Yönetici şifresi</h2>{ayar.yonetici ? <span className="kp-etiket yesil">Tanımlı</span> : <span className="kp-etiket turuncu">Tanımlı değil</span>}</div>
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>Tahtadaki tuş takımına yazınca her tahtayı süresiz açar. Yalnızca siz bilin; kalabalıkta yazmayın.</p>
      <div className="kp-yanyana" style={{ maxWidth: 460 }}>
        <label className="kp-alan"><span>{ayar.yonetici ? 'Yeni şifre' : 'Şifre'} (10–12 rakam)</span><input inputMode="numeric" type="password" autoComplete="new-password" value={s1} onChange={(e) => setS1(e.target.value)} /></label>
        <label className="kp-alan"><span>Tekrar</span><input inputMode="numeric" type="password" autoComplete="new-password" value={s2} onChange={(e) => setS2(e.target.value)} /></label>
      </div>
      <button type="button" className={'kp-btn' + (s1 && s2 ? ' kp-btn-birincil' : '')} onClick={kaydet}>Şifreyi kaydet</button>
    </div>)
}

// Başka cihazda oluşturulmuş okul anahtarlarını bu cihaza ekler (bu cihazdaki anahtarlar silinmez).
async function yedektenEkle(dosya, { kasa, kasaKaydet, ayar, say, okulAdi }) {
  let yedek = null
  try { yedek = JSON.parse(await dosya.text()) } catch (e) {}
  const r = await anaBirlestir(kasa, yedek, ayar.anaParmak || {})
  if (r.hata) return say(r.hata)
  if (r.eklenen.length) await kasaKaydet(r.kasa)
  const ad = (l) => l.map(okulAdi).join(', ')
  say(r.eklenen.length ? 'Eklendi: ' + ad(r.eklenen) + '. Artık bu cihazda da öğretmen onaylayabilirsiniz.' + (r.uyusmayan.length ? ' Uymayan: ' + ad(r.uyusmayan) : '')
    : r.uyusmayan.length ? 'Yedekteki anahtar okulun kayıtlı anahtarına uymuyor: ' + ad(r.uyusmayan) + '. Onayın verildiği cihazdan yeni yedek alın.' : 'Bu cihazda eksik okul anahtarı yok; yedekte yeni bir şey bulunmadı.')
}

export function Ayarlar({ ayar, kasa, kasaKaydet, schools = [], okul, dersSurumleri = [], say, kilitle }) {
  const okulAdi = (id) => ((schools.find((x) => x.id === id) || {}).ad || id)
  return (
    <div>
      <Sureler ayar={ayar} say={say} />
      <KilitEkrani ayar={ayar} say={say} />
      <DersSaatleri ayar={ayar} okul={okul} okulAdi={okulAdi(okul)} surumler={dersSurumleri} say={say} />
      <section className="kp-bolum"><h2><span className="kp-kutu-ik kirmizi"><Ikon ad="anahtar" boy={16} /></span>Güvenlik</h2>
        <YoneticiSifre ayar={ayar} say={say} />
        <div className="kp-yuzey ic" style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 14.5, marginBottom: 6 }}>Anahtar yedeği</h2>
          <p className="kp-ipucu" style={{ marginBottom: 12 }}>Panel anahtarı ve okul ana anahtarları. Yeni bir cihaza aktarmak için gerekir. <b>Şifresiz bir dosyadır:</b> güvenli bir yerde saklayın, kimseyle paylaşmayın.</p>
          <label className="kp-alan"><span>Panelin açık anahtarı (tahta kurulumunda kullanılır, gizli değildir)</span><input readOnly className="kp-mono" value={acikAnahtar(kasa.gizli)} onFocus={(e) => e.target.select()} /></label>
          <div className="kp-eylemler">
            <button type="button" className="kp-btn" onClick={() => indir('tahta-kilit-anahtar-yedegi.json', JSON.stringify(kasa))}><Ikon ad="indir" boy={18} />Yedeği indir</button>
            <label className="kp-btn kp-dosya-btn"><Ikon ad="yukle" boy={18} />Yedekten okul anahtarı ekle
              <input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) yedektenEkle(f, { kasa, kasaKaydet, ayar, say, okulAdi }) }} /></label>
          </div>
          <p className="kp-ipucu" style={{ marginTop: 8 }}>"Bu okulun ana anahtarı başka bir cihazda oluşturulmuş" uyarısı çıkarsa: o cihazdan yedeği indirip burada ekleyin. Bu cihazdaki anahtarlar silinmez.</p>
        </div>
        <div className="kp-yuzey ic">
          <h2 style={{ fontSize: 14.5, marginBottom: 6 }}>Bu cihazda panel anahtarı</h2>
          <p className="kp-ipucu" style={{ marginBottom: 12 }}>Kilitleyince bu cihaz parolayı unutur; bir dahaki girişte yeniden sorulur. Anahtar cihazda şifreli kalır.</p>
          <button type="button" className="kp-btn" onClick={kilitle}><Ikon ad="kilit" boy={18} />Panel anahtarını kilitle</button>
        </div>
      </section>
      <Imza />
    </div>)
}
