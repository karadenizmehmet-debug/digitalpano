// Öğretmen sayfası (/ac): ilk girişte başvuru, onaydan sonra QR ile anında açma + internetsiz 6 haneli kod.
// Gizli anahtarlar bu telefondan çıkmaz. Mehmet Karadeniz, 2026-2027
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import { adresCoz, acikCoz, tahtaAdi, okulEtiketi, sureAdim, sureYazi, betikAdresi, kodAyir, firestoreAlanlari, firestoreOku, paketAc, kimlikUret, rastgeleKimlik, ortamTuru, davetMetniCoz, davetSorguCoz, BELGE_KOK, API_ANAHTARI } from './mantik.js'
import { acIstegiYap, islemIstegiYap, kisaOgretmenKodu, ogretmenKodu, parmakIzi } from '../tahta/ogretmen.js'
import { dosyaAdresCoz } from '../tahta/dosya.js'
import { dosyaBaslat, dosyaSuruyor, dosyaBekliyor, yarimAdlar, ROLE_KOK } from './dosya.js'
import { davetKoduCoz, davetKimligi, davetAc } from '../tahta/davet.js'

const SURUM = 'v2.16.1'
const ROLE = ROLE_KOK + 'tahta-kilit/'
const KAYIT = 'ac-kimlik'
const $ = (s) => document.getElementById(s)
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
// ekran: görünen bölüm. Süren bir istek bittiğinde kullanıcı ana sayfaya dönmüşse sonuç ekranı değiştirmez.
let ekran = ''
const goster = (id) => { ekran = id; ['ana-ekran', 'bozuk', 'basvuru', 'bekliyor', 'red', 'acma', 'davet', 'dosya'].forEach((x) => { $(x).hidden = x !== id }); $('ana-don').hidden = id === 'ana-ekran' }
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
    k.okullar[a.o] = { basvuruId: id, ad: ad, durum: 'bekliyor' }; kaydet(k)
    if (ekran === 'basvuru') { not(''); bekle(k, a) }
  } catch (e) { not('Gönderilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.') }
  $('gonder').disabled = false
}

async function durumYenile(k, a) {
  const o = k.okullar[a.o]
  try {
    const r = await fetch(BELGE_KOK + 'basvurular/' + o.basvuruId + '?key=' + API_ANAHTARI, { cache: 'no-store' })
    const devam = () => { if (ekran === 'bekliyor') basla(k, a) }
    if (r.status === 404) { delete k.okullar[a.o]; kaydet(k); return devam() }
    if (!r.ok) throw new Error(String(r.status))
    const b = firestoreOku(await r.json())
    if (b.durum === 'onayli' && b.paket) {
      const p = paketAc(b.paket, k.kutu.gizli)
      if (!p) { not('Onay paketi açılamadı. Yöneticiye haber verin.'); return }
      k.okullar[a.o] = { basvuruId: o.basvuruId, ad: o.ad, durum: 'onayli', no: p.no, sertifika: p.sertifika, turetilmis: p.turetilmis }
      kaydet(k); return devam()
    }
    if (b.durum === 'red' || b.durum === 'iptal') { o.durum = b.durum; kaydet(k); return devam() }
    not('')
  } catch (e) { if (ekran === 'bekliyor') not('Durum alınamadı (internet yok olabilir).') }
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
    const devam = () => { if (ekran === 'acma') basla(k, a); return true }
    if (r.status === 404) { delete k.okullar[a.o]; kaydet(k); return devam() }
    if (!r.ok) return false
    const b = firestoreOku(await r.json())
    if (b.durum === 'red' || b.durum === 'iptal') { o.durum = b.durum; kaydet(k); return devam() }
  } catch (e) {}
  return false
}

// Bu telefonla açılmış tahtalar: ana sayfada kalan süreyle durur, oradan da uzatılır ve kilitlenir. Saklanan bilgi
// yalnız bu açılışa aittir; her işlem yine bu telefonun gizli anahtarıyla imzalanır.
const ACIK = 'ac-acik'
let acikListe = []
try { acikListe = acikCoz(localStorage.getItem(ACIK), Date.now()) } catch (e) {}
const acikKaydet = () => { try { localStorage.setItem(ACIK, JSON.stringify(acikListe)) } catch (e) {} }
const bitisYap = (sn) => (sn === null || sn === undefined ? null : Date.now() + sn * 1000)
const kalanYaz = (x) => (x.bitis === null ? 'süresiz' : sureYazi(Math.max(0, Math.round((x.bitis - Date.now()) / 1000))))
const sinifAdi = (x) => (typeof x.sinif === 'string' && x.sinif ? x.sinif : tahtaAdi(x.t, x.o))
function acikEkle(a, ad, sn, sinif, dosya) {
  const x = { t: a.t, n: a.n, p: a.p, o: a.o, ad: ad, sinif: typeof sinif === 'string' ? sinif.slice(0, 40) : null, sira: 0, bitis: bitisYap(sn), dosya: dosya === true }
  acikListe = [x].concat(acikListe.filter((y) => y.t !== a.t)); acikKaydet(); return x   // yeni açılan üstte
}
function acikSil(x) { acikListe = acikListe.filter((y) => y !== x); acikKaydet(); if (ekran === 'ana-ekran') acikCiz() }

