// Kilitsiz (betikli) tahtada uzaktan ekran (v2.90, betik 2.30.0+): "Yardım et" (gerçek ekran) ve "Arkada bağlan". Firebase yok.
// İki imzalı zil: ilki tahtayı hazırlar (kod ve programlar) ve kutu anahtarını getirir, ikincisi oturum anahtarını kutuya kapatıp
// yollar. Yanıt imzasız geldiği için tahtanın anahtarı ilk görüşte panele kaydedilir; değişirse yönetici onaylamadan bağlanılmaz.
// Mehmet Karadeniz, 2026-2027
import { imzala } from './imza.js'
import { kutuyaKoy } from './ogretmen.js'
import { surumKarsilastir } from './toplu.js'
import { yanitliZil } from './betikOkul.js'
import { UZAK_KIPLER, uzakOdaUret } from './uzak.js'
import { HATA, uzakBiletleri } from './uzakPanel.js'
import { paketAdi } from './surumler.js'

export const BETIK_UZAK = '2.30.0', UZAK_KOD = '1.0.81'
const SITE = 'https://digitalpano-84947.web.app/tahta-surum/', YINELE_MS = 5000, HAZIRLIK_MS = 6 * 60000
const SURUM = /^\d+\.\d+\.\d+$/, ACIK = /^[A-Za-z0-9+/]{43}=$/
export const betikUzakDestekli = (betik) => SURUM.test(betik || '') && surumKarsilastir(betik, BETIK_UZAK) >= 0
// Bağlanılamıyorsa nedeni, bağlanılabiliyorsa null. depo: tahtadaki kurulum paketinin sürümü (undefined: henüz sorulmadı)
export function betikUzakSebep({ betik, acik, depo, paket }) {
  if (!betikUzakDestekli(betik)) return 'Önce uygulamayı güncelleyin'
  if (acik !== true) return 'Tahta açık ve bağlı olmalı'
  if (depo === null) return 'Tahtada kurulum dosyası yok: bir kez USB ile kurun'
  return paket ? null : 'Sürüm listesi okunamadı, sayfayı yenileyin'
}
// Yayındaki en yeni paket, tahtadaki kod eskiyse oradan iner. Uzaktan ekranı taşımayan eski paket olmaz.
export const uzakPaketi = (surumler) => { const s = (surumler || [])[0]; return s && surumKarsilastir(s.surum, UZAK_KOD) >= 0 ? { enAz: UZAK_KOD, surum: s.surum, sha256: s.sha256, boyut: s.boyut, adres: SITE + paketAdi(s.surum) } : null }

export function betikUzakIstegi({ okul, tahta, kip, paket, kutu = null, zaman = Date.now() }, gizli) {
  if (!/^[a-z0-9-]{1,45}$/.test(okul || '') || !/^[a-z0-9-]{3,60}$/.test(tahta || '')) throw new Error('Okul ya da tahta kimliği geçersiz')
  if (!UZAK_KIPLER.includes(kip) || !paket) throw new Error('İstek geçersiz')
  const yanit = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
  return { yanit, govde: 'uzak ' + JSON.stringify(imzala({ t: 'betik-uzak', okul, tahta, kip, paket, kutu, yanit, zaman }, gizli)) }
}
const YAZI = { ...HATA, ulasilamadi: 'tahtaya ulaşılamadı, kapalı ya da meşgul olabilir', 'yanit-yok': 'tahtadan yanıt gelmedi, yeniden deneyin', saat: 'tahtanın saati yanlış', 'depo-yok': 'tahtada kurulum dosyası yok, bir kez USB ile kurun',
  'oturum-yok': 'tahta giriş ekranında. Arkada bağlan çalışır; bu ekran için Ayarlar > Otomatik giriş\'i açıp tahtayı yeniden başlatın', internet: 'uzaktan ekran dosyası indirilemedi, tahtanın internetine bakın', paket: 'uzaktan ekran dosyası bozuk geldi, yeniden deneyin', anahtar: 'tahtanın anahtarı değişti, yeniden deneyin', degisti: 'tahtanın anahtarı değişmiş, bağlanılmadı' }
const hata = (kod) => Object.assign(new Error(YAZI[kod] || 'tahta kabul etmedi'), { kod })

// kayitli: panelde duran tahta anahtarı ya da null. anahtarYaz(acik): ilk görüşte ya da onaydan sonra kaydeder. degistiSor(): true dönerse yeni anahtar kabul.
export async function betikUzakIste({ okul, tahta, kip, gizli, paket, kayitli = null, anahtarYaz, degistiSor, hazirlaniyor = () => {}, iptal = () => false, bekle = (ms) => new Promise((r) => setTimeout(r, ms)), zil = yanitliZil }) {
  const sor = async (kutu) => {
    const { teslim, b } = await zil({ okul, tahta, ...betikUzakIstegi({ okul, tahta, kip, paket, kutu }, gizli), sureMs: 25000, israrMs: 15000 })
    return !teslim ? { uzak: 'ulasilamadi' } : b && typeof b.uzak === 'string' ? b : { uzak: 'yanit-yok' }
  }
  const bas = Date.now()
  let r
  for (;;) {
    r = await sor(null)
    if (iptal()) return null
    if (r.uzak === 'hazir' && ACIK.test(r.acik || '')) break
    if (r.uzak !== 'hazirlaniyor') throw hata(r.uzak)
    if (Date.now() - bas > HAZIRLIK_MS) throw hata('uzun')
    hazirlaniyor(); await bekle(YINELE_MS)
    if (iptal()) return null
  }
  if (r.acik !== kayitli) {
    if (kayitli && !(await degistiSor())) throw hata('degisti')
    if (iptal()) return null
    await anahtarYaz(r.acik)
  }
  const ana = crypto.getRandomValues(new Uint8Array(32)), oda = uzakOdaUret(), bilet = uzakBiletleri(oda, gizli)
  const s = await sor(kutuyaKoy({ anahtar: btoa(String.fromCharCode(...ana)), oda, bilet: bilet.tahta }, r.acik))
  if (s.uzak !== 'tamam') throw hata(s.uzak)
  return iptal() ? null : { ana, oda, bilet: bilet.telefon }
}
