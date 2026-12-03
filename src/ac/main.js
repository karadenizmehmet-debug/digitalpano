// Öğretmen sayfası (/ac): ilk girişte başvuru, onaydan sonra QR ile anında açma + internetsiz 8 haneli kod.
// Gizli anahtarlar bu telefondan çıkmaz. Mehmet Karadeniz, 2026-2027
import { adresCoz, firestoreAlanlari, firestoreOku, paketAc, kimlikUret, rastgeleKimlik, BELGE_KOK, API_ANAHTARI } from './mantik.js'
import { acIstegiYap, ogretmenKodu, parmakIzi } from '../tahta/ogretmen.js'
import { davetKoduCoz, davetKimligi, davetAc } from '../tahta/davet.js'

const SURUM = 'v2.1'
const ROLE = 'https://ppng.io/tahta-kilit/'
const KAYIT = 'ac-kimlik'
const $ = (s) => document.getElementById(s)
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const goster = (id) => ['bozuk', 'basvuru', 'bekliyor', 'red', 'acma', 'davet'].forEach((x) => { $(x).hidden = x !== id })
const not = (m) => { $('not').textContent = m || '' }

// Başlık: sürüm, gece/gündüz, paylaş
$('surum').textContent = SURUM
const temaUygula = (t) => { document.documentElement.dataset.tema = t; $('tema').textContent = t === 'koyu' ? '☀️' : '🌙' }
let tema = 'acik'
try { tema = localStorage.getItem('ac-tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'koyu' : 'acik') } catch (e) {}
temaUygula(tema)
$('tema').onclick = () => { tema = tema === 'koyu' ? 'acik' : 'koyu'; temaUygula(tema); try { localStorage.setItem('ac-tema', tema) } catch (e) {} }
$('paylas').onclick = async () => {
  const url = location.origin + location.pathname
  if (navigator.share) { try { await navigator.share({ title: 'Tahta Kilidi', url: url }) } catch (e) {} } else { try { await navigator.clipboard.writeText(url); not('Adres kopyalandı') } catch (e) {} }
}

function kimlikYukle() {
  try { const k = JSON.parse(localStorage.getItem(KAYIT)); if (k && k.imza && k.kutu) { k.okullar = k.okullar || {}; return k } } catch (e) {}
  const k = kimlikUret(); kaydet(k); return k
}
function kaydet(k) { try { localStorage.setItem(KAYIT, JSON.stringify(k)); return true } catch (e) { not('Bu tarayıcı veri saklamıyor; gizli sekme kullanmayın.'); return false } }

async function basvuruGonder(k, a) {
  const ad = $('ad').value.trim().replace(/\s+/g, ' ')
  if (ad.length < 3) { not('Ad soyad yazın.'); return }
  const id = rastgeleKimlik(12)
  $('gonder').disabled = true; not('Gönderiliyor…')
  try {
    const r = await fetch(BELGE_KOK + 'basvurular?documentId=' + id + '&key=' + API_ANAHTARI, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fields: firestoreAlanlari({ ad: ad, okul: a.o, imzaAcik: k.imza.acik, kutuAcik: k.kutu.acik, zaman: Date.now(), durum: 'bekliyor' }) }),
    })
    if (!r.ok) throw new Error(String(r.status))
    k.okullar[a.o] = { basvuruId: id, ad: ad, durum: 'bekliyor' }; kaydet(k); not('')
    bekle(k, a)
  } catch (e) { not('Gönderilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.') }
  $('gonder').disabled = false
}

async function durumYenile(k, a) {
  const o = k.okullar[a.o]
  try {
    const r = await fetch(BELGE_KOK + 'basvurular/' + o.basvuruId + '?key=' + API_ANAHTARI, { cache: 'no-store' })
    if (r.status === 404) { delete k.okullar[a.o]; kaydet(k); return basla(k, a) }
    if (!r.ok) throw new Error(String(r.status))
    const b = firestoreOku(await r.json())
    if (b.durum === 'onayli' && b.paket) {
      const p = paketAc(b.paket, k.kutu.gizli)
      if (!p) { not('Onay paketi açılamadı. Yöneticiye haber verin.'); return }
      k.okullar[a.o] = { basvuruId: o.basvuruId, ad: o.ad, durum: 'onayli', no: p.no, sertifika: p.sertifika, turetilmis: p.turetilmis }
      kaydet(k); return basla(k, a)
    }
    if (b.durum === 'red' || b.durum === 'iptal') { o.durum = b.durum; kaydet(k); return goster('red') }
    not('')
  } catch (e) { not('Durum alınamadı (internet yok olabilir).') }
}

let bekleZaman = null
function bekle(k, a) {
  goster('bekliyor'); $('bekliyor-ad').textContent = k.okullar[a.o].ad
  parmakIzi(k.imza.acik).then((p) => { $('iz').textContent = p })
  $('yenile').onclick = () => durumYenile(k, a)
  clearInterval(bekleZaman); bekleZaman = setInterval(() => durumYenile(k, a), 15000)
  durumYenile(k, a)
}

