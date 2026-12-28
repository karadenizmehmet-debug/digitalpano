import { useState } from 'react'
import { Katman, useDiyalog } from './kp/ortak.jsx'
import { Ikon } from './Ikon.jsx'
import { sonOkulYaz } from './kp/yardim.js'
import { CFG_ID, createSchool, removeSchool, schoolUrl, setSchoolPath } from '../lib/firebase.js'
import { adresSahibi, slugify, validSlug } from '../lib/okul.js'

const kisa = (u) => u.replace(/^https?:\/\//, '')
const copyText = async (t, say) => { try { await navigator.clipboard.writeText(t); say('Adres kopyalandı ✓') } catch (e) { say('Adres: ' + t) } }

// Yalnızca yönetici: okul ekle / aç / adresini değiştir / sil. Yeni okul seçilen okulun ayarlarını kopyalar, yalnızca adı değişir.
export function SchoolsEditor({ schools, say }) {
  const dlg = useDiyalog()
  const [ad, setAd] = useState(''), [yol, setYol] = useState(''), [elle, setElle] = useState(false)
  const [src, setSrc] = useState(CFG_ID), [busy, setBusy] = useState(false)
  const y = elle ? yol : slugify(ad)
  const used = !!adresSahibi(schools, y)
  const okY = validSlug(y) && !used
  const add = async () => {
    setBusy(true); say('Okul hazırlanıyor… (görseller kopyalanıyor)')
    try { await createSchool(y, ad.trim(), src); say('Okul eklendi ✓ ' + schoolUrl(y)); setAd(''); setYol(''); setElle(false) }
    catch (e) { say('Eklenemedi: ' + (e.code || e.message)) }
    setBusy(false)
  }
  const del = async (s) => {
    if (!(await dlg.onay({ baslik: '"' + s.ad + '" silinsin mi?', metin: 'Bu okulun bütün pano ayarları silinir ve geri alınamaz. Okulda açık olan pano boş kalır, bu okula ekli tahtalar listede görünmez.', tamam: 'Devam', tehlike: true }))) return
    const yaz = await dlg.form({ baslik: 'Silmeyi onaylayın', metin: s.ad, tamam: 'Okulu sil', tehlike: true, alanlar: [{ ad: 'd', tur: 'metin', etiket: 'Onaylamak için sil yazın', zorunlu: true }],
      dogrula: (v) => (/^s[iıİI]l$/i.test(v.d.trim()) ? '' : 'Silmek için kutuya sil yazın.') })
    if (!yaz) return
    const acik = s.id === CFG_ID   // silinince App kimliği yeniden arar; önceden bakılır
    try { await removeSchool(s.id); if (acik) { location.href = schoolUrl('') + '#/panel'; return } say('Okul silindi ✓') } catch (e) { say('Silinemedi: ' + (e.code || e.message)) }
  }
  // Yalnız adres değişir; okulun ayarları, yetkileri ve tahtaları aynı kalır, eski adres kapanır.
  const adresDegistir = async (s) => {
    const r = await dlg.form({ baslik: 'Adresi değiştir', metin: s.ad, tamam: 'Kaydet',
      alanlar: [{ ad: 'd', tur: 'metin', etiket: kisa(schoolUrl('')), deger: s.yol, max: 40, zorunlu: true, ipucu: 'Küçük harf, rakam ve tire. Türkçe harf ve boşluk kendiliğinden düzeltilir. Eski adres kapanır; onu açan ekran varsa yeni adresi açın.' }],
      dogrula: (v) => { const a = slugify(v.d), k = adresSahibi(schools, a, s.id); return !validSlug(a) ? 'Bu adres kullanılamaz, başka bir ad yazın.' : k ? 'Bu adresi ' + k.ad + ' kullanıyor.' : '' } })
    const a = r && slugify(r.d)
    if (!a || a === s.yol) return
    try {
      await setSchoolPath(s.id, a)
      if (s.id === CFG_ID) history.replaceState(null, '', schoolUrl(a) + location.hash)
      say('Adres değişti ✓ ' + kisa(schoolUrl(a)))
    } catch (e) { say('Adres kaydedilemedi: ' + (e.code || e.message)) }
  }
  return (
    <div className="p-body">
      {schools.map((s) => {
        const u = schoolUrl(s.yol)
        return (
          <div key={s.id} className="p-card p-pad p-okc">
            <b>{s.ad}{s.id === CFG_ID ? ' · şu an açık' : ''}</b>
            <small>{kisa(u)}</small>
            <div className="p-btns">
              <a className="p-btn" href={u} target="_blank" rel="noopener">Pano</a>
              {s.id !== CFG_ID && <a className="p-btn" href={u + '#/panel'} onClick={() => sonOkulYaz(s.id)}>Paneline geç</a>}
              <button onClick={() => copyText(u, say)}>Adresi kopyala</button>
              {s.id !== 'pano' && <button onClick={() => adresDegistir(s)}>Adresi değiştir</button>}
              {s.id !== 'pano' && <button className="p-danger" onClick={() => del(s)}>Sil</button>}
            </div>
          </div>)
      })}
      <div className="p-katmanlar"><Katman ikon="arti" renk="yesil" baslik="Yeni okul ekle" alt="Bu okulun ayarlarını kopyalayabilir">
        <div className="p-fld"><label>Okul adı</label><input value={ad} onChange={(e) => setAd(e.target.value)} placeholder="ör. Karahüyük Ali Akkanat Ortaokulu" /></div>
        <div className="p-fld"><label>Adres</label>
          <input value={y} onChange={(e) => { setElle(true); setYol(e.target.value.toLowerCase()) }} placeholder="ör. karahuyuk" />
          <small>{y ? kisa(schoolUrl(y)) : 'Okul adından otomatik oluşur; kısaltabilirsiniz.'}{y && !validSlug(y) ? ' · yalnızca küçük harf, rakam ve tire' : ''}{y && used ? ' · bu adres kullanılıyor' : ''}</small>
        </div>
        <div className="p-fld"><label>Ayarlar</label>
          <select value={src} onChange={(e) => setSrc(e.target.value)}>
            {schools.map((s) => <option key={s.id} value={s.id}>Kopyala: {s.ad}</option>)}
            <option value="">Boş başla</option>
          </select>
          <small>Tasarım, modüller ve görseller gelir. Logo gelmez, Genel'den yükleyin. Acil duyuru kapalı gelir.</small>
        </div>
        <div className="p-btns"><button className="p-pri" disabled={busy || !ad.trim() || !okY} onClick={add}>{busy ? 'Ekleniyor…' : 'Okulu ekle'}</button></div>
      </Katman></div>
    </div>
  )
}