// Tahta bu telefonun açılışından sonra kilitlenip başka yoldan (panel, USB, başka öğretmen) yeniden açılmışsa 'baska':
// gerçek kalan süre gösterilir, düğmeler gizlenir (v2.16.1). Dönen: 'acik' | 'baska' | 'kilitli' | 'red' (bu açılış artık geçerli değil) | 'yok' (tahtaya ulaşılamadı)
// Aynı tahtanın işlemleri sırayla gider: sonraki önce varırsa tahta öncekini eski sanıp reddeder.
const islemSirasi = new Map()   // tahta kimliği → son işlemin sözü
function acikIslem(x, islem, ek) {
  const s = (islemSirasi.get(x.t) || Promise.resolve()).then(() => (acikListe.includes(x) ? acikYolla(x, islem, ek) : 'red'))
  islemSirasi.set(x.t, s); s.then(() => { if (islemSirasi.get(x.t) === s) islemSirasi.delete(x.t) })
  return s
}
async function acikYolla(x, islem, ek) {
  const o = kimlik.okullar[x.o]
  if (!o || !o.sertifika) { acikSil(x); return 'red' }
  x.sira++; acikKaydet()
  const r = await tahtayaGonder(x, { t: 'ogretmen-islem', ac: islemIstegiYap(o.sertifika, x.t, x.n, Object.assign({ islem: islem, sira: x.sira }, ek), o.imzaGizli || kimlik.imza.gizli) })
  if (!r) return 'yok'
  if (r.kilitli) { acikSil(x); return 'kilitli' }
  if (r.sonuc !== 'tamam' && (r.kilitli !== false || r.kalanSn === undefined)) { acikSil(x); return 'red' }
  const once = !!x.baska
  x.baska = r.sonuc !== 'tamam'; x.bitis = bitisYap(r.kalanSn); x.dosya = r.dosya === true; acikKaydet()
  if (once !== x.baska) { if (ekran === 'ana-ekran') acikCiz(); if (acmaAcik === x) acmaCiz() }
  return x.baska ? 'baska' : 'acik'
}
const ISLEM_NOT = { baska: 'Tahta başka yoldan yeniden açılmış. Buradan yönetmek için QR\'ı yeniden okutun.', red: 'Tahta bu işlemi kabul etmedi (kilit başka yoldan değişmiş olabilir).', yok: 'Tahtaya ulaşılamadı, tekrar deneyin.' }