// İnternetli açma: yedek hattan tahtaya imzalı istek, cevabı kendi kutumuzdan bekle.
async function uzaktanAc(o, a) {
  const kutu = 'ogr-' + rastgeleKimlik(8)
  const ac = new AbortController(), zaman = setTimeout(() => ac.abort(), 15000)
  try {
    const cevap = fetch(ROLE + kutu, { signal: ac.signal, cache: 'no-store' }).then((r) => r.json())
    await fetch(ROLE + a.p, { method: 'POST', signal: ac.signal, body: JSON.stringify({ kimden: kutu, m: { t: 'ogretmen-ac', ac: acIstegiYap(o.sertifika, a.t, a.n, o.imzaGizli || kimlik.imza.gizli) } }) })
    const z = await cevap
    return z && z.m ? z.m : null
  } catch (e) { return null } finally { clearTimeout(zaman) }
}

async function ac(o, a) {
  goster('acma'); $('kim').textContent = o.ad
  try {
    $('kod').textContent = await ogretmenKodu(b64coz(o.turetilmis), o.no, a.t, a.n)
  } catch (e) { $('kod').textContent = '—' }
  if (!navigator.onLine) { $('durum').textContent = 'İnternet yok'; $('kod-kutu').hidden = false; return }
  $('durum').textContent = 'Tahta açılıyor…'
  const kodGec = setTimeout(() => { $('kod-kutu').hidden = false }, 6000)
  const r = await uzaktanAc(o, a)
  clearTimeout(kodGec)
  if (r && r.sonuc === 'acildi') { $('durum').textContent = '✓ Tahta açıldı'; $('durum').className = 'buyuk tamam'; $('kod-kutu').hidden = true; return }
  $('kod-kutu').hidden = false
  $('durum').textContent = r && r.sonuc === 'yanlis' ? 'Bu QR kullanılmış ya da erişiminiz kapalı' : 'Tahtaya ulaşılamadı'
  if (r && r.sonuc === 'yanlis') not('Tahtada QR yenilendiyse tekrar okutun.')
}

function basla(k, a) {
  const o = k.okullar[a.o]
  if (!o) { goster('basvuru'); $('gonder').onclick = () => basvuruGonder(k, a); return }
  if (o.durum === 'onayli') { clearInterval(bekleZaman); return ac(o, a) }
  if (o.durum === 'red' || o.durum === 'iptal') {
    goster('red'); $('yeniden').onclick = () => { delete k.okullar[a.o]; kaydet(k); basla(k, a) }; return
  }
  bekle(k, a)
}

// Davet bağlantısı (/ac#d=<kod>): panelin hazırladığı paketi okur, saklar, sunucudaki kopyayı siler (tek kullanımlık).
// Kod adresten ancak paket telefona kaydedildikten sonra silinir; internet yoksa bağlantı yeniden açılabilir.
async function davetIsle(k, kod) {
  goster('davet')
  const yaz = (durum, ipucu, tamam) => { $('davet-durum').textContent = durum; $('davet-durum').className = 'buyuk' + (tamam ? ' tamam' : ''); $('davet-ipucu').textContent = ipucu || '' }
  try {
    const id = await davetKimligi(kod), yol = BELGE_KOK + 'davetler/' + id + '?key=' + API_ANAHTARI
    const r = await fetch(yol, { cache: 'no-store' })
    if (r.status === 404 || r.status === 403) return yaz('Bu davet kullanılmış ya da iptal edilmiş', 'Yeni bağlantı için yöneticiye başvurun.')
    if (!r.ok) throw new Error(String(r.status))
    const ic = await davetAc(firestoreOku(await r.json()), kod)
    if (!ic) return yaz('Davet açılamadı', 'Bağlantının tamamını kopyaladığınızdan emin olun.')
    k.okullar[ic.okul] = { davet: true, ad: ic.ad, durum: 'onayli', no: ic.no, sertifika: ic.sertifika, turetilmis: ic.turetilmis, imzaGizli: ic.imzaGizli }
    if (!kaydet(k)) return yaz('Kaydedilemedi', 'Gizli sekmede değil, normal tarayıcıda açın.')
    try { history.replaceState(null, '', location.pathname) } catch (e) {}
    await fetch(yol, { method: 'DELETE' }).catch(() => {})
    yaz('✓ Hazırsınız', ic.ad + ': tahtadaki "Öğretmen kodu" düğmesine basıp QR\'ı telefon kamerasıyla okutun, tahta açılır.', true)
  } catch (e) { yaz('İnternet yok', 'İnternete bağlanınca bu bağlantıyı yeniden açın.') }
}

const kimlik = kimlikYukle()
const davetKodu = davetKoduCoz(location.hash)
const adres = adresCoz(location.hash)
if (davetKodu) davetIsle(kimlik, davetKodu)
else if (!adres) goster('bozuk')
else basla(kimlik, adres)
// Sayfa açıkken yeni bir QR ya da davet bağlantısı açılırsa (yalnız # değişir) baştan yükle.
window.addEventListener('hashchange', () => location.reload())
if ('serviceWorker' in navigator) navigator.serviceWorker.register('ac-sw.js', { scope: './ac' }).catch(() => {})
