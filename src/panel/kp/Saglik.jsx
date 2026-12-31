// Kilit-Pano: tahta sağlığı (v2.64). Tek tahta (ayrıntıda) ve okulun açık tahtaları. Yalnız istenince sorulur, Firestore kullanılmaz.
// Mehmet Karadeniz, 2026-2027
import { useEffect, useMemo, useRef, useState } from 'react'
import { acilisYazi, boyYazi, isiKarsilastir, kesintiler, okulOzeti, olayYazi, saglikYorum, sogutmaYorum } from '../../tahta/saglik.js'
import { saglikCoz, saglikFarki, saglikPaketle } from '../../tahta/saglikEsit.js'
import { saglikOku, saglikYaz } from '../../lib/firebase.js'
import { Bolum, onceYazi, tarih, useDiyalog } from './ortak.jsx'
import { Ikon } from '../Ikon.jsx'

// Kapalı gelen bölüm (v2.69): başlığında özeti yazar, dokununca açılır.
function Acilir({ baslik, ozet, tur = '', children }) {
  return <details className={'kp-saglik-bolum ' + tur}><summary><span><b>{baslik}</b><small>{ozet}</small></span><Ikon ad="asagi" boy={18} /></summary><div>{children}</div></details>
}
const Liste = ({ l }) => <ol>{l.map((o, i) => <li key={i}><small>{o.zaman}</small><b>{o.ad}</b>{o.alt && <span>{o.alt}</span>}</li>)}</ol>

export function SaglikSonuc({ v }) {
  const y = saglikYorum(v), bildirim = (v.olaylar || []).filter((o) => o && o.tur === 'bildirim').map(olayYazi).filter(Boolean), olay = (v.olaylar || []).map(olayYazi).filter(Boolean), acilis = Array.isArray(v.acilislar) ? v.acilislar.map(acilisYazi).filter(Boolean) : null, prog = v.prog || []
  const kotuKapanis = acilis ? acilis.filter((a) => a.tur === 'uyari').length : 0, sorun = y.satirlar.filter((s) => s.tur !== 'iyi')
  return (
    <div className="kp-saglik">
      {bildirim.length > 0 && <div className="kp-saglik-bildirim"><Ikon ad="acil" boy={18} /><span><b>Öğretmen bildirdi: tahta takıldı{bildirim.length > 1 && ' (' + bildirim.length + ' kez)'}</b><small>Son: {bildirim[0].zaman}. {bildirim[0].alt}</small></span></div>}
      <Acilir baslik="Ölçümler" tur={y.tur} ozet={sorun.length ? sorun.slice(0, 3).map((s) => s.ad).join(' · ') + (sorun.length > 3 ? ' · ' + (sorun.length - 3) + ' konu daha' : '') : y.satirlar.length + ' ölçümün hepsi iyi'}>
        <ul>{y.satirlar.map((s) => <li key={s.ad} className={s.tur}><i aria-hidden="true" /><span><b>{s.ad}</b>{s.alt && <small>{s.alt}</small>}</span></li>)}</ul></Acilir>
      <Acilir baslik="Son 7 günün takılmaları" tur={olay.length ? 'uyari' : ''} ozet={olay.length ? olay.length + ' kayıt · son: ' + olay[0].zaman : v.izleniyor ? 'Kayıt yok' : 'Günlük henüz başlamadı'}>{olay.length ? <Liste l={olay} /> : <p className="kp-soluk">Takılma, donma ya da aşırı ısınma olursa burada yazar.</p>}</Acilir>
      {acilis && <Acilir baslik="Açılış ve kapanışlar" tur={kotuKapanis ? 'uyari' : ''} ozet={acilis.length ? acilis.length + ' açılış' + (kotuKapanis ? ' · ' + kotuKapanis + ' kez düzgün kapanmadı' : '') : 'Kayıt yok'}><Liste l={acilis} /></Acilir>}
      {!!prog.length && <Acilir baslik="Bellekte en çok yer tutanlar" ozet={'En çok ' + prog[0].ad + ' · ' + boyYazi(prog[0].mb || 0)}>
        <table className="kp-tablo sabit"><tbody>{prog.slice(0, 6).map((p) => <tr key={p.ad}><th scope="row">{p.ad}</th><td>{boyYazi(p.mb || 0)}</td><td>%{p.cpu || 0} işlemci</td></tr>)}</tbody></table></Acilir>}
    </div>)
}

