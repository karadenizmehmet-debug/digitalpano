import { useState } from 'react'
import { Katman, useDiyalog } from './kp/ortak.jsx'
import { Ikon } from './Ikon.jsx'
import { removeUser, setUserSchools, setUserStatus, setUserYetki, yetkiAlanlari } from '../lib/firebase.js'
import { userSchools } from '../lib/okul.js'
import { MENULER, TAHTA_IZINLERI, hepsi, panoKapali, sadelestir, seviye, tahtaIzinDegis, tahtaIzinOzeti, tahtaIzinTemiz, yetkiOzeti } from '../lib/yetki.js'

const ETK = { bekliyor: 'Onay bekliyor', onayli: 'Onaylı', red: 'Reddedildi' }
const SIRA = { bekliyor: 0, onayli: 1, red: 2 }
const tarih = (t) => (t ? new Date(t).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '')

const SEVIYE = [['yok', 'Gizli'], ['gor', 'Görür'], ['yaz', 'Değiştirir']]
// Menü menü yetki: gizli, yalnız görür ya da değiştirir
function YetkiSec({ yetki, set }) {
  return (
    <div className="p-yetki">
      <div className="p-chips"><button onClick={() => set(null)}>Hepsini değiştirsin</button><button onClick={() => set(hepsi('gor'))}>Hepsini görsün</button><button onClick={() => set(hepsi('yok'))}>Hepsini gizle</button></div>
      {MENULER.map(([k, ad]) => (
        <div key={k} className="p-yetki-satir" role="group" aria-label={ad}><span>{ad}</span>
          <div className="kp-seg">{SEVIYE.map(([s, l]) => <button key={s} type="button" data-s={s} aria-pressed={seviye(yetki, k) === s} onClick={() => set({ ...(yetki || hepsi('yaz')), [k]: s })}>{l}</button>)}</div></div>))}
      <small>Yedek menüsünü değiştirebilen kişi yedek yükleyerek bütün ayarları değiştirebilir. Kullanıcılar ve Okullar yalnız yöneticidedir.</small>
    </div>)
}

// Tahta yetkileri (v2.86): tek tek açılır; tahta da izni kendisi denetler.
function TahtaSec({ izin, set }) {
  return (
    <div className="p-yetki">
      <div className="p-chips"><button onClick={() => set(tahtaIzinTemiz(['kilitle', 'ac']))}>Yalnız kilitle ve aç</button><button onClick={() => set(TAHTA_IZINLERI.map((x) => x[0]))}>Hepsi</button><button onClick={() => set([])}>Hiçbiri</button></div>
      {TAHTA_IZINLERI.map(([k, ad, alt]) => (
        <div key={k} className="p-yetki-satir" role="group" aria-label={ad}><span>{ad}{alt && <small className="p-izin-alt">{alt}</small>}</span>
          <div className="kp-seg">{[[false, 'Hayır'], [true, 'Evet']].map(([v, l]) => <button key={l} type="button" data-s={v ? 'yaz' : 'yok'} aria-pressed={izin.includes(k) === v} onClick={() => set(tahtaIzinDegis(izin, k, v))}>{l}</button>)}</div></div>))}
      <small>Yalnız seçili okullardaki kilitli tahtalar. Tahtada 1.0.75 ya da sonrası kurulu olmalı. Güncelleme, tahta ayarları, öğretmenler, USB, uzaktan ekran ve dosya yalnız yöneticidedir.</small>
    </div>)
}

