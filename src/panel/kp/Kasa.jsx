// Kilit-Pano: panel anahtarı kasası. Mehmet Karadeniz, 2026-2027
// Anahtar kasası: bu cihazda parolayla şifreli { gizli, ana: { okul: anaAnahtar } }
// Panelin açık anahtarı ayarlarda tutulur: ikinci bir cihazda farklı anahtar oluşturulmasın, yanlış yedek aktarılmasın.
import { useEffect, useState } from 'react'
import { tahtaAyarIslem } from '../../lib/firebase.js'
import { kasaAc, kasaKilitle, gizliGecerli } from '../../tahta/kasa.js'
import { kasaCoz, acikAnahtar } from '../../tahta/onay.js'
import { anahtarUret } from '../../tahta/imza.js'
import { KASA, hatirlaOku, hatirlaYaz, kasaOku, indir } from './yardim.js'
import { useDiyalog } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'

export function Kasa({ onAc, say, ayar }) {
  const dlg = useDiyalog()
  const [var_, setVar] = useState(!!kasaOku())
  const [p1, setP1] = useState(''), [p2, setP2] = useState(''), [dosya, setDosya] = useState(''), [dosyaAd, setDosyaAd] = useState('')
  const [yeni, setYeni] = useState(false), [hatirla, setHatirla] = useState(true), [acilisDeneme, setAcilisDeneme] = useState(() => !!(hatirlaOku() && kasaOku()))
  const acildi = (k, p) => { hatirlaYaz(hatirla ? p : ''); onAc(k, p) }
  // Hatırlanan parolayla kendiliğinden aç
  useEffect(() => {
    const p = hatirlaOku()
    if (!p || !kasaOku()) return
    kasaAc(kasaOku(), p).then((m) => onAc(kasaCoz(m), p), () => { hatirlaYaz(''); setAcilisDeneme(false) })
  }, [])
  const hatirlaKutu = <label className="kp-onay"><input type="checkbox" checked={hatirla} onChange={(e) => setHatirla(e.target.checked)} /> Beni hatırla (bu cihazda parola bir daha sorulmaz)</label>
  const parolaUygun = () => { if (p1.length < 6 || p1 !== p2) { say('Parola en az 6 karakter olmalı ve iki kez aynı yazılmalı.'); return false } return true }
  const olustur = async () => {
    if (!parolaUygun()) return
    if (ayar.panelAcik) return say('Bu panelin anahtarı daha önce başka bir cihazda oluşturulmuş. O cihazdan "Anahtar yedeği"ni indirip burada "Yedekten aktar" ile yükleyin.')
    if (!(await dlg.onay({ baslik: 'Yeni panel anahtarı', metin: 'Yeni panel anahtarı oluşturulacak ve hemen bir yedek dosyası inecek. Yedeği güvenli bir yerde saklayın: kaybolursa tahtalara komut gönderemezsiniz.', tamam: 'Oluştur ve indir' }))) return
    try {
      const k = { gizli: anahtarUret().gizli, ana: {} }
      await tahtaAyarIslem((a) => { if (a.panelAcik) throw new Error('Bu arada başka bir cihazda anahtar oluşturulmuş.'); return { ...a, panelAcik: acikAnahtar(k.gizli) } })
      localStorage.setItem(KASA, await kasaKilitle(JSON.stringify(k), p1))
      indir('tahta-kilit-anahtar-yedegi.json', JSON.stringify(k))
      setVar(true); acildi(k, p1)
    } catch (e) { say('Oluşturulamadı: ' + (e.code || e.message)) }
  }
  const ac = async () => { try { acildi(kasaCoz(await kasaAc(kasaOku(), p1)), p1) } catch (e) { say(e.message === 'parola' ? 'Parola yanlış.' : 'Kasa okunamadı.') } }
  const kur = async () => {
    let k
    try { k = kasaCoz(dosya) } catch (e) { return say('Dosya okunamadı.') }
    if (!gizliGecerli(k.gizli)) return say('Bu dosya panel.gizli ya da anahtar yedeği değil.')
    if (ayar.panelAcik && ayar.panelAcik !== acikAnahtar(k.gizli)) return say('Bu yedek bu panelin anahtarı değil. Doğru yedek dosyasını seçin.')
    if (!parolaUygun()) return
    try {
      if (!ayar.panelAcik) await tahtaAyarIslem((a) => (a.panelAcik ? a : { ...a, panelAcik: acikAnahtar(k.gizli) }))
      localStorage.setItem(KASA, await kasaKilitle(JSON.stringify(k), p1)); setVar(true); acildi(k, p1)
    } catch (e) { say('Kaydedilemedi: ' + (e.code || e.message)) }
  }
  const sil = async () => {
    if (!(await dlg.onay({ baslik: 'Anahtar bu cihazdan silinsin mi?', metin: 'Yedeğiniz yoksa tahtalara bir daha komut gönderemezsiniz.', tamam: 'Bu cihazdan sil', tehlike: true }))) return
    localStorage.removeItem(KASA); hatirlaYaz(''); setVar(false)
  }
  if (acilisDeneme) return <div className="kp-bekle">Panel anahtarı açılıyor…</div>
  if (var_) return (
    <div className="kp-kasa">
      <span className="kp-kutu-ik" style={{ width: 48, height: 48, marginBottom: 12, background: 'var(--lac)', color: '#fff' }}><Ikon ad="anahtar" boy={24} /></span>
      <h1>Panel anahtarı</h1>
      <p className="kp-ipucu">Tahtalara komut göndermek için bu cihazdaki anahtarı parolanızla açın.</p>
      <label className="kp-alan"><span>Parola</span><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ac()} autoFocus /></label>
      {hatirlaKutu}
      <div className="kp-eylemler" style={{ marginTop: 16 }}><button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={ac}>Aç</button></div>
      <button type="button" className="kp-btn kp-btn-sade kp-btn-kirmizi" style={{ marginTop: 12 }} onClick={sil}>Anahtarı bu cihazdan sil</button>
    </div>)
  const ilk = !ayar.panelAcik
  return (
    <div className="kp-kasa">
      <span className="kp-kutu-ik" style={{ width: 48, height: 48, marginBottom: 12, background: 'var(--lac)', color: '#fff' }}><Ikon ad="anahtar" boy={24} /></span>
      <h1>Panel anahtarı</h1>
      <p className="kp-ipucu">Bu cihazda henüz anahtar yok.</p>
      <div className="kp-seg" role="group" aria-label="Anahtar kaynağı">
        <button type="button" aria-pressed={!yeni} onClick={() => setYeni(false)}>Yedekten aktar</button>
        <button type="button" aria-pressed={yeni} onClick={() => setYeni(true)}>Yeni anahtar oluştur</button>
      </div>
      {yeni
        ? <p className="kp-ipucu">{ilk ? 'İlk kurulum: anahtar bu cihazda oluşturulur, bir yedek dosyası iner. Diğer cihazlarınıza bu yedekle aktarırsınız.' : 'Bu panelin anahtarı zaten var. Yeni anahtar oluşturmak yerine "Yedekten aktar"ı kullanın.'}</p>
        : <>
          <p className="kp-ipucu">Panelden indirdiğiniz <b>anahtar yedeğini</b> (ya da <b>panel.gizli</b>) seçin. Anahtar bu cihazda parolayla şifreli durur, internete gönderilmez.</p>
          <div className="kp-alan"><span>Yedek dosyası</span>
            <label className="kp-dosya"><input type="file" onChange={(e) => { const f = e.target.files[0]; if (f) { setDosyaAd(f.name); f.text().then(setDosya) } }} />
              <span className="kp-btn"><Ikon ad="yukle" boy={18} />Dosya seç</span><span>{dosyaAd || 'Dosya seçilmedi'}</span></label></div>
        </>}
      <label className="kp-alan"><span>Bu cihaz için parola</span><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} /><small>En az 6 karakter.</small></label>
      <label className="kp-alan"><span>Parola (tekrar)</span><input type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></label>
      {hatirlaKutu}
      <div className="kp-eylemler" style={{ marginTop: 16 }}>{yeni
        ? <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" disabled={!ilk} onClick={olustur}>Oluştur, yedeği indir</button>
        : <button type="button" className="kp-btn kp-btn-birincil kp-btn-buyuk" onClick={kur}>Kaydet ve aç</button>}</div>
    </div>)
}