// Son ölçüm ve soğutma testi bu cihazda saklanır (v2.70.1): ayrıntıdan çıkılsa da iş sürer, dönünce sonuç durur.
// v2.85.1: öteki cihazlarla da paylaşılır (useSaglikEsit).
const KAYIT = {}, dinleyen = new Set()
const kayitOku = (k) => { if (!KAYIT[k]) { let x = null; try { x = JSON.parse(localStorage.getItem('kp-saglik:' + k)) } catch (e) {} KAYIT[k] = x && x.v && Number.isFinite(x.zaman) ? { v: x.v, zaman: x.zaman } : {} } return KAYIT[k] }
const kayitYaz = (k, ek) => { KAYIT[k] = { ...kayitOku(k), ...ek }; if (ek.v) try { localStorage.setItem('kp-saglik:' + k, JSON.stringify({ v: ek.v, zaman: ek.zaman })) } catch (e) {} dinleyen.forEach((f) => f()) }
const OKULU = {}   // kimlik -> okul: ölçüm bitince hangi okulun belgesine yazılacağı
const paylas = (okul, l) => { const p = saglikPaketle(l); return Object.keys(p).length ? saglikYaz(okul, p).catch(() => {}) : null }
// Olcum yazar ve öteki cihazlara gönderir
const olcumYaz = (k, ek) => { kayitYaz(k, ek); if (ek.v && OKULU[k]) paylas(OKULU[k], { [k]: { v: ek.v, zaman: ek.zaman } }) }
async function esitle(okul, idler) {
  const uzak = saglikCoz(await saglikOku(okul)), yerel = {}, benim = {}
  idler.forEach((k) => { yerel[k] = kayitOku(k); if (uzak[k]) benim[k] = uzak[k] })
  const { al, ver } = saglikFarki(yerel, benim)
  Object.entries(al).forEach(([k, x]) => kayitYaz(k, x))
  await paylas(okul, ver)
}
// Okul açılınca ve 2 dakikadan uzun aradan sonra pencereye dönünce bir kez okunur.
export function useSaglikEsit(okul, kimlikler) {
  const idler = kimlikler.flatMap((k) => [k, k + ':sogutma']), anahtar = idler.join('|')
  useEffect(() => {
    if (!okul || !idler.length) return
    idler.forEach((k) => { OKULU[k] = okul })
    let son = 0
    const f = () => { if (document.hidden || Date.now() - son < 120000) return; son = Date.now(); esitle(okul, idler).catch(() => { son = 0 }) }
    const z = setTimeout(f, 1500)   // tahta listeleri art arda gelir; tek okuma olsun
    window.addEventListener('focus', f); document.addEventListener('visibilitychange', f)
    return () => { clearTimeout(z); window.removeEventListener('focus', f); document.removeEventListener('visibilitychange', f) }
  }, [okul, anahtar])
}
async function kayitliIs(k, f) {
  if (kayitOku(k).surer) return
  kayitYaz(k, { surer: true }); let v = null
  try { v = await f() } finally { olcumYaz(k, v ? { v, zaman: Date.now(), surer: false } : { surer: false }) }
}
function useKayit(k) {
  const [, ciz] = useState(0)
  useEffect(() => { const f = () => ciz((n) => n + 1); dinleyen.add(f); return () => { dinleyen.delete(f) } }, [])
  return kayitOku(k)
}
const zamanYazi = (z) => (Date.now() - z < 86400000 ? onceYazi(z) : tarih(z))

// Sekmedeki nokta: son ölçümde sorun varsa rengi
export function useSaglikNokta(kimlik) { const { v } = useKayit(kimlik), t = v && saglikYorum(v).tur; return t && t !== 'iyi' ? t : null }

// Karedeki yuvarlak için bu cihazdaki son ölçüm: { tur, zaman } ya da null
export function useSonOlcum(kimlik) { const { v, zaman } = useKayit(kimlik); return useMemo(() => (v ? { tur: saglikYorum(v).tur, zaman } : null), [v, zaman]) }

