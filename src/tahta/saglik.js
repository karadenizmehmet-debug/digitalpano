// Tahta sağlığı (v2.64, uygulama 1.0.66+): tahtanın ölçümü düz Türkçe sonuca çevrilir. Mehmet Karadeniz, 2026-2027
// Eşikler burada durur: değiştirmek için tahta güncellemesi gerekmez. Ölçümü tahta-ayar-betik'teki tahta-saglik yapar.
import { surumKarsilastir } from './toplu.js'

const SURUM = /^\d+\.\d+\.\d+$/, enAz = (s, n) => SURUM.test(s || '') && surumKarsilastir(s, n) >= 0
export const SAGLIK_BETIK = '2.21.0', SAGLIK_KILIT = '1.0.66'
export const saglikDestekli = ({ betik, kilit }) => enAz(betik, SAGLIK_BETIK) && (kilit === undefined || enAz(kilit, SAGLIK_KILIT))

const sayi = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
export const boyYazi = (mb) => (mb >= 1024 ? (mb / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' GB' : Math.round(mb) + ' MB')
export const sureYazi = (sn) => (sn < 60 ? sn + ' sn' : sn < 3600 ? Math.round(sn / 60) + ' dk' : sn < 86400 ? Math.floor(sn / 3600) + ' sa' : Math.floor(sn / 86400) + ' gün')
const progYazi = (l) => (Array.isArray(l) ? l : []).filter((p) => p && p.ad).slice(0, 2).map((p) => p.ad + ' ' + (p.cpu >= 20 ? '%' + p.cpu + ' işlemci' : boyYazi(p.mb || 0))).join(', ')

const OLAY = {
  bellek: ['Bellek doldu', (o) => '%' + o.en], islemci: ['İşlemci sonuna kadar çalıştı', (o) => '%' + o.en], disk: ['Disk yetişemedi', () => ''],
  isi: ['Aşırı ısındı', (o) => o.en + '°'], donma: ['Tahta dondu', (o) => o.en + ' sn'], kapatildi: ['Bellek bitti, bir program kapandı', () => ''],
  ani: ['Düzgün kapanmadı', () => 'fişten çekilmiş ya da donup kapatılmış olabilir'] }
export function olayYazi(o) {
  const t = OLAY[o.tur]
  if (!t) return null
  const sure = o.son - o.bas, z = new Date(o.bas * 1000)
  return { zaman: z.toLocaleDateString('tr-TR', { weekday: 'long', timeZone: 'Europe/Istanbul' }) + ' ' + z.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }),
    ad: t[0], alt: [t[1](o), o.tur !== 'donma' && sure >= 30 ? sureYazi(sure) + ' sürdü' : '', o.tur !== 'ani' && progYazi(o.prog)].filter(Boolean).join(' · ') }
}

