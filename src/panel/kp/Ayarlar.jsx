// Kilit-Pano: ayarlar — süreler, kilit ekranı, güvenlik. Mehmet Karadeniz, 2026-2027
import { useEffect, useState } from 'react'
import { okulAyariOku, tahtaAyarIslem } from '../../lib/firebase.js'
import { DUZEN_MOD_AD, duzenModuOku, duzenYazi, kayitliDuzen } from '../../tahta/betik.js'
import { acikAnahtar, anaBirlestir, dersIletim, dersSaatiKoy } from '../../tahta/onay.js'
import { sifreOzeti } from '../../tahta/ogretmen.js'
import { b64, indir, rastgele } from './yardim.js'
import { Imza, Katman } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'
import { DUZEN_MOD_ACIKLAMA } from './DuzenGonder.jsx'

// Bütün tahtaların kilit ekranı: pano ya da sade (okul adı + saat). Tahta ayrıntısında tek tahtaya özel seçilebilir.
function KilitEkrani({ ayar, say }) {
  const e = ayar.ekran || { varsayilan: 'pano', ozel: {} }, ozelSayi = Object.keys(e.ozel || {}).length
  const sec = (mod) => tahtaAyarIslem((a) => {
    const x = a.ekran || { surum: 0, ozel: {} }
    return { ...a, ekran: { ...x, surum: (x.surum || 0) + 1, varsayilan: mod } }
  }).then(() => say('Kilit ekranı: ' + (mod === 'sade' ? 'sade' : 'pano') + '. Tahtalar bağlanınca uygulanır.'), (er) => say('Olmadı: ' + (er.code || er.message)))
  return (
    <Katman sinif="dolgu" ikon="tahta" renk="civit" baslik="Kilit ekranı" alt={((e.varsayilan || 'pano') === 'sade' ? 'Sade ekran' : 'Dijital pano') + (ozelSayi ? ', ' + ozelSayi + ' tahtada özel' : '')}>
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>Pano: kilitliyken dijital pano görünür, açılamazsa sade ekrana geçer. Sade: yalnız okul adı, saat ve tarih.</p>
      <div className="kp-seg" role="group" aria-label="Bütün tahtaların kilit ekranı">{[['pano', 'Pano'], ['sade', 'Sade']].map(([m, ad]) => <button type="button" key={m} aria-pressed={(e.varsayilan || 'pano') === m} onClick={() => sec(m)}>{ad}</button>)}</div>
      {!!ozelSayi && <p className="kp-ipucu" style={{ marginTop: 8 }}>{ozelSayi} tahtada özel ayar var (tahta ayrıntısından değiştirilir).</p>}
    </Katman>)
}

