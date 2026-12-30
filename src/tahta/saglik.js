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
  bildirim: ['Öğretmen bildirdi: tahta takıldı', (o) => { const m = o.olcu || {}; return ['son 5 dakikada bellek %' + m.bellek, 'işlemci %' + m.cpu, m.disk >= 25 ? 'disk bekleme %' + m.disk : '', m.isi >= 75 ? m.isi + '°' : '', m.eba === null ? 'EBA\'ya bağlanamadı' : m.eba > 800 ? 'internet yavaş (' + m.eba + ' ms)' : ''].filter(Boolean).join(', ') }],
  ani: ['Düzgün kapanmadı', aniAlt] }
// Düzgün kapanmayan tahta (1.0.72+): bilinen neden ve kapanmadan önceki son ölçümler
const DONMA = { ekranKarti: 'ekran kartı takılmış', disk: 'disk yanıt vermemiş', kilitlenme: 'sistem kilitlenmiş', cekirdek: 'sistem çökmüş', donanim: 'donanım hatası var (işlemci, bellek ya da anakart)', isi: 'aşırı ısınmış', bellek: 'bellek bitmiş' }
const aniNeden = (o) => (Array.isArray(o.neden) ? o.neden : []).map((n) => DONMA[n]).filter(Boolean)
function aniAlt(o) {
  const n = aniNeden(o), m = o.olcu, guc = Array.isArray(o.neden) && o.neden.includes('guc')
  return [n.length ? 'Nedeni: ' + n.join(', ') : guc ? 'güç düğmesinden kapatılmış, büyük olasılıkla donmuştu' : 'fişten çekilmiş ya da donup kapatılmış olabilir',
    m && 'hemen öncesinde bellek %' + m.bellek + ', işlemci %' + m.cpu + (m.disk >= 25 ? ', disk bekleme %' + m.disk : '') + (m.isi ? ', ' + m.isi + '°' : '')].filter(Boolean).join(' · ')
}
const anYazi = (sn) => { const z = new Date(sn * 1000), tz = 'Europe/Istanbul'; return z.toLocaleDateString('tr-TR', { weekday: 'long', timeZone: tz }) + ' ' + saatYazi(sn) }
const saatYazi = (sn) => new Date(sn * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })
const gunNo = (sn) => new Date(sn * 1000).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })
// Açılış ve kapanış (1.0.67+). Düzgün kapanmayanda saat son kayıttandır, 5 dakika kadar erken olabilir.
export function acilisYazi(a) {
  if (!a || !sayi(a.ac)) return null
  if (a.kap === null) return { tur: 'iyi', zaman: anYazi(a.ac), ad: 'Açıldı, hâlâ açık' }
  const kap = gunNo(a.ac) === gunNo(a.kap) ? saatYazi(a.kap) : anYazi(a.kap)
  return { tur: a.duzgun ? 'iyi' : 'uyari', zaman: anYazi(a.ac), ad: a.duzgun ? 'Kapandı: ' + kap : 'Düzgün kapanmadı: ' + kap + ' civarı', alt: sureYazi(Math.max(0, a.kap - a.ac)) + ' açık kaldı' }
}
export function olayYazi(o) {
  const t = OLAY[o.tur]
  if (!t) return null
  const sure = o.son - o.bas
  return { zaman: anYazi(o.bas),
    ad: t[0], alt: [t[1](o), o.tur !== 'donma' && sure >= 30 ? sureYazi(sure) + ' sürdü' : '', progYazi(o.prog)].filter(Boolean).join(' · ') }
}

