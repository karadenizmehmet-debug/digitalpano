// Öğretmen sayfası (/ac): ilk girişte başvuru, onaydan sonra QR ile anında açma + internetsiz 8 haneli kod.
// Gizli anahtarlar bu telefondan çıkmaz. Mehmet Karadeniz, 2026-2027
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import { adresCoz, sureAdim, sureYazi, betikAdresi, firestoreAlanlari, firestoreOku, paketAc, kimlikUret, rastgeleKimlik, BELGE_KOK, API_ANAHTARI } from './mantik.js'
import { acIstegiYap, islemIstegiYap, ogretmenKodu, parmakIzi } from '../tahta/ogretmen.js'
import { davetKoduCoz, davetKimligi, davetAc } from '../tahta/davet.js'

const SURUM = 'v2.5'
const ROLE = 'https://ppng.io/tahta-kilit/'
const KAYIT = 'ac-kimlik'
const $ = (s) => document.getElementById(s)
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const goster = (id) => ['ana-ekran', 'bozuk', 'basvuru', 'bekliyor', 'red', 'acma', 'davet'].forEach((x) => { $(x).hidden = x !== id })
const not = (m) => { $('not').textContent = m || '' }

// Başlık: sürüm, gece/gündüz, paylaş
$('surum').textContent = SURUM
// Gece/gündüz simgesi sabit SVG (kullanıcı verisi değil)
const TEMA_IKON = { ay: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z"/></svg>', gunes: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' }
const temaUygula = (t) => {
  document.documentElement.dataset.tema = t; $('tema').innerHTML = t === 'koyu' ? TEMA_IKON.gunes : TEMA_IKON.ay
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === 'koyu' ? '#16263d' : '#1f3a5f'
}
let tema = 'acik'
try { tema = localStorage.getItem('ac-tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'koyu' : 'acik') } catch (e) {}
temaUygula(tema)
$('tema').onclick = () => { tema = tema === 'koyu' ? 'acik' : 'koyu'; temaUygula(tema); try { localStorage.setItem('ac-tema', tema) } catch (e) {} }
$('paylas').onclick = async () => {
  const url = location.origin + location.pathname
  if (navigator.share) { try { await navigator.share({ title: 'Kilit-Pano', url: url }) } catch (e) {} } else { try { await navigator.clipboard.writeText(url); not('Adres kopyalandı') } catch (e) {} }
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

// Yedek hattan tahtaya tek mesaj gönderip cevabı kendi kutumuzdan bekler.
async function tahtayaGonder(a, m) {
  const kutu = 'ogr-' + rastgeleKimlik(8)
  const ac = new AbortController(), zaman = setTimeout(() => ac.abort(), 15000)
  try {
    const cevap = fetch(ROLE + kutu, { signal: ac.signal, cache: 'no-store' }).then((r) => r.json())
    await fetch(ROLE + a.p, { method: 'POST', signal: ac.signal, body: JSON.stringify({ kimden: kutu, m }) })
    const z = await cevap
    return z && z.m ? z.m : null
  } catch (e) { return null } finally { clearTimeout(zaman) }
}

// Onaylı telefon panelde silinmiş / iptal edilmiş olabilir: sunucudaki başvuruya bakılır. Silinmişse ya da iptalse
// telefonun kaydı bırakılır, yeniden başvurulabilir. Davetle gelen kayıt sunucuda iz bırakmaz: tahta reddedince sıfırlanabilir.
async function kayitKontrol(k, a) {
  const o = k.okullar[a.o]
  if (!o || !o.basvuruId) return false
  try {
    const r = await fetch(BELGE_KOK + 'basvurular/' + o.basvuruId + '?key=' + API_ANAHTARI, { cache: 'no-store' })
    if (r.status === 404) { delete k.okullar[a.o]; kaydet(k); basla(k, a); return true }
    if (!r.ok) return false
    const b = firestoreOku(await r.json())
    if (b.durum === 'red' || b.durum === 'iptal') { o.durum = b.durum; kaydet(k); basla(k, a); return true }
  } catch (e) {}
  return false
}

// Açılış: süre seçilir, büyük Aç düğmesi. Açıldıktan sonra kalan süre, +10 dk ve Kilitle (imzalı, bu açılışa bağlı).
let geriSayim = null
async function ac(o, a) {
  goster('acma'); $('kim').textContent = o.ad
  const gizli = o.imzaGizli || kimlik.imza.gizli
  let dk = a.d, sira = 0, kalanBitis = null
  try { $('kod').textContent = await ogretmenKodu(b64coz(o.turetilmis), o.no, a.t, a.n) } catch (e) { $('kod').textContent = '—' }
  $('kontrol').hidden = true; $('durum').textContent = ''; $('durum').className = 'buyuk'
  if (!navigator.onLine) { $('sec').hidden = true; $('durum').textContent = 'İnternet yok'; $('kod-kutu').hidden = false; return }
  $('sec').hidden = false; $('kod-kutu').hidden = true
  const dkYaz = () => { $('sure-dk').textContent = dk + ' dk' }
  dkYaz()
  $('sure-az').onclick = () => { dk = sureAdim(dk, -1); dkYaz() }
  $('sure-cok').onclick = () => { dk = sureAdim(dk, 1); dkYaz() }
  const kalanGoster = (sn) => {
    clearInterval(geriSayim)
    kalanBitis = sn === null || sn === undefined ? null : Date.now() + sn * 1000
    const yaz = () => { $('kalan').textContent = kalanBitis === null ? 'süresiz' : sureYazi(Math.round((kalanBitis - Date.now()) / 1000)) }
    yaz(); if (kalanBitis !== null) geriSayim = setInterval(yaz, 1000)
  }
  const kilitlendi = () => { clearInterval(geriSayim); $('kontrol').hidden = true; $('durum').textContent = '🔒 Tahta kilitlendi'; $('durum').className = 'buyuk' }
  const islem = async (ad, ek, btn) => {
    btn.disabled = true; not('')
    const r = await tahtayaGonder(a, { t: 'ogretmen-islem', ac: islemIstegiYap(o.sertifika, a.t, a.n, Object.assign({ islem: ad, sira: ++sira }, ek), gizli) })
    btn.disabled = false
    if (!r || r.sonuc !== 'tamam') { if (r && r.kilitli) return kilitlendi(); return not(r ? 'Tahta bu işlemi kabul etmedi (kilit başka yoldan değişmiş olabilir).' : 'Tahtaya ulaşılamadı, tekrar deneyin.') }
    if (r.kilitli) return kilitlendi()
    kalanGoster(r.kalanSn)
  }
  $('ekle-btn').onclick = () => islem('uzat', { dk: 10 }, $('ekle-btn'))
  $('kilitle-btn').onclick = () => islem('kilitle', {}, $('kilitle-btn'))
  $('ac-btn').onclick = async () => {
    $('ac-btn').disabled = true; $('durum').textContent = 'Tahta açılıyor…'
    const kodGec = setTimeout(() => { $('kod-kutu').hidden = false }, 8000)
    const r = await tahtayaGonder(a, { t: 'ogretmen-ac', ac: acIstegiYap(o.sertifika, a.t, a.n, gizli, dk) })
    clearTimeout(kodGec); $('ac-btn').disabled = false
    if (r && r.sonuc === 'acildi') {
      $('sec').hidden = true; $('kod-kutu').hidden = true
      $('durum').textContent = '✓ Tahta açıldı'; $('durum').className = 'buyuk tamam'
      $('kontrol').hidden = false; kalanGoster(r.kalanSn === undefined ? dk * 60 : r.kalanSn)
      return
    }
    $('kod-kutu').hidden = false
    $('durum').textContent = r && r.sonuc === 'yanlis' ? 'Bu QR kullanılmış ya da erişiminiz kapalı' : 'Tahtaya ulaşılamadı'
    if (r && r.sonuc === 'yanlis') {
      $('sec').hidden = true; not('Tahtada QR yenilendiyse tekrar okutun.')
      if (!(await kayitKontrol(kimlik, a))) $('sifirla').hidden = false
    }
  }
  $('sifirla').hidden = true
  $('sifirla').onclick = () => { delete kimlik.okullar[a.o]; kaydet(kimlik); basla(kimlik, a) }
  kayitKontrol(kimlik, a)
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

// Ana ekran (adressiz açılış, ör. ana ekran simgesi): sayfanın kendi QR okuyucusu ve kısa kodla açma.
function anaEkran(k) {
  goster('ana-ekran')
  const kayitli = Object.keys(k.okullar).map((o) => k.okullar[o]).filter((o) => o.durum === 'onayli')
  const ad = kayitli.length ? kayitli[0].ad || '' : ''
  $('ana-merhaba').hidden = !ad
  $('ana-ad').textContent = ad
  $('ana-harf').textContent = ad.trim().split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr')
  $('ana-kim').className = 'durum-cip' + (kayitli.length ? ' kayitli' : '')
  $('ana-kim').textContent = kayitli.length ? (kayitli.length > 1 ? kayitli.length + ' okul için kayıtlı' : 'Bu telefon kayıtlı, tahtaları açabilir') : 'Bu telefon henüz kayıtlı değil. Tahtadaki QR\'ı okutun ya da davet bağlantınızı açın.'
  $('qr-ac').onclick = () => qrOkut()
  $('kisa-ac').onclick = () => kisaIle(k)
  $('kisa-kod').onkeydown = (e) => { if (e.key === 'Enter') kisaIle(k) }
}

// Kamerası QR okumayan telefon: tahtadaki 6 haneli kodla yedek hatta tahtanın QR bilgisini iste.
async function kisaIle(k) {
  const kod = $('kisa-kod').value.replace(/\D/g, '')
  if (kod.length !== 6) return not('Tahtadaki 6 haneli kodu yazın.')
  $('kisa-ac').disabled = true; not('Tahta aranıyor…')
  const kutu = 'ogr-' + rastgeleKimlik(8), dur = new AbortController(), z = setTimeout(() => dur.abort(), 12000)
  try {
    const cevap = fetch(ROLE + kutu, { signal: dur.signal, cache: 'no-store' }).then((r) => r.json())
    fetch(ROLE + 'kisa-' + kod, { method: 'POST', signal: dur.signal, body: JSON.stringify({ kimden: kutu, m: { t: 'kisa-merhaba' } }) }).catch(() => {})
    const m = (await cevap).m
    const q = m && m.t === 'kisa-bilgi' && m.qr
    const a = q && adresCoz('#t=' + encodeURIComponent(q.t) + '&n=' + encodeURIComponent(q.n) + '&p=' + encodeURIComponent(q.p) + '&o=' + encodeURIComponent(q.o) + (q.d ? '&d=' + encodeURIComponent(q.d) : ''))
    if (!a) throw new Error('bilgi')
    not(''); basla(k, a)
  } catch (e) { not(navigator.onLine ? 'Tahta bulunamadı. Kodu kontrol edin; tahtada kod değiştiyse yenisini yazın.' : 'İnternet yok. Kodla açmak için internet gerekir.') }
  finally { clearTimeout(z); dur.abort(); $('kisa-ac').disabled = false }
}

// Sayfanın kendi QR okuyucusu: önce tarayıcının BarcodeDetector'ı, yoksa jsQR (yalnız gerekince indirilir).
let akis = null
function tarayiciKapat() { if (akis) akis.getTracks().forEach((t) => t.stop()); akis = null; $('tarayici').hidden = true }
$('tarayici-kapat').onclick = tarayiciKapat
async function qrOkut() {
  try { akis = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }) } catch (e) { return not('Kamera açılamadı. İzin verin ya da 6 haneli kodu kullanın.') }
  const v = $('video'); v.srcObject = akis; $('tarayici').hidden = false; $('tarayici-not').textContent = 'QR\'ı çerçeveye getirin'
  await v.play().catch(() => {})
  let bul
  if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).indexOf('qr_code') >= 0) {
    const d = new window.BarcodeDetector({ formats: ['qr_code'] })
    bul = async () => { const r = await d.detect(v); return r[0] && r[0].rawValue }
  } else {
    const jsQR = (await import('jsqr')).default, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })
    bul = async () => {
      if (!v.videoWidth) return null
      c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0)
      const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
      return r && r.data
    }
  }
  while (akis) {
    let metin = null
    try { metin = await bul() } catch (e) {}
    if (metin) {
      let u = null
      try { u = new URL(metin) } catch (e) {}
      if (u && u.origin === location.origin && /\/ac$/.test(u.pathname) && (adresCoz(u.hash) || davetKoduCoz(u.hash))) { tarayiciKapat(); location.hash = u.hash; return }
      $('tarayici-not').textContent = 'Bu bir Kilit-Pano QR\'ı değil'
    }
    await new Promise((r) => setTimeout(r, 250))
  }
}

