import { useState } from 'react'
import { Katman, useDiyalog } from './kp/ortak.jsx'
import { Ikon } from './Ikon.jsx'
import { removeUser, setUserSchools, setUserStatus, setUserYetki, yetkiAlanlari } from '../lib/firebase.js'
import { userSchools } from '../lib/okul.js'
import { MENULER, hepsi, sadelestir, seviye, yetkiOzeti } from '../lib/yetki.js'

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
      <small>Yedek menüsünü değiştirebilen kişi yedek yükleyerek bütün ayarları değiştirebilir. Kullanıcılar, Okullar ve Tahtalar yalnız yöneticidedir.</small>
    </div>)
}

// Tek kullanıcı kartı: okul seçimi + menü yetkileri + kararlar
function UserCard({ u, schools, cur, say }) {
  const dlg = useDiyalog()
  const start = u.durum === 'onayli' ? userSchools(u) : [cur]
  const [sel, setSel] = useState(start)
  const [yetki, setYetki] = useState(u.yetki || null)
  const bos = !!yetki && MENULER.every(([k]) => seviye(yetki, k) === 'yok')
  const yDegisti = u.durum === 'onayli' && JSON.stringify(sadelestir(yetki)) !== JSON.stringify(sadelestir(u.yetki))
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
      {u.durum !== 'red' && <div className="p-katmanlar"><Katman ikon="kisiler" renk="mor" baslik="Menü yetkileri" alt={yetkiOzeti(yetki) + (yDegisti ? ' · kaydedilmedi' : '')}><YetkiSec yetki={yetki} set={setYetki} /></Katman></div>}
      {u.durum === 'red' && u.okullar && <small>Önceki okullar: {u.okullar.map(name).join(', ')}</small>}
      <div className="p-btns">
        {u.durum === 'bekliyor' && <button className="p-pri" disabled={!sel.length || bos} onClick={() => act(setUserStatus(u.uid, 'onayli', { okullar: sel, ...yetkiAlanlari(yetki) }))}>Onayla</button>}
        {u.durum === 'bekliyor' && <button className="p-danger" onClick={() => act(setUserStatus(u.uid, 'red'))}>Reddet</button>}
        {u.durum === 'onayli' && changed && <button className="p-pri" disabled={!sel.length} onClick={() => act(setUserSchools(u.uid, sel))}>Okulları kaydet</button>}
        {yDegisti && <button className="p-pri" disabled={bos} onClick={() => act(setUserYetki(u.uid, yetki))}>Yetkileri kaydet</button>}
        {u.durum === 'onayli' && <button className="p-danger" onClick={async () => { if (await dlg.onay({ baslik: (u.ad || u.eposta) + ' artık paneli düzenleyemesin mi?', tamam: 'Yetkiyi kaldır', tehlike: true })) act(setUserStatus(u.uid, 'red')) }}>Yetkiyi kaldır</button>}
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
      <p className="p-hint">Google ile giriş yapan burada görünür. Okulunu seçip onaylayın; yalnız o okulun panosunu düzenler. Hangi menüleri göreceğini ve değiştireceğini Menü yetkileri'nden seçin.</p>
      {!s.length && <div className="p-card p-pad">Henüz başvuru yok.</div>}
      {s.map((u) => <UserCard key={u.uid + (u.karar || '')} u={u} schools={schools} cur={cur} say={say} />)}
    </div>
  )
}