function acikCiz() {
  const kutu = $('acik-tahtalar'); kutu.textContent = ''
  acikListe.forEach((x) => {
    const el = (ad, sinif, yazi) => { const e = document.createElement(ad); if (sinif) e.className = sinif; if (yazi) e.textContent = yazi; return e }
    const kart = el('div', 'kart acik-kart'), kalan = el('p', 'kalan'), sure = el('span', '', kalanYaz(x)), ikili = el('div', 'ikili')
    const uzat = el('button', 'ikinci', '+10 dk ekle'), kilitle = el('button', 'ikinci kirmizi', 'Kilitle'), ad = sinifAdi(x)
    uzat.type = kilitle.type = 'button'; uzat.setAttribute('aria-label', ad + ' tahtasına 10 dakika ekle'); kilitle.setAttribute('aria-label', ad + ' tahtasını kilitle')
    const bas = async (islem, ek) => {
      uzat.disabled = kilitle.disabled = true; not('')
      const s = await acikIslem(x, islem, ek)
      uzat.disabled = kilitle.disabled = false; sure.textContent = kalanYaz(x)
      if (ekran === 'ana-ekran') not(s === 'kilitli' ? ad + ' kilitlendi.' : ISLEM_NOT[s])
    }
    uzat.onclick = () => bas('uzat', { dk: 10 }); kilitle.onclick = () => bas('kilitle')
    sure.dataset.t = x.t
    kalan.append(sure); if (x.bitis !== null) kalan.append(el('small', '', 'kaldı'))
    ikili.append(uzat, kilitle); kart.append(el('b', '', ad + ' açık'), kalan, x.baska ? el('p', 'ipucu', 'Başka yoldan açıldı, buradan yönetilemez') : ikili)
    // Dosya yalnız bunu tanıyan tahtada (kilit 1.0.53+, tahta kendisi bildirir) görünür.
    if (x.dosya && !x.baska) { const ds = el('button', 'ikinci', 'Dosya gönder / al'); ds.type = 'button'; ds.setAttribute('aria-label', ad + ' tahtasıyla dosya gönder ya da al'); ds.onclick = () => dosyaAc(x, ad); kart.append(ds) }
    kutu.append(kart)
  })
}
// Dosya ekranı: açık tahta kartından ya da tahtadaki Dosya QR'ından (#f=).
function dosyaAc(a, ad) {
  const o = kimlik.okullar[a.o]
  if (!o || o.durum !== 'onayli' || !o.turetilmis) { goster('bozuk'); $('bozuk-yazi').textContent = 'Bu telefon kayıtlı değil. Önce yöneticinin davet bağlantısını açın.'; $('ana-don').hidden = false; return }
  not(''); goster('dosya'); window.scrollTo(0, 0)
  dosyaBaslat({ a, o, gizli: o.imzaGizli || kimlik.imza.gizli, ad, gonder: (m) => tahtayaGonder(a, m) })
}
// Tahta bu arada başka yoldan kilitlenmiş ya da süresi panelden değişmiş olabilir: sessizce sorulur.
// Panel ya da tahta kilitleyip yeniden açarsa telefona haber gelmez: sayfa öndeyken 15 sn'de bir sorulur (Firestore yok).
async function acmaSor() {
  const x = acmaAcik
  if (!x || islemSirasi.has(x.t)) return
  const s = await acikIslem(x, 'durum')
  if (acmaAcik === x && (s === 'kilitli' || s === 'red')) acmaKilitlendi()
}
setInterval(() => {
  if (!navigator.onLine || document.visibilityState !== 'visible') return
  if (ekran === 'ana-ekran') acikSor(); else if (ekran === 'acma') acmaSor()
}, 15000)
function acikSor() { acikListe.slice().forEach((x) => { if (!islemSirasi.has(x.t)) acikIslem(x, 'durum') }) }
setInterval(() => {
  const simdi = Date.now()
  acikListe.filter((x) => x.bitis !== null && x.bitis <= simdi).forEach((x) => { acikSil(x); if (acmaAcik === x) acmaKilitlendi() })
  if (ekran === 'ana-ekran') acikListe.forEach((x) => { const e = document.querySelector('#acik-tahtalar [data-t="' + x.t + '"]'); if (e) e.textContent = kalanYaz(x) })
  else if (ekran === 'acma' && acmaAcik) $('kalan').textContent = kalanYaz(acmaAcik)
}, 1000)