// Masaüstü düzeni (v2.52): seçili okulun ayarı. Kilitli tahta panel açıkken bağlanınca, kilitsiz tahta zille ya da açılışta öğrenir.
function MasaustuDuzeni({ ayar, okul, okulAdi, dagit, ozel, say }) {
  const mod = duzenModuOku(ayar, okul), kd = kayitliDuzen(ayar, okul), kendi = !!kd && !!(ayar.masaustuDuzenleri || {})[okul]
  const sec = (m) => m !== mod && tahtaAyarIslem((a) => ({ ...a, duzenModlari: { ...(a.duzenModlari || {}), [okul]: m } }))
    .then(() => say(okulAdi + ', masaüstü düzeni: ' + DUZEN_MOD_AD[m] + '. Tahtalar yeniden başlayınca geçerli olur.'), (e) => say('Olmadı: ' + (e.code || e.message)))
  return (
    <Katman sinif="dolgu" ikon="tahta" renk="mor" baslik="Masaüstü düzeni" alt={DUZEN_MOD_AD[mod] + (kd ? ', ' + duzenYazi(kd) : ', henüz düzen alınmadı')}>
      <div className="kp-seg" role="group" aria-label="Masaüstü düzeni">{Object.keys(DUZEN_MOD_AD).map((m) => <button type="button" key={m} aria-pressed={mod === m} onClick={() => sec(m)}>{DUZEN_MOD_AD[m]}</button>)}</div>
      <p style={{ margin: '12px 0 0' }}>{DUZEN_MOD_ACIKLAMA[mod]}</p>
      {!!ozel && <p className="kp-ipucu" style={{ marginTop: 8 }}>{ozel} tahtada özel ayar var, bu seçim onları değiştirmez (tahta ayrıntısından değiştirilir).</p>}
      <p className="kp-ipucu" style={{ marginTop: 8 }}>Yalnız {okulAdi} için geçerlidir, yeni kurulan tahta da bu ayarla başlar.{kd && !kendi ? ' Bu okuldan henüz düzen alınmadı, ortak düzen kullanılıyor.' : ''} Yalnız düzeni olan tahtada çalışır. 1.0.60'tan eski tahtada simgeler taşınabilir ve açılışta geri döner.</p>
      {kd && <button type="button" className="kp-btn kp-btn-birincil" style={{ marginTop: 12 }} disabled={dagit.surer} onClick={dagit.gonder}>{dagit.surer ? 'Gönderiliyor…' : 'Bu düzeni okullara gönder…'}</button>}
    </Katman>)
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
    <Katman sinif="dolgu" ikon="zil" renk="camgobegi" baslik="Ders saatleri" alt={!d ? 'Henüz gönderilmedi' : L[0].slice(0, 5) + ' – ' + L[L.length - 1].slice(6, 11) + (surumler.length ? ', ' + i.alan + ' / ' + surumler.length + ' tahta aldı' : '')}>
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>Sade ekranda dersi ve kalan süreyi gösterir. Saatler {okulAdi} panosundaki zil sayacından alınır: zil saatleri değişince önce panoda yayınlayın, sonra burada bir kez gönderin.</p>
      {d && <p style={{ margin: '0 0 4px' }}><b>{L.length} satır</b> · {L[0].slice(0, 5)} – {L[L.length - 1].slice(6, 11)}</p>}
      {d && surumler.length > 0 && <p className="kp-ipucu" role="status" style={{ margin: '0 0 12px' }}>{i.alan} / {surumler.length} tahta aldı.{i.bekleyen ? ' ' + i.bekleyen + ' tahta panel açıkken bağlanınca alacak.' : ''}{i.eski ? ' ' + i.eski + ' tahta önce 1.0.18 sürümüne güncellenmeli.' : ''}</p>}
      <button type="button" className={'kp-btn' + (d ? '' : ' kp-btn-birincil')} disabled={surer} onClick={gonder}>{surer ? 'Gönderiliyor…' : 'Ders saatlerini tahtalara gönder'}</button>
    </Katman>)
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
    <Katman sinif="dolgu" ikon="saat" renk="yesil" baslik="Açık kalma süreleri" alt={s.varsayilan + ' dk, en uzun ' + s.azami + ' dk' + (Number(kp) ? ', ' + kp + ' dk kilitli kalırsa kapanır' : '')}>
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>QR ya da kodla açılan tahta bu süre kadar açık kalır. USB ile açılan bellek çekilince kilitlenir, yönetici şifresi süresiz açar.</p>
      <div className="kp-yanyana" style={{ maxWidth: 460 }}>
        <label className="kp-alan"><span>Varsayılan (dk)</span><input inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} /></label>
        <label className="kp-alan"><span>En uzun (dk)</span><input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} /></label>
      </div>
      <p className="kp-ipucu" style={{ margin: '12px 0' }}>Tahta bu kadar süre kilitli kalırsa kendiliğinden kapanır. 0 yazarsanız kapanmaz.</p>
      <div className="kp-yanyana" style={{ maxWidth: 460 }}>
        <label className="kp-alan"><span>Kilitliyken kapanma (dk)</span><input inputMode="numeric" value={k} onChange={(e) => setK(e.target.value)} /></label>
      </div>
      <button type="button" className={'kp-btn' + (degisti ? ' kp-btn-birincil' : '')} onClick={kaydet}>Süreleri kaydet</button>
    </Katman>)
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
    <Katman sinif="dolgu" ikon="yasak" renk="kirmizi" baslik="Yönetici şifresi" alt={ayar.yonetici ? 'Tanımlı' : 'Tanımlı değil'} altTur={ayar.yonetici ? '' : 'kp-oz-uyari'}>
      <p className="kp-ipucu" style={{ marginBottom: 12 }}>Tahtadaki tuş takımına yazınca her tahtayı süresiz açar. Yalnızca siz bilin; kalabalıkta yazmayın.</p>
      <div className="kp-yanyana" style={{ maxWidth: 460 }}>
        <label className="kp-alan"><span>{ayar.yonetici ? 'Yeni şifre' : 'Şifre'} (10–12 rakam)</span><input inputMode="numeric" type="password" autoComplete="new-password" value={s1} onChange={(e) => setS1(e.target.value)} /></label>
        <label className="kp-alan"><span>Tekrar</span><input inputMode="numeric" type="password" autoComplete="new-password" value={s2} onChange={(e) => setS2(e.target.value)} /></label>
      </div>
      <button type="button" className={'kp-btn' + (s1 && s2 ? ' kp-btn-birincil' : '')} onClick={kaydet}>Şifreyi kaydet</button>
    </Katman>)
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