const gunYazi = (g) => new Date(g + 'T12:00:00Z').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' })
// 1.0.68 ölçümleri. Tahtanın okuyamadığı ölçüm gelmez, satırı da çıkmaz.
function ekOlcumler(v, ekle) {
  const ds = v.diskSaglik, m = ds && ds.smart
  if (m) {
    const bozuk = (m.yenidenAyrilan || 0) + (m.bekleyen || 0) + (m.okunamayan || 0), yas = sayi(m.saat) !== null ? 'Çalışma süresi ' + m.saat.toLocaleString('tr-TR') + ' saat.' : ''
    const ge = v.diskGecmis, artti = ge && sayi(ge.simdi) !== null && ge.simdi > ge.ilk
    if (artti) ekle(m.bekleyen > 0 || m.okunamayan > 0 || ge.simdi - ge.ilk >= 5 ? 'kotu' : 'uyari', 'Diskteki bozuk bölümler artıyor: ' + ge.ilk + ' → ' + ge.simdi, gunYazi(ge.ilkGun) + ' tarihinden beri. Dosyaları yedekleyin, diski değiştirmeyi planlayın. ' + yas)
    else if (m.bekleyen > 0 || m.okunamayan > 0) ekle('kotu', 'Disk bozuluyor', 'Okunamayan bölümler var (' + bozuk + '). Dosyaları yedekleyin, diski değiştirin. ' + yas)
    else if (m.yenidenAyrilan > 0 && ge && Date.now() - Date.parse(ge.ilkGun) > 14 * 86400000) ekle('iyi', 'Disk sağlam', m.yenidenAyrilan + ' onarılmış bölüm var, ' + gunYazi(ge.ilkGun) + ' tarihinden beri artmadı. ' + yas)
    else if (m.yenidenAyrilan > 0) ekle('uyari', 'Diskte onarılmış bölümler var: ' + m.yenidenAyrilan, 'Tahta sayıyı her gün kaydeder, artarsa burada yazar. ' + yas)
    else if (!ds.donen && sayi(m.omur) !== null && m.omur <= 15) ekle('uyari', 'SSD ömrünün sonuna yaklaşıyor: %' + m.omur + ' kaldı', yas)
    else ekle('iyi', 'Disk sağlam', [ds.donen ? '' : sayi(m.omur) !== null ? 'Kalan ömür yaklaşık %' + m.omur + '.' : '', yas].filter(Boolean).join(' '))
    if (m.kablo > 100) ekle('uyari', 'Disk kablosunda iletim hatası var', m.kablo + ' kayıt. Kablo gevşek ya da yıpranmış olabilir.')
  }
  const h = v.diskHiz
  if (h && sayi(h.mbSn) !== null) {
    const yavas = h.mbSn < 40 || h.gecikmeMs > 30
    ekle(yavas ? 'uyari' : 'iyi', (yavas ? 'Disk yavaş: ' : 'Disk hızı iyi: ') + h.mbSn + ' MB/sn', yavas ? 'Bir okuma ' + String(h.gecikmeMs).replace('.', ',') + ' ms sürüyor. Program ve dosyalar geç açılabilir.' : '')
  }
  if (sayi(v.kisilma) !== null) { const cok = v.kisilma >= 10; ekle(cok ? 'uyari' : 'iyi', cok ? 'Isınınca ' + v.kisilma + ' kez yavaşladı' : 'Sıcaktan yavaşlama yok', cok ? 'İşlemci bu açılışta kendini korumak için hızını düşürdü. Havalandırmayı temizletin.' : '') }
  const a = v.acilisSure
  if (a && sayi(a.sn) !== null) ekle(a.sn > 90 ? 'uyari' : 'iyi', (a.sn > 90 ? 'Geç açılıyor: ' : 'Açılış süresi: ') + (a.sn > 90 ? Math.floor(a.sn / 60) + ' dk ' + (a.sn % 60) + ' sn' : a.sn + ' sn'), a.sn > 90 && a.yavas && a.yavas.length ? 'Geciktiren: ' + a.yavas.map((x) => x.ad + ' ' + x.sn + ' sn').join(', ') + '.' : '')
  const g = v.agKalite
  if (g) {
    if (g.kablosuz) ekle('uyari', 'Wi-Fi ile bağlı', 'Uzaktan başlatma kablo ister. ' + (g.adres ? 'Adres ' + g.adres + '.' : ''))
    else if (sayi(g.hiz) !== null) ekle(g.hiz < 100 ? 'uyari' : 'iyi', (g.hiz < 100 ? 'Ağ kablosu yavaş: ' : 'Ağ kablosu: ') + g.hiz + ' Mbit', (g.hiz < 100 ? 'Kablo ya da takıldığı yer bozuk olabilir. ' : '') + (g.adres ? 'Adres ' + g.adres + '.' : ''))
    if (sayi(g.kayip) !== null) ekle(g.kayip >= 20 ? 'kotu' : g.kayip >= 5 ? 'uyari' : 'iyi', g.kayip >= 5 ? 'Ağda kopukluk var: %' + g.kayip + ' kayıp' : 'Ağda kopukluk yok', g.kayip >= 5 ? 'Tahta ile okulun ağ cihazı arasında veri kayboluyor. Kabloyu kontrol edin.' : '')
  }
  if (Array.isArray(v.coken)) { const n = v.coken.reduce((t, x) => t + (x.adet || 0), 0); ekle(n ? 'uyari' : 'iyi', n ? 'Son 7 günde ' + n + ' program çökmesi' : 'Çöken program yok', n ? v.coken.map((x) => x.ad + ' ' + x.adet).join(', ') + '.' : '') }
  if (v.ekranKarti > 0) ekle('uyari', 'Ekran kartı ' + v.ekranKarti + ' kez kilitlendi', 'Son 7 gün. Görüntü donması bundan olabilir.')
  const d = v.dokunma
  if (d) ekle(d.var === false ? 'uyari' : d.kopma >= 5 ? 'uyari' : 'iyi', d.var === false ? 'Dokunmatik görünmüyor' : d.kopma >= 5 ? 'Dokunmatik ' + d.kopma + ' kez kopmuş' : 'Dokunmatik bağlı', d.var === false ? 'Ekran bilgisayar girişinde değilse olağandır.' : d.kopma >= 5 ? 'Son 7 gün. Görüntü girişi değişince de kopabilir.' : '')
  const gr = v.grafik
  if (gr) {
    const yok = [gr.masaustu === false && 'masaüstü', gr.tarayici === false && 'tarayıcı'].filter(Boolean)
    if (yok.length) ekle('uyari', 'Ekran kartı kullanılmıyor: ' + yok.join(', '), 'Çizimi işlemci yapıyor; video ve animasyon takılabilir.')
    else if (gr.masaustu || gr.tarayici) ekle('iyi', 'Ekran kartı kullanılıyor')
  }
  if (sayi(v.saatFarki) !== null) { const f = Math.abs(v.saatFarki); ekle(f > 300 ? 'kotu' : f > 60 ? 'uyari' : 'iyi', f > 60 ? 'Saat yanlış: ' + sureYazi(f) + (v.saatFarki > 0 ? ' ileri' : ' geri') : 'Saat doğru', f > 60 ? 'Siteler ve panel komutları çalışmayabilir.' : '') }
  const p = v.pardus
  if (p) {
    if (p.yarim) ekle('uyari', 'Yarım kalmış Pardus paketi var', 'Panelden "Pardus\'u güncelle" düzeltebilir.')
    if (sayi(p.bekleyen) !== null) ekle(p.bekleyen > 100 ? 'uyari' : 'iyi', p.bekleyen ? p.bekleyen + ' Pardus güncellemesi bekliyor' : 'Pardus güncel', [p.ad, p.listeGun > 14 && 'liste ' + p.listeGun + ' gün önce yenilendi'].filter(Boolean).join(' · '))
  }
  if (v.geceAcik >= 3) ekle('uyari', 'Son 7 gecenin ' + v.geceAcik + ' tanesinde açık kalmış', 'Gün sonunda kapatılmalı.')
  if (Array.isArray(v.fan) && v.fan.length) {
    const en = Math.max(...v.fan)
    if (en > 0) ekle('iyi', 'Fan çalışıyor: ' + en + ' devir/dk'); else if (v.isi >= 60) ekle('uyari', 'Fan dönmüyor görünüyor', 'Tahta ' + v.isi + '° iken devir 0. Bazı tahtalar devri yanlış bildirir, kulakla kontrol edin.')
  }
  const rm = v.ram
  if (rm && Array.isArray(rm.moduller) && rm.moduller.length) ekle('iyi', 'Bellek: ' + boyYazi(rm.moduller.reduce((a, b) => a + b, 0)) + ', ' + rm.moduller.length + ' modül', rm.yuva > rm.moduller.length ? (rm.yuva - rm.moduller.length) + ' boş yuva var, bellek eklenebilir.' : 'Boş yuva yok.')
  if (v.sekme > 0) ekle(v.sekme > 15 ? 'uyari' : 'iyi', 'Chrome\'da yaklaşık ' + v.sekme + ' sekme açık', v.sekme > 15 ? 'Kullanılmayanları kapatın.' : '')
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
  if (bos !== null) { const t = bos < 3072 ? 'kotu' : bos < 10240 ? 'uyari' : 'iyi'; ekle(t, { iyi: 'Diskte yer var', uyari: 'Disk azalıyor', kotu: 'Disk dolmak üzere' }[t] + ': ' + boyYazi(bos) + ' boş', t === 'iyi' ? '' : 'Eski dosyaları silin; Ayarlar > Ayarları uygula içindeki Temizlik de yer açar.') }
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
  ekOlcumler(v, ekle)
  const ol = (Array.isArray(v.olaylar) ? v.olaylar : []).filter((o) => o && OLAY[o.tur]), say = (...t) => ol.filter((o) => t.includes(o.tur)).length
  const bil = say('bildirim'), don = say('donma'), dol = say('bellek', 'kapatildi'), kay = say('islemci', 'disk'), sic = say('isi'), ani = say('ani')
  if (!v.izleniyor) ekle('uyari', 'Takılma günlüğü yok', 'Yeni kurulduysa birkaç dakika sonra başlar.')
  if (bil) ekle('uyari', 'Öğretmen ' + bil + ' kez takılma bildirdi', 'Ayrıntısı "Son 7 günün takılmaları" içinde.')
  if (don) ekle('kotu', 'Son 7 günde ' + don + ' kez dondu')
  if (dol) ekle(dol >= 3 ? 'kotu' : 'uyari', 'Son 7 günde ' + dol + ' kez bellek doldu')
  if (kay) ekle('uyari', 'Son 7 günde ' + kay + ' kez zorlandı', 'İşlemci ya da disk yetişemedi.')
  if (sic) ekle('uyari', 'Son 7 günde ' + sic + ' kez aşırı ısındı')
  if (ani) { const n = [...new Set(ol.filter((o) => o.tur === 'ani').flatMap(aniNeden))]; ekle(n.length || ani >= ANI_SINIR ? 'kotu' : 'uyari', 'Son 7 günde ' + ani + ' kez düzgün kapanmadı', n.length ? 'Kayıtta görülen: ' + n.join(', ') + '.' : 'Ayrıntısı "Son 7 günün takılmaları" içinde.') }
  if (v.izleniyor && !ol.length) ekle('iyi', 'Kayıtlı takılma yok')
  const sira = { kotu: 0, uyari: 1, iyi: 2 }
  const satirlar = s.map((x) => ({ ...x, alt: x.alt.trim() })).sort((x, y) => sira[x.tur] - sira[y.tur]), n = satirlar.filter((x) => x.tur !== 'iyi').length, tur = satirlar.length ? satirlar[0].tur : 'uyari'
  return { tur, baslik: !satirlar.length ? 'Ölçülemedi' : tur === 'iyi' ? 'Sorun görünmüyor' : tur === 'kotu' ? satirlar[0].ad : n === 1 ? satirlar[0].ad : n + ' konuya bakın', satirlar }
}