// getir: ölçümü ister, veri ya da null döner (hatayı kendisi bildirir). sebep: neden istenemez.
// uyarilar: üstteki kırmızı uyarının bu tahtaya ait satırları; ölçüm yokken karedeki üçgenin nedeni burada yazar.
export function SaglikBolum({ uyarilar = [], kimlik, getir, sebep, ad, sogut, sogutSebep }) {
  const dlg = useDiyalog(), { v: sg, surer: sgSurer, zaman: sgZaman } = useKayit(kimlik + ':sogutma')
  const sogutBas = async () => {
    if (!(await dlg.onay({ baslik: ad + ': soğutma testi yapılsın mı?', tamam: 'Testi başlat', metin: 'İşlemci 14 saniye tam yükte çalışır, tahta o sırada ağırlaşır. Ders yokken yapın. Sıcaklık 90° olursa test kendini durdurur.' }))) return
    kayitliIs(kimlik + ':sogutma', sogut)
  }
  const sy = sg && sogutmaYorum(sg)
  const { v, surer, zaman } = useKayit(kimlik)
  const bak = () => kayitliIs(kimlik, getir)
  const y = v && saglikYorum(v), bildirildi = v && (v.olaylar || []).some((o) => o && o.tur === 'bildirim')
  const sorunlar = y ? y.satirlar.filter((s) => s.tur !== 'iyi' && s.ad !== y.baslik && !/^Öğretmen/.test(s.ad)).map((s) => s.ad) : []
  return (
    <Bolum sekme="durum" baslik="Sağlık"><div className="kp-yuzey kp-saglik-kutu">
      {!v && uyarilar.map((o) => <div key={o.gor} className="kp-saglik"><div className="kp-saglik-bildirim"><Ikon ad="acil" boy={18} /><span><b>{o.gor === o.id ? 'Tahta takıldı bildirimi' : 'Sık sık düzgün kapanmıyor'}</b><small>{o.u.alt}. Son: {o.u.zaman}</small></span></div></div>)}
      {/* Son ölçümün renkli özeti (v2.80): ayrıntı dokununca açılır */}
      {y && <details className={'kp-saglik-uyari ' + y.tur}>
        <summary><Ikon ad={y.tur === 'iyi' ? 'onay' : 'acil'} boy={22} /><span><b>{y.baslik}</b><small>{[bildirildi && 'Öğretmen takılma bildirdi', ...sorunlar.slice(0, bildirildi ? 1 : 2), sorunlar.length > (bildirildi ? 1 : 2) && sorunlar.length - (bildirildi ? 1 : 2) + ' konu daha'].filter(Boolean).join(' · ') || 'Ayrıntı için dokunun'}</small><small>{zamanYazi(zaman)} ölçüldü</small></span><Ikon ad="asagi" boy={18} /></summary>
        <SaglikSonuc v={v} />
      </details>}
      <div className="kp-saglik-ust">
        <button type="button" className="kp-btn kp-btn-birincil" disabled={surer || !!sebep} onClick={bak}>{surer ? <><i className="kp-don" aria-hidden="true" />Ölçülüyor, 15 sn kadar…</> : <><Ikon ad="yenile" boy={17} />{v ? 'Yeniden kontrol et' : 'Şimdi kontrol et'}</>}</button>
        {!v && !sebep && <small className="kp-soluk">Bellek, disk, sıcaklık, internet ve son 7 günün takılmaları.</small>}
        {sebep && <small className="kp-soluk">{sebep}</small>}
      </div>
      <div className="kp-saglik kp-sogutma">
        <button type="button" className="kp-btn" disabled={sgSurer || surer || !!sogutSebep} onClick={sogutBas}>{sgSurer ? <><i className="kp-don" aria-hidden="true" />Test sürüyor, 25 sn kadar…</> : 'Soğutma testi…'}</button>
        <small className="kp-soluk">{sgSurer ? 'Bu sayfadan çıkabilirsiniz, sonuç burada durur. Paneli kapatmayın.' : sogutSebep || 'Macun, fan ya da toz şüphesi için. Ders yokken yapın.'}</small>
        {sy && <ul><li className={sy.tur}><i aria-hidden="true" /><span><b>{sy.baslik}</b><small>{zamanYazi(sgZaman)}. {sy.alt}</small></span></li></ul>}
      </div>
    </div></Bolum>)
}

