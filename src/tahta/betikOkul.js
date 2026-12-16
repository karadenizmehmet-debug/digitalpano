// Kilit-Pano: kilitsiz (yalnız betikli) okul, v2.19. Mehmet Karadeniz, 2026-2027
// Panel okulun ayar paketini imzalar ve Firestore'a (betikPaket/<okul>) yazar. Tahtadaki betik (2.5.0+) açılışta bir kez
// okur, imzayı openssl ile denetler, sürüm yeniyse bir kez uygular, sonucu betikDurum/<okul>--<tahta>'ya yazar.
// Saf mantık: paket gövdesi, imza, kurulum dosyasına okul bilgisini gömme, durum satırları.
import { imzala } from './imza.js'
import { BETIK_ADIMLARI, yerImleriTemiz } from './protokol.js'

export const BETIKLI_SURUM = '2.5.0'
// Tahtaya özel paketi okuyan ilk betik (v2.20).
export const TAHTA_PAKET_BETIK = '2.6.0'
export const tahtaKimligi = (t) => typeof t === 'string' && /^[a-z0-9-]{3,60}$/.test(t)
// Firestore belge kimliği: okul paketi betikPaket/<okul>, tahta paketi betikPaket/<okul>--<tahta>.
export const paketKimligi = (okul, tahta = null) => tahta ? okul + '--' + tahta : okul
// Tahtadaki betik tahta paketini okur mu? Sürüm bilinmiyorsa hayır.
export const tahtaPaketDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, TAHTA_PAKET_BETIK) >= 0
export const AZAMI_PAKET_BETIK = 600 * 1024   // Firestore belgesi 1 MB; base64 ile ~800 KB
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s) }
const hex = (u) => Array.from(u, (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')
const surumMu = (s) => typeof s === 'string' && /^\d+\.\d+\.\d+$/.test(s)

// Betik dosyasının sürümü (ilk 1024 bayt).
export function betikDosyaSurum(metin) {
  if (typeof metin !== 'string' || !metin.startsWith('#!/bin/bash\n')) return null
  const m = /^SURUM="(\d+\.\d+\.\d+)"$/m.exec(metin.slice(0, 1024))
  return m ? m[1] : null
}

// Okul paketi. adimlar: beyaz listeden; yerImleri: null (değişmez) ya da liste; sistem: Pardus/ETAP güncellemesi.
// dosya: yeni betik (Uint8Array/ArrayBuffer) ya da null. Dönen nesnenin alanları Firestore'a metin olarak yazılır.
// tahta (v2.20, betik 2.6.0+): verilirse paket yalnız o tahtanındır (t: 'betik-tahta'), betikPaket/<okul>--<tahta>'ya yazılır.
export async function betikPaketYap({ okul, tahta = null, surum, adimlar = [], yerImleri = null, sistem = false, dosya = null, zaman = Date.now() }, gizli) {
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,40}$/.test(okul)) throw new Error('Okul kimliği geçersiz')
  if (tahta !== null && !tahtaKimligi(tahta)) throw new Error('Tahta kimliği geçersiz')
  if (!Number.isInteger(surum) || surum < 1) throw new Error('Paket sürümü geçersiz')
  if (!Array.isArray(adimlar) || !adimlar.every((a) => BETIK_ADIMLARI.includes(a)) || new Set(adimlar).size !== adimlar.length) throw new Error('Adımlar geçersiz')
  let imler = null
  if (yerImleri !== null) { imler = yerImleriTemiz(yerImleri); if (!imler) throw new Error('Yer imleri geçersiz') }
  const govde = tahta === null
    ? { t: 'betik-okul', okul, surum, zaman, adimlar, yerImleri: imler, sistem: sistem === true, betik: null }
    : { t: 'betik-tahta', okul, tahta, surum, zaman, adimlar, yerImleri: imler, sistem: sistem === true, betik: null }
  const alanlar = {}
  if (dosya) {
    const u = dosya instanceof Uint8Array ? dosya : new Uint8Array(dosya)
    if (!u.length || u.length > AZAMI_PAKET_BETIK) throw new Error('Betik 600 KB\'tan büyük olamaz')
    const s = betikDosyaSurum(new TextDecoder().decode(u.subarray(0, 1024)))
    if (!s) throw new Error('Bu dosya Tahta Ayar betiği değil')
    const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', u))
    govde.betik = { surum: s, sha256: hex(h), boyut: u.length }
    alanlar.dosya = b64(u)
  }
  if (!govde.adimlar.length && govde.yerImleri === null && !govde.sistem && !govde.betik) throw new Error('Pakette yapılacak iş yok')
  return { zarf: JSON.stringify(imzala(govde, gizli)), ...alanlar }
}

// Panelden indirilen kurulum dosyası: UZAK bölümüne okul ve panelin açık anahtarı yazılır (ikisi de gizli değil).
export function kurulumBetigiYap(metin, okul, acik) {
  const s = betikDosyaSurum(metin)
  if (!s) throw new Error('Bu dosya Tahta Ayar betiği değil')
  if (surumKarsilastirBasit(s, BETIKLI_SURUM) < 0) throw new Error('Betik v' + BETIKLI_SURUM + ' ya da sonrası olmalı (seçilen v' + s + ')')
  if (!/^[a-z0-9-]{1,40}$/.test(okul) || !/^[A-Za-z0-9+/]{43}=$/.test(acik)) throw new Error('Okul ya da anahtar geçersiz')
  const desen = /^# >>> UZAK >>>\n[\s\S]*?^# <<< UZAK <<<$/m
  if (!desen.test(metin)) throw new Error('Betikte UZAK bölümü yok')
  return metin.replace(desen, () => "# >>> UZAK >>>\nUZAK_OKUL='" + okul + "'\nUZAK_ANAHTAR='" + acik + "'\n# <<< UZAK <<<")
}
function surumKarsilastirBasit(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
  return 0
}

// Firestore REST'ten gelen betikDurum belgesi (tahta yazar) → düz nesne. Bozuksa null.
export function durumCoz(d) {
  if (!d || typeof d !== 'object') return null
  const sonuc = ['tamam', 'uyari', 'hata'].includes(d.sonuc) ? d.sonuc : null
  if (!sonuc || typeof d.tahta !== 'string') return null
  return {
    tahta: String(d.tahta).slice(0, 60), ad: String(d.ad || d.tahta).slice(0, 60), betik: surumMu(d.betik) ? d.betik : '?',
    paket: Number.isInteger(d.paket) ? d.paket : null, sonuc, ozet: String(d.ozet || '').slice(0, 300),
    paketSayisi: Number.isInteger(d.paketSayisi) && d.paketSayisi >= 0 ? d.paketSayisi : null,
    yenidenBaslat: d.yenidenBaslat === true, zaman: Number.isFinite(d.zaman) ? d.zaman : null, sureSn: Number.isInteger(d.sureSn) ? d.sureSn : null,
    tahtaPaket: Number.isInteger(d.tahtaPaket) && d.tahtaPaket >= 0 ? d.tahtaPaket : null
  }
}
