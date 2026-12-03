// KAYNAK: tahta-kilit/shared/protokol.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Tahta ↔ panel mesajları. Her mesaj { govde, imza } zarfıdır.
import { imzala, dogrula } from './imza.js'

export const KOMUTLAR = ['kilitle', 'ac', 'ekran-kapat', 'ekran-ac', 'yeniden-baslat', 'kapat', 'mesaj', 'guncelle', 'durum', 'pin-degistir']

const nesne = (x) => !!x && typeof x === 'object' && !Array.isArray(x)

export const merhabaYap = ({ tahta, surum, meydanOkuma }, tahtaGizli) =>
  imzala({ t: 'merhaba', tahta, surum, meydanOkuma }, tahtaGizli)

export const komutYap = ({ komut, hedef, meydanOkuma, sira, veri = {} }, panelGizli) =>
  imzala({ t: 'komut', komut, hedef, meydanOkuma, sira, veri }, panelGizli)

export const durumYap = ({ tahta, surum, kilitli, ekran, calismaSuresi }, tahtaGizli) =>
  imzala({ t: 'durum', tahta, surum, kilitli, ekran, calismaSuresi }, tahtaGizli)

export function komutCoz(zarf, panelAcik) {
  const g = dogrula(zarf, panelAcik)
  if (!g || g.t !== 'komut') return null
  if (typeof g.komut !== 'string' || KOMUTLAR.indexOf(g.komut) < 0) return null
  if (typeof g.hedef !== 'string' || typeof g.meydanOkuma !== 'string') return null
  if (!Number.isInteger(g.sira) || g.sira < 1) return null
  if (!nesne(g.veri)) return null
  return g
}