// tahtalar: [{ id, ad, kat, sebep, getir }]. Aynı anda 4 tahta ölçülür; sorunlular üstte.
export function TopluSaglik({ tahtalar, kapat }) {
  const [s, setS] = useState({}), kutu = useRef(null), sorulan = tahtalar.filter((t) => !t.sebep)
  useEffect(() => {
    let bitti = false
    const k = sorulan.slice(), isci = async () => { while (k.length && !bitti) { const t = k.shift(), v = await t.getir().catch(() => null); if (v) olcumYaz(t.id, { v, zaman: Date.now() }); if (!bitti) setS((x) => ({ ...x, [t.id]: v || 'yok' })) } }
    for (let i = 0; i < 4; i++) isci()
    const once = document.activeElement; if (kutu.current) kutu.current.querySelector('button').focus()
    return () => { bitti = true; if (once && once.isConnected) once.focus() }
  }, [])
  const SIRA = { kotu: 0, uyari: 1, bekliyor: 2, iyi: 3, yok: 4 }
  const sicak = isiKarsilastir(Object.entries(s).filter(([, v]) => v !== 'yok').map(([id, v]) => ({ id, v })))
  const l = tahtalar.map((t) => { const v = s[t.id], y = v && v !== 'yok' ? saglikYorum(v) : null, isi = sicak[t.id]; return { t, v, isi, tur: y ? (isi && y.tur === 'iyi' ? 'uyari' : y.tur) : t.sebep || v === 'yok' ? 'yok' : 'bekliyor', yazi: y ? (isi && y.tur === 'iyi' ? 'Ötekilerden ' + isi.fark + '° sıcak' : y.baslik) : t.sebep || (v === 'yok' ? 'Yanıt vermedi' : 'Ölçülüyor…') } }).sort((a, b) => SIRA[a.tur] - SIRA[b.tur])
  const biten = Object.keys(s).length
  // Kapalı tahtanın bu cihazda duran, 7 günden yeni sonucu da özete girer
  const olculen = tahtalar.map((t) => { const y = s[t.id], e = kayitOku(t.id); return { id: t.id, ad: t.ad, v: y && y !== 'yok' ? y : e.v && Date.now() - e.zaman < 7 * 86400000 ? e.v : null } }), ozet = okulOzeti(olculen), kesinti = kesintiler(olculen.map((o) => o.v))
  return (
    <div className="kp-ortu" onMouseDown={(e) => { if (e.target === e.currentTarget) kapat() }} onKeyDown={(e) => { if (e.key === 'Escape') kapat() }}>
      <div className="kp-dlg kp-diger" role="dialog" aria-modal="true" aria-labelledby="kp-saglik-baslik" ref={kutu}>
        <div className="kp-diger-bas"><h2 id="kp-saglik-baslik">Tahtaların sağlığı</h2><button type="button" className="kp-ikonbtn" aria-label="Kapat" onClick={kapat}><Ikon ad="kapat" boy={20} /></button></div>
        <p className="kp-soluk" role="status">{!sorulan.length ? 'Şu an açık ve güncel tahta yok.' : biten < sorulan.length ? biten + ' / ' + sorulan.length + ' tahta ölçüldü…' : sorulan.length + ' açık tahta ölçüldü.'}</p>
        {biten >= sorulan.length && !!ozet.length && <div className="kp-okul-ozet"><h3>Bu haftanın en sorunlu tahtaları</h3><ol>{ozet.map((o) => <li key={o.id}><b>{o.ad}</b><span>{o.neden}</span></li>)}</ol></div>}
        {biten >= sorulan.length && !!kesinti.length && <p className="kp-ipucu">Elektrik kesintisi ya da şalter olabilir: {kesinti.slice(0, 3).map((k) => k.zaman + ' (' + k.sayi + ' tahta birlikte kapandı)').join(', ')}. Bu kapanmalar tahta arızası sayılmadı.</p>}
        {l.map(({ t, v, isi, tur, yazi }) => (
          <details key={t.id} className={'kp-saglik-tahta ' + tur}>
            <summary><i aria-hidden="true" /><b>{t.ad}{t.kat && <small> {t.kat}</small>}</b><span>{yazi}</span></summary>
            {isi && <p className="kp-ipucu">Boştayken {isi.isi}°, aynı işlemcili tahtalarda olağan {isi.orta}°. Soğutma testi yapın.</p>}
            {v && v !== 'yok' && <SaglikSonuc v={v} />}
          </details>))}
      </div>
    </div>)
}