// Açılış: süre seçilir, büyük Aç düğmesi. Açıldıktan sonra kalan süre, +10 dk ve Kilitle (imzalı, bu açılışa bağlı).
let acmaAcik = null, acmaNo = 0
function acmaCiz() {
  const x = acmaAcik
  $('durum').textContent = x.baska ? sinifAdi(x) + ' başka yoldan açıldı' : '✓ ' + sinifAdi(x) + ' açıldı'; $('durum').className = 'buyuk' + (x.baska ? '' : ' tamam')
  $('kontrol').hidden = false; $('kalan').textContent = kalanYaz(x)
  $('ekle-btn').parentElement.hidden = x.baska === true; $('dosya-btn').hidden = !x.dosya || x.baska === true
}
function acmaKilitlendi() { acmaAcik = null; $('kontrol').hidden = true; $('durum').textContent = '🔒 Tahta kilitlendi'; $('durum').className = 'buyuk' }
async function ac(o, a) {
  goster('acma'); $('kim').textContent = o.ad
  const no = ++acmaNo, burada = () => no === acmaNo && ekran === 'acma'
  const gizli = o.imzaGizli || kimlik.imza.gizli
  let dk = a.d, yoklama = 0
  // Ana sayfada 6 hane yazılarak gelindiyse orada görünen kod değişmesin; tahta ikisini de kabul eder.
  try { $('kod').textContent = kodAyir(await (a.kisa ? kisaOgretmenKodu(b64coz(o.turetilmis), o.no, a.o, a.kisa) : ogretmenKodu(b64coz(o.turetilmis), o.no, a.t, a.n))) } catch (e) { $('kod').textContent = '—' }
  acmaAcik = null; $('kontrol').hidden = true; $('durum').textContent = ''; $('durum').className = 'buyuk'; $('sifirla').hidden = true; $('ac-btn').disabled = false
  const acildi = (x) => {
    acmaAcik = x; $('sec').hidden = true; $('kod-kutu').hidden = true
    acmaCiz()
    $('dosya-btn').onclick = () => dosyaAc(x, sinifAdi(x))
    // Kilitlenince yarım kalan dosya: hâlâ bu sayfadaysa kendiliğinden sürer, değilse yeniden seçilmesi istenir.
    if (x.dosya && !x.baska && dosyaBekliyor(x.t)) dosyaAc(x, sinifAdi(x))
    else if (x.dosya && yarimAdlar(x.t).length) not('Yarım kalan dosya var. Sürdürmek için Dosya gönder / al\'a basın.')
  }
  const islem = async (ad, ek, btn) => {
    const x = acmaAcik
    if (!x) return
    btn.disabled = true; not('')
    const s = await acikIslem(x, ad, ek)
    btn.disabled = false
    if (!burada()) return
    if (s === 'kilitli') return acmaKilitlendi()
    if (s === 'acik') { $('kalan').textContent = kalanYaz(x); return }
    if (s === 'red') { acmaAcik = null; $('kontrol').hidden = true; $('durum').textContent = '' }
    not(ISLEM_NOT[s])
  }
  $('ekle-btn').onclick = () => islem('uzat', { dk: 10 }, $('ekle-btn'))
  $('kilitle-btn').onclick = () => islem('kilitle', {}, $('kilitle-btn'))
  // Sayfa yenilendiyse bu QR ile açılmış tahtanın denetimi sürer (QR ikinci kez kullanılamaz).
  const suren = acikListe.find((x) => x.t === a.t && x.n === a.n)
  if (suren) { acildi(suren); acmaSor(); return }
  // v2.16: kod tahtaya elle yazıldıysa telefon bunu sorarak öğrenir (kilit 1.0.54+; eski tahta hep 'yanlis' der).
  // Tahta yalnız kodu yazan öğretmenin imzalı sorusuna 'tamam' der. En çok 5 dk, yalnız bu ekran öndeyken.
  const yokla = async () => {
    const bas = Date.now(), bekle = (ms) => new Promise((r) => setTimeout(r, ms))
    await bekle(6000)
    while (burada() && !acmaAcik && Date.now() - bas < 5 * 60000) {
      if (navigator.onLine && document.visibilityState === 'visible' && !$('ac-btn').disabled) {
        const r = await tahtayaGonder(a, { t: 'ogretmen-islem', ac: islemIstegiYap(o.sertifika, a.t, a.n, { islem: 'durum', sira: ++yoklama }, gizli) })
        if (!burada() || acmaAcik) return
        if (r && r.sonuc === 'tamam' && !r.kilitli) { const x = acikEkle(a, o.ad, r.kalanSn, r.tahta, r.dosya); x.sira = yoklama; acikKaydet(); $('sifirla').hidden = true; not(''); acildi(x); return }
      }
      await bekle(5000)
    }
  }
  yokla()
  if (!navigator.onLine) { $('sec').hidden = true; $('durum').textContent = 'İnternet yok'; $('kod-kutu').hidden = false; return }
  $('sec').hidden = false; $('kod-kutu').hidden = false   // v2.15: kod internet olsa da hemen görünür
  const dkYaz = () => { $('sure-dk').textContent = dk + ' dk' }
  dkYaz()
  $('sure-az').onclick = () => { dk = sureAdim(dk, -1); dkYaz() }
  $('sure-cok').onclick = () => { dk = sureAdim(dk, 1); dkYaz() }
  $('ac-btn').onclick = async () => {
    $('ac-btn').disabled = true; $('durum').textContent = 'Tahta açılıyor…'
    const r = await tahtayaGonder(a, { t: 'ogretmen-ac', ac: acIstegiYap(o.sertifika, a.t, a.n, gizli, dk) })
    if (r && r.sonuc === 'acildi') {
      const x = acikEkle(a, o.ad, r.kalanSn === undefined ? dk * 60 : r.kalanSn, r.tahta, r.dosya)
      x.sira = yoklama; acikKaydet()   // tahta daha küçük sırayı eski sanıp reddeder
      if (burada()) acildi(x); else if (ekran === 'ana-ekran') acikCiz()
      return
    }
    if (!burada()) return
    $('ac-btn').disabled = false
    $('durum').textContent = r && r.sonuc === 'yanlis' ? 'Bu QR kullanılmış ya da erişiminiz kapalı' : 'Tahtaya ulaşılamadı'
    if (r && r.sonuc === 'yanlis') {
      $('sec').hidden = true; not('Tahtada QR yenilendiyse tekrar okutun.')
      if (!(await kayitKontrol(kimlik, a)) && burada()) $('sifirla').hidden = false
    }
  }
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
// v2.8: iPhone Safari'de ve uygulama içi tarayıcıda davet açılmaz (kayıt ana ekrandaki uygulamaya geçmezdi); önce yol gösterilir.
const kurulu = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|meta-external|Headless|preview|WhatsApp|TelegramBot|Discord|Slack|Twitter|LinkedIn/i.test(navigator.userAgent) || navigator.webdriver === true
const ORTAM = ortamTuru(navigator.userAgent, kurulu(), navigator.maxTouchPoints || 0)
const kalici = () => { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}) } catch (e) {} }
async function baglantiKopyala(dugme) {
  try { await navigator.clipboard.writeText(location.href); dugme.textContent = '✓ Kopyalandı' } catch (e) { dugme.textContent = 'Kopyalanamadı: adres çubuğundan kopyalayın' }
}
const kayitliMi = (k) => Object.keys(k.okullar || {}).some((o) => k.okullar[o].durum === 'onayli')
const adresTemizle = () => { try { history.replaceState(null, '', location.pathname) } catch (e) {} }
// v2.10: iPhone/iPad Safari'de ana ekran simgesi davet kodlu adresle açılsın (yapıştırma gerekmesin).
// Manifest'in sabit start_url'i kaldırılır; iOS simgeye o anki adresi yazar. Kod hem sorguda hem # içinde durur
// (iOS # kısmını korumazsa sorgudan okunur). Uygulama daveti işleyince adres temizlenir.
// v2.11: manifest ac.html'de iOS davetli açılışta hiç eklenmez. Yedek: kod 2 saat çereze yazılır
// (iOS ana ekrana eklerken Safari çerezlerini uygulamaya kopyalayabilir).
const DAVET_CEREZ = 'ac-davet'
function simgeyeDavet(kod) {
  try { history.replaceState(null, '', location.pathname + '?d=' + kod + '#d=' + kod) } catch (e) {}
  const m = document.querySelector('link[rel="manifest"]')
  if (m) m.remove()
  try { document.cookie = DAVET_CEREZ + '=' + kod + '; max-age=7200; path=/; secure; samesite=strict' } catch (e) {}
}
const cerezDavet = () => { const m = /(?:^|;\s*)ac-davet=([A-Za-z0-9_-]{22})/.exec(document.cookie || ''); return m ? m[1] : null }
const cerezSil = () => { try { document.cookie = DAVET_CEREZ + '=; max-age=0; path=/; secure; samesite=strict' } catch (e) {} }
async function davetIsle(k, kod, burada = false) {
  goster('davet'); $('ana-don').hidden = true   // davet işlenirken sayfadan ayrılınmasın
  for (const x of ['davet-ios', 'davet-gomulu', 'davet-kur', 'davet-tamamla']) $(x).hidden = true
  $('davet-tani2').textContent = ''
  const yaz = (durum, ipucu, tamam) => { $('ana-don').hidden = false; $('davet-durum').textContent = durum; $('davet-durum').className = 'buyuk' + (tamam ? ' tamam' : ''); $('davet-ipucu').textContent = ipucu || '' }
  if (ORTAM === 'gomulu') {
    yaz('Tarayıcıda açın', 'Bu bağlantı bir uygulamanın içinde açıldı; kayıt burada saklanmaz. Bağlantıyı kopyalayıp Chrome\'a (iPhone\'da Safari\'ye) yapıştırın ya da sağ üstteki menüden "Tarayıcıda aç"ı seçin.')
    $('davet-gomulu').hidden = false; $('davet-kopyala2').onclick = () => baglantiKopyala($('davet-kopyala2')); return
  }
  // v2.12: iPhone/iPad ana ekran uygulamasında davet ancak dokununca işlenir. iPadOS simgeyi eklerken sayfayı
  // arka planda açıp daveti tüketiyor (kayıt kalıcı depoya geçmiyor) olabilir; dokunma bunu engeller.
  // v2.13: her cihazda dokunma şartı. Instagram vb. bağlantı önizlemesi sayfayı arka planda açıp daveti tüketiyordu
  // (iPad'de gerçek kod 404 döndü). Bot / önizleme tarayıcısında hiçbir şey yapılmaz.
  if (BOT) return
  if (ORTAM !== 'ios-tarayici' && !burada) {
    yaz('Davet bulundu', 'Kaydı bu cihaza almak için dokunun.')
    $('davet-tamamla').hidden = false; $('davet-tamamla').onclick = () => davetIsle(k, kod, true)
    return
  }
  if (ORTAM === 'ios-tarayici' && !burada) {
    yaz('Kilit-Pano\'yu ana ekrana ekleyin', 'iPhone ve iPad\'de kayıt ana ekrandaki uygulamada yapılır. Davet bu sayfada kullanılmaz; uygulama ilk açılışta kendisi kullanır.')
    $('davet-ios').hidden = false; $('kur-kutu').hidden = true
    simgeyeDavet(kod)
    $('davet-kopyala').onclick = () => baglantiKopyala($('davet-kopyala'))
    $('davet-burada').onclick = () => davetIsle(k, kod, true)
    return
  }
  $('davet-durum').textContent = 'Davet açılıyor…'; $('davet-ipucu').textContent = ''
  try {
    const id = await davetKimligi(kod), yol = BELGE_KOK + 'davetler/' + id + '?key=' + API_ANAHTARI
    const r = await fetch(yol, { cache: 'no-store' })
    if (r.status === 404 || r.status === 403) cerezSil()
    if ((r.status === 404 || r.status === 403) && kayitliMi(k)) { adresTemizle(); return anaEkran(k) }   // simge eski davetle açıldı
    if (r.status === 404 || r.status === 403) {
      yaz('Bu davet kullanılmış ya da iptal edilmiş', 'Yeni bağlantı için yöneticiye başvurun.')
      $('davet-tani2').textContent = 'Tanı: kod …' + kod.slice(-4) + ' · kaynak ' + DAVET_KAYNAK + ' · HTTP ' + r.status + ' · ' + ORTAM + ' · ' + SURUM
      return
    }
    if (!r.ok) throw new Error(String(r.status))
    const ic = await davetAc(firestoreOku(await r.json()), kod)
    if (!ic) return yaz('Davet açılamadı', 'Bağlantının tamamını kopyaladığınızdan emin olun.')
    k.okullar[ic.okul] = { davet: true, ad: ic.ad, durum: 'onayli', no: ic.no, sertifika: ic.sertifika, turetilmis: ic.turetilmis, imzaGizli: ic.imzaGizli }
    if (!kaydet(k)) return yaz('Kaydedilemedi', 'Gizli sekmede değil, normal tarayıcıda açın.')
    kalici()
    adresTemizle(); cerezSil()
    await fetch(yol, { method: 'DELETE' }).catch(() => {})
    let ek = ''
    if (!kurulu()) {
      if (ORTAM === 'ios-tarayici') ek = ' Bu kayıt yalnız Safari\'de geçerli; iPhone 7 gün açılmayan sitenin verisini silebilir. Ana ekrana eklerseniz yöneticiden yeni bağlantı isteyin.'
      else if (kurOlayi) { $('davet-kur').hidden = false; ek = ' Her seferinde kolayca açmak için şimdi ana ekrana ekleyin.' }
      else if (ORTAM === 'android') ek = ' Ana ekrana eklemek için tarayıcı menüsünden (⋮) "Ana ekrana ekle"yi seçin.'
    }
    yaz('✓ Hazırsınız', ic.ad + ': tahtadaki "Öğretmen kodu" düğmesine basıp QR\'ı telefon kamerasıyla okutun, tahta açılır.' + ek, true)
  } catch (e) { yaz('İnternet yok', 'İnternete bağlanınca bu bağlantıyı yeniden açın.') }
}
$('davet-kur').onclick = async () => { if (!kurOlayi) return; kurOlayi.prompt(); await kurOlayi.userChoice.catch(() => {}); kurOlayi = null; $('davet-kur').hidden = true; $('kur-kutu').hidden = true }

