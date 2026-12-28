// Panelden tahtaya dosya (v2.46, kilit 1.0.53+). Panel rastgele anahtar üretir, tahtanın kutusuna kapatıp imzalı komutla
// yollar; dosya şifreli hattan gider, Firebase'e dokunmaz. Mehmet Karadeniz, 2026-2027
import { kutuyaKoy } from './ogretmen.js'
import { odaAdi } from './dosya.js'
import { Aktarim, aktarimKimligi } from './aktarim.js'
import { hatKur as hatKurAsil, iceSunuculari, HAT_PARCA } from './hat.js'
import { surumKarsilastir } from './toplu.js'

export const DOSYA_SURUM = '1.0.53'
const AZ_YER_MB = 2048, BAGLAN_MS = 60000
export const azYerYazi = (bosMb) => (Number.isInteger(bosMb) && bosMb < AZ_YER_MB ? 'Tahtada ' + (bosMb / 1024).toFixed(1).replace('.', ',') + ' GB yer kaldı. Gelen klasörünü temizleyin.' : null)

// Gönderilemiyorsa nedeni, gönderilebiliyorsa null.
export function dosyaSebep(d, t) {
  if (d.durum !== 'bağlı') return 'Tahta açık ve bağlı olmalı'
  if (!/^\d+\.\d+\.\d+$/.test(d.surum || '') || surumKarsilastir(d.surum, DOSYA_SURUM) < 0) return 'Kilit v' + DOSYA_SURUM + ' gerekir: önce güncelleyin'
  if (d.kilitli !== false) return 'Önce tahtayı açın'
  return t.yardimciAcik ? null : 'Kurulum bilgisinde kutu anahtarı eksik'
}
const HATA = { 'yer-yok': 'tahtada yer yok', buyuk: 'dosya çok büyük (en çok 2 GB)', yavas: 'yavaş bağlantıda en çok 100 MB gider', okunamadi: 'dosya okunamadı', klasor: 'Gelen klasörü açılamadı', kilitli: 'tahta kilitli', kapandi: 'tahta kilitlendi', devir: 'tahtaya başkası bağlandı', baglanamadi: 'dosya hattı kurulamadı', red: 'tahta kabul etmedi' }
export const dosyaHataYazi = (e) => HATA[e && e.kod] || (e && e.message) || 'gönderilemedi'
const hata = (kod) => Object.assign(new Error(HATA[kod] || kod), { kod })

// dosyalar: File listesi. ilerle(ad, oran). Döner: gönderilen dosya sayısı. Hata olursa kod alanlı Error fırlatır.
export async function panelDosyaGonder({ b, t, dosyalar, ilerle = () => {}, hatKur = hatKurAsil, baglanMs = BAGLAN_MS, peerAl = () => import('peerjs').then((m) => m.Peer || m.default) }) {
  const anahtar = crypto.getRandomValues(new Uint8Array(32))
  const r = await b.komut('dosya-ac', { kutu: kutuyaKoy({ anahtar: btoa(String.fromCharCode(...anahtar)) }, t.yardimciAcik) })
  if (!r.ok) throw hata(r.veri && r.veri.hata === 'kilitli' ? 'kilitli' : 'red')
  let Peer = null, ice = []
  try { Peer = await peerAl(); ice = await iceSunuculari() } catch (e) {}
  const akt = new Aktarim({ depoAc: async () => { throw hata('red') }, olay: (o) => { if (o.yon === 'giden' && o.tur === 'ilerleme') ilerle(o.ad, o.boyut ? o.n / o.boyut : 1) } })
  let hat = null, bitir
  const kesildi = new Promise((_, red) => { bitir = red }); kesildi.catch(() => {})
  let z = setTimeout(() => bitir(hata('baglanamadi')), baglanMs)
  try {
    hat = hatKur({ Peer, oda: await odaAdi(anahtar), anahtar, taraf: 'telefon', ice, olay: (o) => {
      if (o.tur === 'veri') { if (o.m.t === 'kapandi') bitir(hata(o.m.neden === 'devir' ? 'devir' : 'kapandi')); else akt.veriGeldi(o.m); return }
      clearTimeout(z)
      if (o.tur === 'bagli') { akt.parca = HAT_PARCA[o.yol]; akt.baglantiDegisti((m) => hat.gonder(m)) } else { akt.baglantiDegisti(null); z = setTimeout(() => bitir(hata('baglanamadi')), baglanMs) }
    } })
    let n = 0
    for (const f of dosyalar) {
      let ilk
      try { ilk = new Uint8Array(await f.slice(0, 65536).arrayBuffer()) } catch (e) { throw hata('okunamadi') }
      const id = await aktarimKimligi({ ad: f.name, boyut: f.size, degisme: f.lastModified, ilk })
      const is = akt.dosyaGonder({ id, ad: f.name, boyut: f.size, tur: f.type, dilim: async (x, y) => new Uint8Array(await f.slice(x, y).arrayBuffer()) }); is.catch(() => {})
      if (await Promise.race([is, kesildi]) === 'tamam') n++
    }
    return n
  } finally { clearTimeout(z); if (hat) hat.kapat(); akt.birak() }
}