// Tek kullanıcı kartı: okul seçimi + menü yetkileri + kararlar
function UserCard({ u, schools, cur, say }) {
  const dlg = useDiyalog()
  const start = u.durum === 'onayli' ? userSchools(u) : [cur]
  const [sel, setSel] = useState(start)
  const [yetki, setYetki] = useState(u.yetki || null)
  const eskiIzin = (u.tahtaYetki && u.tahtaYetki.izinler) || [], [izin, setIzin] = useState(eskiIzin), [mesgul, setMesgul] = useState(false)
  const iDegisti = JSON.stringify(izin) !== JSON.stringify(eskiIzin)
  const bos = panoKapali(yetki) && !izin.length
  const yDegisti = u.durum === 'onayli' && JSON.stringify(sadelestir(yetki)) !== JSON.stringify(sadelestir(u.yetki))
  // Tahta yetkisi yazılırken aynı yazmada öteki alanlar da değişir. İmza kodu yalnız gerekince iner.
  const tahtaKaydet = async (yeni, okullar, alanlar) => {
    const m = await import('./kp/yetkiliYaz.js')
    return yeni.length ? m.tahtaYetkiVer({ u, okullar, izinler: yeni, dlg, alanlar }) : (await m.tahtaYetkiKaldir({ u, alanlar }), true)
  }
  const tahtaAct = async (yeni, okullar, alanlar) => {
    setMesgul(true)
    try { if (await tahtaKaydet(yeni, okullar, alanlar)) say('Kaydedildi ✓') } catch (e) { say('Olmadı: ' + (e.code || e.message)) }
    setMesgul(false)
  }
  const onayla = () => (izin.length ? tahtaAct(izin, sel, { durum: 'onayli', karar: Date.now(), okullar: sel, ...yetkiAlanlari(yetki) }) : act(setUserStatus(u.uid, 'onayli', { okullar: sel, ...yetkiAlanlari(yetki) })))
  const act = (p) => p.then(() => say('Kaydedildi ✓')).catch((e) => say('Olmadı: ' + (e.code || e.message)))
  const tog = (id) => setSel(sel.indexOf(id) >= 0 ? sel.filter((x) => x !== id) : sel.concat(id))
  const changed = u.durum === 'onayli' && JSON.stringify(sel.slice().sort()) !== JSON.stringify(userSchools(u).slice().sort())
  const name = (id) => (schools.find((s) => s.id === id) || { ad: id }).ad
  return (
    <div className="p-card p-pad p-usr">
      <div className="p-usrh">
        {u.foto ? <img src={u.foto} alt="" referrerPolicy="no-referrer" /> : <i>{String(u.ad || u.eposta || '?').trim().split(/[\s@.]+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr')}</i>}
        <span><b>{u.ad || 'Adsız'}</b><small>{u.eposta}</small><small>{ETK[u.durum] || u.durum} · {tarih(u.karar || u.zaman)}</small></span>
      </div>
      {u.durum !== 'red' && (
        <div className="p-fld"><label>{u.durum === 'onayli' ? 'Düzenleyebildiği okullar' : 'Hangi okulu düzenleyecek?'}</label>
          <div className="p-chips">{schools.map((s) => <button key={s.id} className={sel.indexOf(s.id) >= 0 ? 'p-on' : ''} onClick={() => tog(s.id)}>{sel.indexOf(s.id) >= 0 ? '✓ ' : ''}{s.ad}</button>)}</div>
        </div>)}
      {u.durum !== 'red' && <div className="p-katmanlar"><Katman ikon="kisiler" renk="mor" baslik="Pano yetkileri" alt={yetkiOzeti(yetki) + (yDegisti ? ' · kaydedilmedi' : '')}><YetkiSec yetki={yetki} set={setYetki} /></Katman>
        <Katman ikon="tahta" renk="yesil" baslik="Tahta yetkileri" alt={tahtaIzinOzeti(izin) + (iDegisti && u.durum === 'onayli' ? ' · kaydedilmedi' : '')}><TahtaSec izin={izin} set={setIzin} /></Katman></div>}
      {u.durum === 'red' && u.okullar && <small>Önceki okullar: {u.okullar.map(name).join(', ')}</small>}
      <div className="p-btns">
        {u.durum === 'bekliyor' && <button className="p-pri" disabled={!sel.length || bos || mesgul} onClick={onayla}>Onayla</button>}
        {u.durum === 'bekliyor' && <button className="p-danger" onClick={() => act(setUserStatus(u.uid, 'red'))}>Reddet</button>}
        {u.durum === 'onayli' && changed && <button className="p-pri" disabled={!sel.length || mesgul} onClick={() => (eskiIzin.length ? tahtaAct(eskiIzin, sel, { okullar: sel }) : act(setUserSchools(u.uid, sel)))}>Okulları kaydet</button>}
        {yDegisti && <button className="p-pri" disabled={bos} onClick={() => act(setUserYetki(u.uid, yetki))}>{iDegisti ? 'Pano yetkilerini kaydet' : 'Yetkileri kaydet'}</button>}
        {u.durum === 'onayli' && iDegisti && <button className="p-pri" disabled={bos || mesgul} onClick={() => tahtaAct(izin, userSchools(u), {})}>{mesgul ? 'Kaydediliyor…' : 'Tahta yetkilerini kaydet'}</button>}
        {u.durum === 'onayli' && <button className="p-danger" onClick={async () => { if (await dlg.onay({ baslik: (u.ad || u.eposta) + ' artık paneli düzenleyemesin mi?', tamam: 'Yetkiyi kaldır', tehlike: true })) (u.tahtaYetki ? tahtaAct([], [], { durum: 'red', karar: Date.now() }) : act(setUserStatus(u.uid, 'red'))) }}>Yetkiyi kaldır</button>}
        {u.durum === 'red' && <button className="p-pri" onClick={() => act(setUserStatus(u.uid, 'onayli', { okullar: u.okullar && u.okullar.length ? u.okullar : [cur] }))}>Yeniden onayla</button>}
        {u.durum === 'red' && <button onClick={async () => { if (await dlg.onay({ baslik: 'Kayıt silinsin mi?', metin: 'Kişi tekrar giriş yaparsa yeni başvuru oluşur.', tamam: 'Sil', tehlike: true })) act(removeUser(u.uid)) }}>Sil</button>}
      </div>
    </div>
  )
}

// Yalnızca yönetici görür. Liste Panel'de canlı dinlenir (bekleyen sayısı ayar kutucuğunda da görünsün diye).
export function UsersEditor({ list, schools, cur, say }) {
  if (!list) return <div className="p-body"><p>Yükleniyor…</p></div>
  const s = list.slice().sort((a, b) => (SIRA[a.durum] ?? 3) - (SIRA[b.durum] ?? 3) || (b.zaman || 0) - (a.zaman || 0))
  return (
    <div className="p-body">
      <p className="p-hint">Google ile giriş yapan burada görünür. Okulunu seçip onaylayın; yetkisi yalnız o okulda geçer. Panoda neyi değiştireceğini Pano yetkileri'nden, tahtalarda ne yapabileceğini Tahta yetkileri'nden seçin.</p>
      {!s.length && <div className="p-card p-pad">Henüz başvuru yok.</div>}
      {s.map((u) => <UserCard key={u.uid + (u.karar || '')} u={u} schools={schools} cur={cur} say={say} />)}
    </div>
  )
}