// Ana ekrana ekleme önerisi (Android: tarayıcının kurulum penceresi; iPhone: Paylaş → Ana Ekrana Ekle).
let kurOlayi = null
const kurulu = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); kurOlayi = e; if (!kurulu()) $('kur-kutu').hidden = false })
$('kur').onclick = async () => { if (!kurOlayi) return; kurOlayi.prompt(); await kurOlayi.userChoice.catch(() => {}); kurOlayi = null; $('kur-kutu').hidden = true }
if (/iPhone|iPad/.test(navigator.userAgent) && !kurulu()) { $('kur-kutu').hidden = false; $('kur').hidden = true; $('kur-ipucu').textContent = 'Ana ekrana eklemek için: Safari\'de Paylaş (□↑) → Ana Ekrana Ekle.' }

const kimlik = kimlikYukle()
const davetKodu = davetKoduCoz(location.hash)
const adres = adresCoz(location.hash)
if (davetKodu) davetIsle(kimlik, davetKodu)
else if (adres) basla(kimlik, adres)
else if (!location.hash || location.hash === '#') anaEkran(kimlik)
else goster('bozuk')
// Sayfa açıkken yeni bir QR ya da davet bağlantısı açılırsa (yalnız # değişir) baştan yükle.
window.addEventListener('hashchange', () => location.reload())
if ('serviceWorker' in navigator) navigator.serviceWorker.register('ac-sw.js', { scope: './ac' }).catch(() => {})

// Yeni sürüm yayınlandıysa sayfa kendini yeniler (açılışta ve uygulamaya her dönüşte). Aynı sürüm için bir kez.
async function surumKontrol() {
  if (!navigator.onLine) return
  try {
    const benim = betikAdresi(document.documentElement.outerHTML)
    const yayin = betikAdresi(await (await fetch(location.pathname, { cache: 'no-store' })).text())
    if (!benim || !yayin || benim === yayin) return
    if (sessionStorage.getItem('ac-yenilendi') === yayin) return
    sessionStorage.setItem('ac-yenilendi', yayin); location.reload()
  } catch (e) {}
}
surumKontrol()
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') surumKontrol() })