// Soğutma testi (1.0.69+): işlemci 14 sn yüklenir. Sınırlar tahmindir, aynı model tahtaların sonucu karşılaştırılarak düzeltilir.
export const SOGUTMA_BETIK = '2.24.0', SOGUTMA_KILIT = '1.0.69'
export const sogutmaDestekli = ({ betik, kilit }) => enAz(betik, SOGUTMA_BETIK) && (kilit === undefined || enAz(kilit, SOGUTMA_KILIT))
export function sogutmaYorum(r) {
  if (!r || r.durum !== 'tamam') return { tur: 'uyari', baslik: { sicak: 'Test yapılmadı: tahta zaten sıcak (' + (r && r.bas) + '°)', mesgul: 'Test yapılmadı: tahta şu an yoğun', 'algilayici-yok': 'Bu tahta sıcaklığını bildirmiyor' }[r && r.durum] || 'Test tamamlanamadı', alt: r && r.durum === 'mesgul' ? 'Tahta boşken yeniden deneyin.' : '' }
  const olcu = 'Boşta ' + r.bas + '°, yükte en çok ' + r.en + '°. İlk 3 saniyede ' + r.ilk3 + '° yükseldi, yük bitince 3 saniyede ' + r.dus3 + '° düştü.' + (r.durdu ? ' 90° olunca test durduruldu.' : '') + (r.kisilma > 0 ? ' İşlemci sıcaktan yavaşladı.' : '')
  const macun = r.ilk3 >= 25 && r.dus3 >= 12, zayif = r.durdu || r.en >= 80 || r.kisilma > 0
  if (macun) return { tur: zayif ? 'kotu' : 'uyari', baslik: 'Macun ya da soğutucu teması şüpheli', alt: 'Isı soğutucuya geçemiyor gibi. ' + olcu }
  if (zayif) return { tur: r.durdu ? 'kotu' : 'uyari', baslik: 'Soğutma zayıf: toz ya da fan şüpheli', alt: 'Önce havalandırmayı temizletin. ' + olcu }
  return { tur: 'iyi', baslik: 'Soğutma iyi', alt: olcu }
}

