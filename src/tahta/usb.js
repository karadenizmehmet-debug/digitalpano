// Tahta Kilit panel: USB jetonu, birleşik iptal listesi, güncelleme manifestosu (saf). Mehmet Karadeniz, 2026-2027
// Jeton biçimi tahta-kilit/yardimci/usb.js ile AYNI olmalı (başlık satırı + tek satır JSON).
import { imzala } from './imza.js'

export const JETON_BASLIK = 'TAHTA-KILIT-USB-1'
export const jetonMetni = (zarf) => JETON_BASLIK + '\n' + JSON.stringify(zarf) + '\n'

// seri '' → seriye bağlı değil (PC'de tanıtılan ya da serisiz bellek).
export function usbJetonYap({ okul, seri, belgeNo }, gizli) {
  if (!Number.isInteger(belgeNo) || belgeNo < 1 || typeof okul !== 'string' || !okul || typeof seri !== 'string') throw new Error('USB jetonu eksik')
  return imzala({ t: 'usb', okul, seri, belgeNo }, gizli)
}

// Tahtaya giden iptal listesi: okulun öğretmen iptalleri + bütün okullarda geçerli USB iptalleri.
// Sürüm iki sayacın toplamıdır; biri artınca toplam da artar, tahta yenisini alır.
export function iptalBirlesik(ayar, okul) {
  const o = (ayar && ayar.iptal && ayar.iptal[okul]) || { surum: 0, nolar: [] }
  const surum = (o.surum || 0) + ((ayar && ayar.usbIptalSurum) || 0)
  if (!surum) return null
  const usbler = (ayar && ayar.usbler) || {}
  const usbNolar = Object.keys(usbler).filter((n) => usbler[n] && usbler[n].iptal).map(Number).sort((a, b) => a - b)
  return { surum, nolar: o.nolar || [], usbNolar }
}

// Panelde seçilen .tar.gz için tahtanın paketUygula'sının beklediği imzalı manifesto.
export async function manifestoYap(veri, surum, gizli) {
  if (!/^\d+\.\d+\.\d+$/.test(surum)) throw new Error('Sürüm X.Y.Z olmalı')
  const u = veri instanceof Uint8Array ? veri : new Uint8Array(veri)
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', u))
  const sha256 = Array.from(h, (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')
  return imzala({ t: 'paket', surum, sha256, boyut: u.length }, gizli)
}

// Tahta kartı yazıları (açık kalma süresi, §7.11).
export function kalanYazi(sn) {
  if (sn === null || sn === undefined) return 'süresiz'
  if (sn <= 0) return 'süre doldu'
  const dk = Math.ceil(sn / 60)
  return (dk >= 60 ? Math.floor(dk / 60) + ' sa ' + (dk % 60) + ' dk' : dk + ' dk') + ' kaldı'
}
const YOL_ADI = { 'qr-internet': 'QR', 'qr-kod': 'kod', usb: 'USB' }
export function acanYazi(acan, okul, adlar, usbler) {
  if (!acan) return ''
  if (acan.yol === 'panel') return 'Panel'
  if (acan.yol === 'yonetici') return 'Yönetici şifresi'
  let kim = acan.kim || ''
  if (kim.indexOf('no:') === 0) kim = adlar[okul + ':' + kim.slice(3)] || 'Öğretmen ' + kim.slice(3)
  else if (kim.indexOf('USB #') === 0) { const u = usbler && usbler[kim.slice(5)]; if (u && u.ad) kim = u.ad }
  return kim + ' (' + (YOL_ADI[acan.yol] || acan.yol) + ')'
}
