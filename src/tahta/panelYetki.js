// Sınırlı panel kullanıcısının tahta yetkileri (v2.86): izin listesi, belge numaraları, iptal ve tahta listesi (saf).
// Kayıt: kullanicilar/{uid}.tahtaYetki = { no, izinler, gizli, belge } ve .tahtaListe = { tahtalar, adlar }. İkisini de yalnız
// yönetici yazar, yalnız kişinin kendisi ve yönetici okur (firestore.rules). Mehmet Karadeniz, 2026-2027
import { anahtarUret } from './imza.js'
import { AZAMI_YETKILI_IPTAL, yetkiliBelgeYap } from './yetkili.js'
import { katYazi } from './kat.js'

// Yeni numara verir, eskisini iptal listesine koyar. ayar.yetkili = { sonNo, surum, nolar }. Dönen: { ayar, no }
export function yetkiliNoAl(ayar, eskiNo) {
  const y = (ayar && ayar.yetkili) || {}, no = (y.sonNo || 0) + 1
  return { ayar: yetkiliIptalEt({ ...ayar, yetkili: { surum: 0, nolar: [], ...y, sonNo: no } }, eskiNo), no }
}
export function yetkiliIptalEt(ayar, no) {
  const y = (ayar && ayar.yetkili) || {}, nolar = y.nolar || []
  if (!Number.isInteger(no) || nolar.includes(no)) return ayar
  if (nolar.length >= AZAMI_YETKILI_IPTAL) throw new Error('İptal listesi doldu')
  return { ...ayar, yetkili: { ...y, surum: (y.surum || 0) + 1, nolar: nolar.concat(no) } }
}
// Tahtaya gidecek liste (onay.js esitlemeler); hiç iptal yoksa null
export const yetkiliIptali = (ayar) => { const y = (ayar && ayar.yetkili) || {}; return y.surum ? { surum: y.surum, nolar: y.nolar } : null }

// Kişinin kendi anahtarı ve panelin imzaladığı izin belgesi
export function tahtaYetkiYap({ no, ad, okullar, izinler }, panelGizli) {
  const k = anahtarUret()
  return { no, izinler, gizli: k.gizli, belge: yetkiliBelgeYap({ no, ad: String(ad || '').trim().slice(0, 80) || 'Kullanıcı ' + no, okullar, acik: k.acik, izinler }, panelGizli) }
}

// Kişinin göreceği kilitli tahtalar: bağlanmak için gerekenler. Betiğe geçmiş tahta (tahtaMod) girmez.
// Ağ bilgisi yalnız uzaktan başlatabilene, öğretmen ve USB adları yalnız açılış kaydını görebilene gider.
export function yetkiliListesi(liste, ayar, basvurular, okullar, izinler) {
  const a = ayar || {}, mod = a.tahtaMod || {}, aglar = a.aglar || {}
  const tahtalar = (liste || []).filter((t) => okullar.includes(t.okul) && t.peerId && t.acikAnahtar && mod[t.id] !== 'betik').map((t) => {
    const o = { id: t.id, okul: t.okul, ad: t.ad, peerId: t.peerId, acikAnahtar: t.acikAnahtar }, kat = katYazi(a, t.id)
    if (kat) o.kat = kat
    if (izinler.includes('baslat') && aglar[t.id]) o.ag = aglar[t.id]
    return o
  })
  const adlar = {}, usbler = {}
  if (izinler.includes('kayit')) {
    for (const b of basvurular || []) if (b.no && okullar.includes(b.okul)) adlar[b.okul + ':' + b.no] = b.ad
    for (const [n, u] of Object.entries(a.usbler || {})) if (u && u.ad && (u.okul === '*' || okullar.includes(u.okul))) usbler[n] = { ad: u.ad }
  }
  return { tahtalar, adlar, usbler }
}
// Yetkili komutunu tanıyan tahta (kilit 1.0.75+) iptal sürümünü bildirir.
export const yetkiliBilir = (d) => typeof d.yetkiliSurum === 'number'