export function Ayarlar({ ayar, kasa, kasaKaydet, schools = [], okul, dersSurumleri = [], say, kilitle, duzenDagit, duzenOzel }) {
  const okulAdi = (id) => ((schools.find((x) => x.id === id) || {}).ad || id)
  return (
    <div className="kp-ayar-sayfa">
      <h2 className="kp-bolum-bas">Tahtalar</h2>
      <Sureler ayar={ayar} say={say} />
      <KilitEkrani ayar={ayar} say={say} />
      <MasaustuDuzeni ayar={ayar} okul={okul} okulAdi={okulAdi(okul)} dagit={duzenDagit} ozel={duzenOzel} say={say} />
      <DersSaatleri ayar={ayar} okul={okul} okulAdi={okulAdi(okul)} surumler={dersSurumleri} say={say} />
      <h2 className="kp-bolum-bas">Güvenlik</h2>
        <YoneticiSifre ayar={ayar} say={say} />
        <Katman sinif="dolgu" ikon="anahtar" renk="turuncu" baslik="Anahtar yedeği" alt="Yeni cihaza aktarmak için indir ya da ekle">
          <p className="kp-ipucu" style={{ marginBottom: 12 }}>Panel anahtarı ve okul ana anahtarları. Yeni bir cihaza aktarmak için gerekir. <b>Şifresiz bir dosyadır:</b> güvenli bir yerde saklayın, kimseyle paylaşmayın.</p>
          <label className="kp-alan"><span>Panelin açık anahtarı (tahta kurulumunda kullanılır, gizli değildir)</span><input readOnly className="kp-mono" value={acikAnahtar(kasa.gizli)} onFocus={(e) => e.target.select()} /></label>
          <div className="kp-eylemler">
            <button type="button" className="kp-btn" onClick={() => indir('tahta-kilit-anahtar-yedegi.json', JSON.stringify(kasa))}><Ikon ad="indir" boy={18} />Yedeği indir</button>
            <label className="kp-btn kp-dosya-btn"><Ikon ad="yukle" boy={18} />Yedekten okul anahtarı ekle
              <input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) yedektenEkle(f, { kasa, kasaKaydet, ayar, say, okulAdi }) }} /></label>
          </div>
          <p className="kp-ipucu" style={{ marginTop: 8 }}>"Bu okulun ana anahtarı başka bir cihazda oluşturulmuş" uyarısı çıkarsa: o cihazdan yedeği indirip burada ekleyin. Bu cihazdaki anahtarlar silinmez.</p>
        </Katman>
        <Katman sinif="dolgu" ikon="kilit" baslik="Bu cihazı kilitle" alt="Panel anahtarının parolası yeniden sorulur">
          <p className="kp-ipucu" style={{ marginBottom: 12 }}>Kilitleyince bu cihaz parolayı unutur; bir dahaki girişte yeniden sorulur. Anahtar cihazda şifreli kalır.</p>
          <button type="button" className="kp-btn" onClick={kilitle}><Ikon ad="kilit" boy={18} />Panel anahtarını kilitle</button>
        </Katman>
      <Imza />
    </div>)
}