// Ana ekrandaki uygulamada davet: panodan yapıştır ya da kutuya yaz (iPhone'da Safari'de kopyalanan bağlantı).
$('yapistir').onclick = async () => {
  let t = ''
  try { t = await navigator.clipboard.readText() } catch (e) {}
  const kod = davetMetniCoz(t)
  if (kod) { location.hash = 'd=' + kod; return }
  not('Panoda davet bağlantısı bulunamadı. Bağlantıyı aşağıdaki kutuya yapıştırın.'); $('davet-metin').focus()
}
const davetGit = () => { const kod = davetMetniCoz($('davet-metin').value); if (kod) location.hash = 'd=' + kod; else not('Bu bir davet bağlantısı değil. Bağlantının tamamını yapıştırın.') }
$('davet-git').onclick = davetGit
$('davet-metin').onkeydown = (e) => { if (e.key === 'Enter') davetGit() }

// Ana ekran (adressiz açılış, ör. ana ekran simgesi): sayfanın kendi QR okuyucusu ve kısa kodla açma.
function anaEkran(k) {
  goster('ana-ekran'); acikCiz(); acikSor()
  const kayitli = Object.keys(k.okullar).map((o) => k.okullar[o]).filter((o) => o.durum === 'onayli')
  const ad = kayitli.length ? kayitli[0].ad || '' : ''
  $('ana-merhaba').hidden = !ad
  $('ana-ad').textContent = ad
  $('ana-harf').textContent = ad.trim().split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr')
  $('ana-kim').className = 'durum-cip' + (kayitli.length ? ' kayitli' : '')
  $('ana-kim').textContent = kayitli.length ? (kayitli.length > 1 ? kayitli.length + ' okul için kayıtlı' : 'Bu telefon kayıtlı, tahtaları açabilir') : 'Bu telefon henüz kayıtlı değil. Tahtadaki QR\'ı okutun ya da davet bağlantınızı açın.'
  $('davet-yapistir').hidden = kayitli.length > 0
  // Tanı (v2.11): ana ekran uygulaması hangi adresle açıldı, çerez geldi mi (kod gösterilmez)
  $('davet-tani').textContent = kurulu() ? 'Açılış: ' + ilkAdres.replace(/[A-Za-z0-9_-]{22}/g, '•••') + ' · çerez ' + (cerezDavet() ? 'var' : 'yok') + ' · ' + SURUM : ''
  $('qr-ac').onclick = () => qrOkut()
  $('kisa-ac').onclick = () => kisaIle(k)
  $('kisa-cevap').hidden = true
  // v2.15: 6. hane yazılınca internetsiz kod hemen çıkar. v2.16: tahta da hemen aranır.
  $('kisa-kod').oninput = () => { $('kisa-cevap').hidden = true; const kod = $('kisa-kod').value.replace(/\D/g, ''); if (kod.length !== 6) return; kisaCevap(k, kod); if (navigator.onLine && kayitliMi(k) && !$('kisa-ac').disabled) kisaIle(k) }
  $('kisa-kod').onkeydown = (e) => { if (e.key === 'Enter') kisaIle(k) }
}

