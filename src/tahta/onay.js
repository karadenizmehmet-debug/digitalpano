// Tahta Kilit panel: öğretmen onayı ve tahta eşitleme mantığı (saf). Mehmet Karadeniz, 2026-2027
import nacl from 'tweetnacl'
import { sertifikaYap, turetilmisAnahtar } from './ogretmen.js'

const b64 = (u) => btoa(String.fromCharCode.apply(null, Array.from(u)))
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// Kasa içeriği: eski sürümde düz panel.gizli, yenisinde { gizli, ana: { okulId: anaAnahtarB64 } }
export function kasaCoz(metin) {
  const t = String(metin || '').trim()
  if (t.charAt(0) === '{') { const o = JSON.parse(t); return { gizli: o.gizli, ana: o.ana || {} } }
  return { gizli: t, ana: {} }
}

export function sonrakiNo(ayar, okul) {
  const n = ((ayar && ayar.sonNo && ayar.sonNo[okul]) || 0) + 1
  if (n > 99) throw new Error('Bu okulda 99 öğretmen numarası doldu')
  return n
}

// Onay: sertifika + türetilmiş anahtar, öğretmenin kutu anahtarına şifreli (Firestore'daki kopyayı başkası açamaz).
export async function onayPaketi({ basvuru, okul, no, gizli, ana }) {
  const sertifika = sertifikaYap({ okul, no, ad: basvuru.ad, imzaAcik: basvuru.imzaAcik }, gizli)
  const turetilmis = b64(await turetilmisAnahtar(b64coz(ana), okul, no))
  const gec = nacl.box.keyPair(), nonce = nacl.randomBytes(24)
  const icerik = new TextEncoder().encode(JSON.stringify({ no, sertifika, turetilmis }))
  const sifreli = nacl.box(icerik, nonce, b64coz(basvuru.kutuAcik), gec.secretKey)
  return { sertifika, paket: { sifreli: b64(sifreli), nonce: b64(nonce), gondericiAcik: b64(gec.publicKey) } }
}

// Tahta durumuna göre gönderilmesi gereken komutlar: [komut, veri]. Gizliler (ana anahtar, şifre özeti) yalnızca doğrudan bağlantıda.
export function esitlemeler(durum, { ana, yonetici, iptal }, tur) {
  const l = []
  if (tur === 'p2p' && ana && !durum.anaVar) l.push(['ana-anahtar', { anahtar: ana }])
  if (tur === 'p2p' && yonetici && (durum.yoneticiSurum || 0) < yonetici.surum) l.push(['yonetici-sifre', yonetici])
  if (iptal && (durum.iptalSurum || 0) < iptal.surum) l.push(['iptal-listesi', { surum: iptal.surum, nolar: iptal.nolar }])
  return l
}