// Aynı işlemcili tahtalardan belirgin sıcak olanlar (en az 3 tahta). l: [{ id, v }] → { id: { fark, orta, isi } }
export function isiKarsilastir(l) {
  const f = {}, grup = {}
  for (const { id, v } of l) { const s = v && v.isiYuk && sayi(v.isiYuk.bos) !== null ? v.isiYuk.bos : null; if (s !== null && v.model) (grup[v.model] = grup[v.model] || []).push({ id, s }) }
  for (const g of Object.values(grup)) {
    if (g.length < 3) continue
    const orta = g.map((x) => x.s).sort((a, b) => a - b)[Math.floor((g.length - 1) / 2)]
    for (const x of g) if (x.s - orta >= 12) f[x.id] = { fark: x.s - orta, orta, isi: x.s }
  }
  return f
}

// Okul özeti (v2.71): son 7 günde en çok sorun yaşayan tahtalar. l: [{ id, ad, v }] → [{ id, ad, puan, neden }] en çok 5
// Üç ve daha çok tahta 2 dakika içinde birlikte kapandıysa elektrik kesintisi (ya da şalter) sayılır. l: [[zaman]] → zaman ortak mı
const ANI_SINIR = 3
export const kesintiMi = (l) => { const h = l.map((x) => (Array.isArray(x) ? x : []).filter(Number.isInteger)); return (z) => h.filter((x) => x.some((y) => Math.abs(y - z) <= 120)).length >= 3 }
// Haftada 3 kez düzgün kapanmayan tahtalar (v2.73). l: [{ id, ani, gorulen }] → { id: { z, zaman, alt } }
export function aniUyarilari(l, simdi = Date.now()) {
  const ortak = kesintiMi(l.map((x) => x.ani)), r = {}
  for (const { id, ani, gorulen = 0 } of l) {
    const k = (Array.isArray(ani) ? ani : []).filter((z) => Number.isInteger(z) && simdi / 1000 - z < 7 * 86400 && !ortak(z)), z = Math.max(0, ...k)
    if (k.length >= ANI_SINIR && z > gorulen) r[id] = { z, zaman: anYazi(z), alt: '7 günde ' + k.length + ' kez düzgün kapanmadı' }
  }
  return r
}
// Ölçülen tahtalarda ortak kapanmalar: [{ zaman, sayi }], en yeni önce
export function kesintiler(l) {
  const h = l.map((v) => (Array.isArray(v && v.olaylar) ? v.olaylar : []).filter((o) => o && o.tur === 'ani').map((o) => o.bas)), ortak = kesintiMi(h), r = []
  for (const z of h.flat().filter(ortak).sort((a, b) => b - a)) if (!r.length || r[r.length - 1].z - z > 240) r.push({ z, zaman: anYazi(z), sayi: h.filter((x) => x.some((y) => Math.abs(y - z) <= 120)).length })
  return r
}
const PUAN = { donma: 5, kapatildi: 4, bildirim: 4, bellek: 3, isi: 3, ani: 3, islemci: 2, disk: 2 }
const NEDEN = { donma: 'dondu', kapatildi: 'bellek bitip program kapandı', bildirim: 'öğretmen bildirdi', bellek: 'bellek doldu', isi: 'aşırı ısındı', islemci: 'işlemci zorlandı', disk: 'disk yetişemedi', ani: 'düzgün kapanmadı' }
export function okulOzeti(l) {
  const ortak = kesintiMi(l.map(({ v }) => (Array.isArray(v && v.olaylar) ? v.olaylar : []).filter((o) => o && o.tur === 'ani').map((o) => o.bas)))
  return l.map(({ id, ad, v }) => {
    const n = {}
    for (const o of Array.isArray(v && v.olaylar) ? v.olaylar : []) if (o && PUAN[o.tur] && !(o.tur === 'ani' && ortak(o.bas))) n[o.tur] = (n[o.tur] || 0) + 1
    const t = Object.keys(n).map((k) => [k, Math.min(n[k], 10) * PUAN[k]]).sort((a, b) => b[1] - a[1])
    return { id, ad, puan: t.reduce((a, x) => a + x[1], 0), neden: t.slice(0, 2).map(([k]) => n[k] + ' kez ' + NEDEN[k]).join(', ') }
  }).filter((x) => x.puan > 0).sort((a, b) => b.puan - a.puan).slice(0, 5)
}

// "Tahta takıldı" düğmesi (v2.72): tahtanın bildirdiği son dokunuş { z, cpu, bellek }. Bozuk, 3 günden eski ya da bu cihazda kapatılmışsa null.
export function takildiUyari(t, gorulen = 0, simdi = Date.now()) {
  if (!t || typeof t !== 'object' || ![t.z, t.cpu, t.bellek].every(Number.isInteger) || t.z <= gorulen || simdi / 1000 - t.z > 3 * 86400) return null
  return { z: t.z, zaman: anYazi(t.z), alt: 'son 5 dakikada bellek %' + t.bellek + ', işlemci %' + t.cpu }
}
export const pardusYazi = (n) => (Number.isInteger(n) ? (n ? n + ' güncelleme bekliyor' : 'Pardus güncel') : 'Pardus/ETAP sistem güncellemeleri')