// Ana sayfaya dönüş: adresteki QR / davet bilgisi silinir ki sayfa yenilenince ana sayfada kalsın.
$('ana-don').onclick = () => {
  clearInterval(bekleZaman); not('')
  try { history.replaceState(null, '', location.pathname) } catch (e) {}
  anaEkran(kimlik); window.scrollTo(0, 0)
}

// İnternetsiz ve kamerasız (v2.9, tahta 1.0.38+): 6 haneli koddan bu telefonun 6 haneli kodu. Hesap telefonda yapılır.
// Telefon hangi okulda olduğunu bilemez; birden çok okula kayıtlıysa her okulun kodu adıyla yazılır.
async function kisaCevap(k, kod) {
  const kutu = $('kisa-kodlar'), l = []
  for (const okul of Object.keys(k.okullar)) {
    const o = k.okullar[okul]
    if (o.durum !== 'onayli' || !o.turetilmis) continue
    try { l.push([okul, await kisaOgretmenKodu(b64coz(o.turetilmis), o.no, okul, kod)]) } catch (e) {}
  }
  if (!l.length || $('kisa-kod').value.replace(/\D/g, '') !== kod) return false
  kutu.textContent = ''
  l.forEach(([okul, c]) => {
    if (l.length > 1) { const b = document.createElement('small'); b.className = 'kisa-okul'; b.textContent = okulEtiketi(okul); kutu.append(b) }
    const d = document.createElement('div'); d.className = 'kisa-8'; d.textContent = kodAyir(c); kutu.append(d)
  })
  $('kisa-cevap').hidden = false
  return true
}