// Dönen: { tur: iyi | uyari | kotu, baslik, satirlar: [{ tur, ad, alt }] } sorunlar önce.
export function saglikYorum(v) {
  const s = [], ekle = (tur, ad, alt = '') => s.push({ tur, ad, alt }), esik = (d, uyari, kotu) => (d >= kotu ? 'kotu' : d >= uyari ? 'uyari' : 'iyi')
  const b = v.bellek || {}, by = sayi(b.yuzde), cpu = sayi(v.cpu), isi = sayi(v.isi), d = v.disk || {}, bos = sayi(d.bosMb), ag = v.ag || {}
  const prog = (Array.isArray(v.prog) ? v.prog : []).filter((p) => p && p.ad), mbSira = prog.slice().sort((x, y) => (y.mb || 0) - (x.mb || 0))[0], cpuSira = prog.slice().sort((x, y) => (y.cpu || 0) - (x.cpu || 0))[0]
  const oneri = (p) => (p && /Chrome|Chromium|Firefox/.test(p.ad) ? ' Açık sekmeleri kapatın.' : '')
  if (by !== null) { const t = esik(by, 80, 90); ekle(t, { iyi: 'Bellek yeterli', uyari: 'Bellek doluyor', kotu: 'Bellek dolu' }[t] + ': %' + by, (mbSira ? 'En çok ' + mbSira.ad + ' kullanıyor (' + boyYazi(mbSira.mb || 0) + ').' : '') + (t !== 'iyi' ? oneri(mbSira) : '') + ' Toplam ' + boyYazi(b.toplam || 0) + '.') }
  if (cpu !== null) { const t = esik(cpu, 70, 90); ekle(t, { iyi: 'İşlemci rahat', uyari: 'İşlemci yoğun', kotu: 'İşlemci zorlanıyor' }[t] + ': %' + cpu, t !== 'iyi' && cpuSira ? 'En çok ' + cpuSira.ad + ' çalışıyor (%' + (cpuSira.cpu || 0) + ').' : '') }
  if (sayi(v.diskBekleme) !== null && v.diskBekleme >= 40) ekle('uyari', 'Disk yavaş kalıyor', 'İşlemci zamanının %' + v.diskBekleme + "'i diski bekleyerek geçiyor.")
  if (bos !== null) { const t = bos < 3072 ? 'kotu' : bos < 10240 ? 'uyari' : 'iyi'; ekle(t, { iyi: 'Diskte yer var', uyari: 'Disk azalıyor', kotu: 'Disk dolmak üzere' }[t] + ': ' + boyYazi(bos) + ' boş', t === 'iyi' ? '' : 'Eski dosyaları silin; Tarayıcı ayarları içindeki Temizlik adımı da yer açar.') }
  if (d.hata > 0) ekle('kotu', 'Diskte okuma hatası var', 'Bu açılışta ' + d.hata + ' hata kaydı. Disk bozuluyor olabilir, önemli dosyaları yedekleyin.')
  if (isi !== null) { const t = esik(isi, 80, 90); ekle(t, { iyi: 'Sıcaklık normal', uyari: 'Tahta ısınıyor', kotu: 'Tahta çok ısınmış' }[t] + ': ' + isi + '°', t === 'iyi' ? '' : 'Havalandırma delikleri tozlu ya da kapalı olabilir.') }
  const e = sayi(ag.eba), p = sayi(ag.panel)
  if (e === null && p === null) ekle('uyari', 'İnternet bağlantısı sorunlu', 'EBA sunucusuna ve panel hattına doğrudan bağlanılamadı.')
  else if (e === null) ekle('uyari', "EBA'ya bağlanamadı", 'Öteki internet bağlantısı çalışıyor.')
  else ekle(e > 800 ? 'uyari' : 'iyi', (e > 800 ? 'İnternet yavaş: ' : 'İnternet iyi: ') + e + ' ms', e > 800 ? 'EBA geç yanıt veriyor; takılma tahtadan değil internetten olabilir.' : '')
  if (v.guncelleme) ekle('uyari', 'Pardus güncellemesi sürüyor', 'Bitene kadar tahta yavaş olabilir.')
  if (v.oturum > 1) ekle('uyari', 'Arkada ' + (v.oturum - 1) + ' oturum daha açık', 'Tahtayı yeniden başlatmak hepsini kapatır.')
  if (v.yenidenBaslat) ekle('uyari', 'Yeniden başlatma bekliyor', 'Kurulan güncelleme ancak yeniden başlayınca tamamlanır.')
  if (sayi(v.acikSn) !== null) { const uzun = v.acikSn > 7 * 86400; ekle(uzun ? 'uyari' : 'iyi', (uzun ? 'Uzun süredir kapanmamış: ' : 'Açık kaldığı süre: ') + sureYazi(v.acikSn), uzun ? 'Yeniden başlatmak hızlandırabilir.' : '') }
  const ol = (Array.isArray(v.olaylar) ? v.olaylar : []).filter((o) => o && OLAY[o.tur]), say = (...t) => ol.filter((o) => t.includes(o.tur)).length
  const don = say('donma'), dol = say('bellek', 'kapatildi'), kay = say('islemci', 'disk'), sic = say('isi'), ani = say('ani')
  if (!v.izleniyor) ekle('uyari', 'Takılma günlüğü yok', 'Yeni kurulduysa birkaç dakika sonra başlar.')
  if (don) ekle('kotu', 'Son 7 günde ' + don + ' kez dondu')
  if (dol) ekle(dol >= 3 ? 'kotu' : 'uyari', 'Son 7 günde ' + dol + ' kez bellek doldu')
  if (kay) ekle('uyari', 'Son 7 günde ' + kay + ' kez zorlandı', 'İşlemci ya da disk yetişemedi.')
  if (sic) ekle('uyari', 'Son 7 günde ' + sic + ' kez aşırı ısındı')
  if (ani) ekle('uyari', 'Son 7 günde ' + ani + ' kez düzgün kapanmadı')
  if (v.izleniyor && !ol.length) ekle('iyi', 'Kayıtlı takılma yok')
  const sira = { kotu: 0, uyari: 1, iyi: 2 }
  const satirlar = s.map((x) => ({ ...x, alt: x.alt.trim() })).sort((x, y) => sira[x.tur] - sira[y.tur]), n = satirlar.filter((x) => x.tur !== 'iyi').length, tur = satirlar.length ? satirlar[0].tur : 'uyari'
  return { tur, baslik: !satirlar.length ? 'Ölçülemedi' : tur === 'iyi' ? 'Sorun görünmüyor' : tur === 'kotu' ? satirlar[0].ad : n === 1 ? satirlar[0].ad : n + ' konuya bakın', satirlar }
}