// Kamerası QR okumayan telefon: tahtadaki 6 haneli kodla yedek hatta tahtanın QR bilgisini iste.
async function kisaIle(k) {
  const kod = $('kisa-kod').value.replace(/\D/g, '')
  if (kod.length !== 6) return not('Tahtadaki 6 haneli kodu yazın.')
  if (!navigator.onLine) {
    const uretildi = await kisaCevap(k, kod)
    return not(uretildi ? '' : 'Bu telefon henüz kayıtlı değil. Kayıt için internet gerekir.')
  }
  $('kisa-ac').disabled = true; not('Tahta aranıyor…')
  kisaCevap(k, kod)
  const kutu = 'ogr-' + rastgeleKimlik(8), dur = new AbortController(), z = setTimeout(() => dur.abort(), 12000)
  try {
    const cevap = fetch(ROLE + kutu, { signal: dur.signal, cache: 'no-store' }).then((r) => r.json())
    fetch(ROLE + 'kisa-' + kod, { method: 'POST', signal: dur.signal, body: JSON.stringify({ kimden: kutu, m: { t: 'kisa-merhaba' } }) }).catch(() => {})
    const m = (await cevap).m
    const q = m && m.t === 'kisa-bilgi' && m.qr
    const a = q && adresCoz('#t=' + encodeURIComponent(q.t) + '&n=' + encodeURIComponent(q.n) + '&p=' + encodeURIComponent(q.p) + '&o=' + encodeURIComponent(q.o) + (q.d ? '&d=' + encodeURIComponent(q.d) : ''))
    if (!a) throw new Error('bilgi')
    if (ekran !== 'ana-ekran' || $('kisa-kod').value.replace(/\D/g, '') !== kod) return   // bu arada başka ekrana geçildi ya da kod değişti
    a.kisa = kod; not(''); basla(k, a)
  } catch (e) {
    const uretildi = await kisaCevap(k, kod)
    if (ekran === 'ana-ekran') not(uretildi ? 'Tahtaya internetten ulaşılamadı. Yukarıdaki 6 haneli kodu tahtaya yazın.' : 'Tahta bulunamadı. Kodu kontrol edin; tahtada kod değiştiyse yenisini yazın.')
  } finally { clearTimeout(z); dur.abort(); $('kisa-ac').disabled = false }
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
      if (u && u.origin === location.origin && /\/ac$/.test(u.pathname) && (adresCoz(u.hash) || davetKoduCoz(u.hash) || dosyaAdresCoz(u.hash))) { tarayiciKapat(); location.hash = u.hash; return }
      $('tarayici-not').textContent = 'Bu bir Kilit-Pano QR\'ı değil'
    }
    await new Promise((r) => setTimeout(r, 250))
  }
}

// Ana ekrana ekleme önerisi (Android: tarayıcının kurulum penceresi; iPhone: Paylaş → Ana Ekrana Ekle).
let kurOlayi = null
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); kurOlayi = e; if (!kurulu()) $('kur-kutu').hidden = false })
$('kur').onclick = async () => { if (!kurOlayi) return; kurOlayi.prompt(); await kurOlayi.userChoice.catch(() => {}); kurOlayi = null; $('kur-kutu').hidden = true }
const kimlik = kimlikYukle()
if (Object.keys(kimlik.okullar || {}).length) kalici()
// iPhone Safari: ana ekrana eklenen uygulama Safari'deki kaydı görmez; kayıtlıysa yeni bağlantı gerektiği söylenir.
if (ORTAM === 'ios-tarayici') {
  $('kur-kutu').hidden = false; $('kur').hidden = true
  $('kur-ipucu').textContent = Object.keys(kimlik.okullar || {}).length
    ? 'Ana ekrana eklemek için: Paylaş → Ana Ekrana Ekle. iPhone/iPad kaydı uygulamaya taşımaz: yöneticiden yeni davet bağlantısı isteyin, Safari\'de açıp oradan ana ekrana ekleyin.'
    : 'Davet bağlantınızı Safari\'de açın ve o sayfadan Paylaş → Ana Ekrana Ekle deyin. Uygulama kayıtlı açılır.'
}
// Ana ekran uygulaması kayıtsız ve adreste kod yoksa çerezdeki davet denenir (iOS).
const ilkAdres = location.pathname + location.search + location.hash
const davetKodu = davetKoduCoz(location.hash) || davetSorguCoz(location.search) || (kurulu() && !kayitliMi(kimlik) ? cerezDavet() : null)
const DAVET_KAYNAK = davetKoduCoz(location.hash) ? 'adres#' : davetSorguCoz(location.search) ? 'adres?' : davetKodu ? 'çerez' : 'yok'
const adres = adresCoz(location.hash)
if (davetKodu) davetIsle(kimlik, davetKodu)
else if (adres) basla(kimlik, adres)
else if (dosyaAdresCoz(location.hash)) { const f = dosyaAdresCoz(location.hash); dosyaAc(f, tahtaAdi(f.t, f.o)) }
else if (!location.hash || location.hash === '#') { if (location.search) adresTemizle(); anaEkran(kimlik) }
else goster('bozuk')
// Sayfa açıkken yeni bir QR ya da davet bağlantısı açılırsa (yalnız # değişir) baştan yükle.
// Yarım dosya bekliyorsa yenilenmez: yenilenen sayfa seçilen dosyayı kaybeder, tahta açılınca sürdüremezdi (v2.15).
window.addEventListener('hashchange', () => {
  const a = adresCoz(location.hash), f = dosyaAdresCoz(location.hash)
  if (!dosyaBekliyor() || !(a || f)) return location.reload()
  not(''); window.scrollTo(0, 0)
  if (a) basla(kimlik, a); else dosyaAc(f, tahtaAdi(f.t, f.o))
})
if ('serviceWorker' in navigator) navigator.serviceWorker.register('ac-sw.js', { scope: './ac' }).catch(() => {})

// Yeni sürüm yayınlandıysa sayfa kendini yeniler (açılışta ve uygulamaya her dönüşte). Aynı sürüm için bir kez.
async function surumKontrol() {
  if (!navigator.onLine || dosyaSuruyor() || dosyaBekliyor()) return
  try {
    const benim = betikAdresi(document.documentElement.outerHTML)
    const yayin = betikAdresi(await (await fetch(location.pathname, { cache: 'no-store' })).text())
    if (!benim || !yayin || benim === yayin) return
    if (sessionStorage.getItem('ac-yenilendi') === yayin || dosyaSuruyor() || dosyaBekliyor()) return
    sessionStorage.setItem('ac-yenilendi', yayin); location.reload()
  } catch (e) {}
}
surumKontrol()
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { surumKontrol(); if (ekran === 'ana-ekran') acikSor(); else if (ekran === 'acma') acmaSor() } })
