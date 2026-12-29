// Dosya gönder / al (/ac v2.14): açık tahtaya şifreli hat kurar. Dosya telefondan tahtadaki Gelen klasörüne gider,
// tahtadan gelen dosya bu telefona iner. Kopunca kaldığı yerden sürer. Mehmet Karadeniz, 2026-2027
import { dosyaIstegiYap, odaAdi, odaAnahtari, tekUret } from '../tahta/dosya.js'
import { Aktarim, aktarimKimligi } from '../tahta/aktarim.js'
import { hatKur, iceSunuculari, HAT_PARCA } from '../tahta/hat.js'
import { boyutYazi, dosyaHata, yarimCoz } from './mantik.js'

const ORT = import.meta.env || {}
export const ROLE_KOK = ORT.VITE_ROLE_KOK || 'https://ppng.io/'
const PEER = ORT.VITE_PEER ? JSON.parse(ORT.VITE_PEER) : {}
const YEDEK_AZAMI = 100 * 1024 * 1024, GELEN_AZAMI = 500 * 1024 * 1024, YENIDEN_MS = 25000
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const $ = (s) => document.getElementById(s)

let d = null   // sayfadaki tek dosya oturumu: { t, akt, hat, bagli, ... }
let ekranKilidi = null
async function ekranTut(ac) {
  try {
    if (ac && !ekranKilidi && navigator.wakeLock && document.visibilityState === 'visible') { ekranKilidi = await navigator.wakeLock.request('screen'); ekranKilidi.addEventListener('release', () => { ekranKilidi = null }) }
    else if (!ac && ekranKilidi) await ekranKilidi.release()
  } catch (e) {}
}
// Aktarım sürerken sayfa kendini yenilemesin (yeni sürüm denetimi buna bakar).
export const dosyaSuruyor = () => !!d && !!d.hat && d.suren.size > 0
// Tahta kilitlenince telefondan gönderilen yarım dosya bu sayfada bekler; sayfa yenilenirse seçim kaybolur.
export const dosyaBekliyor = (t) => !!d && (t === undefined || d.a.t === t) && [...d.suren].some((x) => x.startsWith('giden'))

// Sayfa kapanırsa tarayıcı dosyayı bırakır: biten kadar adı saklanır ki aynı dosyanın yeniden seçilmesi istensin.
const YARIM = 'ac-yarim'
const yarimOku = () => { try { return yarimCoz(localStorage.getItem(YARIM), Date.now()) } catch (e) { return [] } }
const yarimYaz = (l) => { try { localStorage.setItem(YARIM, JSON.stringify(l.slice(-20))) } catch (e) {} }
export const yarimAdlar = (t) => yarimOku().filter((x) => x.t === t && !(d && d.a.t === t && d.suren.has('giden' + x.id))).map((x) => x.ad)
function yarimGoster() {
  const l = d ? yarimAdlar(d.a.t) : []
  $('dosya-yarim').hidden = !l.length; $('dosya-yarim').textContent = l.length ? 'Yarım kaldı: ' + l.join(', ') + '. Aynı dosyayı yeniden seçin, kaldığı yerden sürer.' : ''
}

const satirlar = new Map()
function satir(o) {
  const n = o.yon + o.id
  if (satirlar.has(n)) return satirlar.get(n)
  const li = document.createElement('li'), ad = document.createElement('b'), alt = document.createElement('small'), p = document.createElement('progress'), dg = document.createElement('div')
  ad.textContent = (o.yon === 'gelen' ? '↓ ' : '↑ ') + o.ad; p.max = 1; p.value = 0; dg.className = 'ikili'
  li.append(ad, alt, p, dg); $('dosya-liste').prepend(li)
  const s = { li, alt, p, dg }; satirlar.set(n, s); return s
}
function dugme(yazi, f, sinif) { const b = document.createElement('button'); b.type = 'button'; b.className = sinif || 'ikinci'; b.textContent = yazi; b.onclick = f; return b }
function olay(o) {
  if (!d) return
  const s = satir(o), n = o.yon + o.id
  const suruyor = o.tur === 'sirada' || o.tur === 'basladi' || o.tur === 'ilerleme' || o.tur === 'bekliyor'
  if (suruyor) d.suren.add(n); else d.suren.delete(n)
  if (o.yon === 'giden' && o.tur !== 'ilerleme' && o.tur !== 'bekliyor') {
    const l = yarimOku().filter((x) => x.t !== d.a.t || x.id !== o.id)
    if (suruyor) l.push({ t: d.a.t, id: o.id, ad: o.ad, zaman: Date.now() })
    yarimYaz(l); yarimGoster()
  }
  ekranTut(d.suren.size > 0); $('dosya-acik').hidden = !d.suren.size
  if (o.tur === 'sirada') s.alt.textContent = 'Sırada'
  if (o.tur === 'basladi' || (o.tur !== 'ilerleme' && suruyor && !s.dg.firstChild)) { s.p.hidden = false; s.alt.className = ''; s.dg.replaceChildren(dugme('İptal', () => d && d.akt.iptal(o.id))) }
  if (o.tur === 'basladi' || o.tur === 'ilerleme') { s.p.value = o.boyut ? o.n / o.boyut : 1; s.alt.textContent = boyutYazi(o.n) + ' / ' + boyutYazi(o.boyut) }
  if (o.tur === 'bekliyor') s.alt.textContent = 'Bekliyor, bağlanınca kaldığı yerden sürecek'
  if (suruyor) return
  s.p.hidden = true; s.dg.replaceChildren(); satirlar.delete(n)
  if (o.tur === 'iptal') s.alt.textContent = 'İptal edildi'
  if (o.tur === 'hata') { s.alt.textContent = dosyaHata(o.kod); s.alt.className = 'hata-yazi' }
  if (o.tur === 'bitti') {
    s.alt.textContent = boyutYazi(o.boyut) + (o.yon === 'giden' ? ' · Tahtada, Gelen klasöründe' : '')
    if (o.yon === 'gelen') indirilir(s, o)
  }
}
function indirilir(s, o) {
  const f = o.sonuc, a = document.createElement('a')
  a.href = URL.createObjectURL(f); a.download = o.ad; a.textContent = 'İndir'; a.className = 'ana dugme-bag'; s.dg.append(a)
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) s.dg.append(dugme('Paylaş', () => navigator.share({ files: [f] }).catch(() => {}))) } catch (e) {}
}
// Tarayıcı diske parça parça yazamaz: gelen dosya bitene kadar bellekte birikir.
const bellekDepo = async ({ ad, tur }) => {
  let p = []
  return { var: 0, yaz: async (v) => { p.push(v.slice()) }, bitir: async () => { const f = new File(p, ad, { type: tur || 'application/octet-stream' }); p = []; return f }, birak: async () => {}, sil: async () => { p = [] } }
}

// Android aynı dosyayı her seçişte başka tarihle verebilir: tarih yerine baştan, ortadan ve sondan 64 KB'a bakılır.
async function dosyaOrnegi(f) {
  const P = 65536, orta = Math.max(0, Math.floor(f.size / 2) - P / 2)
  return new Uint8Array(await new Blob([f.slice(0, P), f.slice(orta, orta + P), f.slice(Math.max(0, f.size - P))]).arrayBuffer())
}

function durumYaz(yazi, tamam) { $('dosya-durum').textContent = yazi; $('dosya-durum').className = 'buyuk' + (tamam ? ' tamam' : '') }
const yenidenGoster = (v) => { $('dosya-yeniden').hidden = !v }

function hatBirak(x) { clearTimeout(x.zaman); if (x.hat) { const h = x.hat; x.hat = null; h.kapat() } x.bagli = false; x.akt.baglantiDegisti(null) }

async function bagla(x) {
  const no = ++x.no, guncel = () => d === x && x.no === no
  x.panel = false; hatBirak(x); yenidenGoster(false); durumYaz('Tahtaya bağlanıyor…')
  const tek = tekUret()
  const r = await x.gonder({ t: 'ogretmen-dosya', ac: dosyaIstegiYap(x.o.sertifika, x.a.t, x.a.n, tek, x.gizli) })
  if (!guncel()) return
  if (!r || r.t !== 'ogretmen-dosya-sonuc' || r.sonuc !== 'tamam') {
    durumYaz(!r ? 'Tahtaya ulaşılamadı' : r.sonuc === 'hata' ? 'Tahtada dosya penceresi açılamadı' : 'Tahta kabul etmedi')
    $('dosya-ipucu').textContent = r && r.sonuc === 'yanlis' ? 'Tahta kilitlenmiş ya da QR\'ın süresi dolmuş olabilir. Tahtada Dosya\'ya yeniden basıp QR\'ı okutun.' : ''
    yenidenGoster(true)
    // Yanıt gelmediyse (telefon uyudu, ağ değişti) kendiliğinden yeniden dener; tahta reddettiyse denemez.
    if (!r && x.bos < 6) { x.bos++; x.zaman = setTimeout(() => { if (guncel()) bagla(x) }, 5000 * x.bos) }
    x.kopuk = !r; return
  }
  x.bos = 0; x.kopuk = false
  if (r.tahta) $('dosya-tahta').textContent = r.tahta
  const anahtar = await odaAnahtari(b64coz(x.o.turetilmis), x.a.t, x.a.n, tek), oda = await odaAdi(anahtar)
  let Peer = null, ice = []
  try { const m = await import('peerjs'); Peer = m.Peer || m.default; if (!ORT.VITE_PEER) ice = await iceSunuculari() } catch (e) {}
  if (!guncel()) return
  const yenile = () => { clearTimeout(x.zaman); x.zaman = setTimeout(() => { if (guncel() && !x.bagli) bagla(x) }, YENIDEN_MS + 20000) }
  const h = x.hat = hatKur({ Peer, oda, anahtar, taraf: 'telefon', peerSunucular: [PEER], roleKok: ROLE_KOK, ice, olay: (o) => {
    if (!guncel() || x.hat !== h) return
    if (o.tur === 'veri') { if (o.m.t === 'kapandi') return kapandi(x, o.m.neden, o.m.donecek === true); x.akt.veriGeldi(o.m); return }
    x.bagli = o.tur === 'bagli'
    if (x.bagli) {
      x.panel = false; yenidenGoster(false)
      clearTimeout(x.zaman); x.akt.parca = HAT_PARCA[o.yol]; x.yavas = o.yol === 'role'; x.akt.kalanAzami = x.yavas ? YEDEK_AZAMI : Infinity
      durumYaz('✓ Bağlı', true); $('dosya-ipucu').textContent = x.yavas ? 'Yavaş bağlantı, dosya başına en çok 100 MB. Telefon okul Wi-Fi\'sindeyse daha hızlı olur.' : ''
      x.akt.baglantiDegisti((m) => h.gonder(m))
    } else if (x.panel) x.akt.baglantiDegisti(null)
    else { x.akt.baglantiDegisti(null); durumYaz('Bağlantı koptu, yeniden bağlanıyor…'); yenile() }
  } })
  yenile()
}
function kapandi(x, neden, donecek) {
  // Panel araya girdi (kilit 1.0.54+): hat kapatılmaz, tahta panelin işi bitince odayı yeniden açar.
  if (neden === 'devir' && donecek) { x.panel = true; clearTimeout(x.zaman); durumYaz('Yönetici dosya gönderiyor'); $('dosya-ipucu').textContent = 'Bitince kendiliğinden yeniden bağlanır, yarım kalan dosya sürer.'; yenidenGoster(true); return }
  if (neden === 'devir') { x.no++; hatBirak(x); durumYaz('Tahtaya başkası bağlandı'); $('dosya-ipucu').textContent = 'Onun işi bitince yeniden bağlanabilirsiniz, yarım kalan dosya sürer.'; yenidenGoster(true); return }
  x.no++; hatBirak(x); durumYaz('Tahta kilitlendi'); yenidenGoster(false); $('dosya-sec').disabled = true; $('dosya-acik').hidden = true
  $('dosya-ipucu').textContent = x.suren.size ? 'Bu sayfayı kapatmadan tahtayı yeniden açın, dosya kaldığı yerden sürer.' : 'Dosya göndermek için tahtayı yeniden açın.'
}

// a: { t, n, p, o } açık tahta ya da Dosya QR'ı; o: telefonun o okuldaki kaydı; gonder: tahtaya yedek hattan tek mesaj.
export function dosyaBaslat({ a, o, gizli, ad, gonder }) {
  $('dosya-tahta').textContent = ad || ''; $('dosya-sec').disabled = false
  if (d && d.a.t === a.t && d.a.n === a.n && (d.bagli || d.hat)) return
  const eski = d
  if (eski) { eski.no++; hatBirak(eski) }
  // Aynı tahtaya yeniden bağlanılıyorsa bekleyen dosyalar sürer; başka tahtaysa bırakılır.
  const ayni = eski && eski.a.t === a.t
  if (eski && !ayni) { eski.akt.birak(); satirlar.clear(); $('dosya-liste').textContent = '' }
  d = { a, o, gizli, gonder, no: 0, bos: 0, kopuk: false, hat: null, bagli: false, yavas: false, zaman: null, suren: ayni ? eski.suren : new Set(), akt: ayni ? eski.akt : new Aktarim({ depoAc: bellekDepo, azami: GELEN_AZAMI, olay }) }
  $('dosya-ipucu').textContent = ''; yarimGoster(); bagla(d)
}
if (typeof document !== 'undefined' && $('dosya-sec')) {
  $('dosya-yeniden').onclick = () => d && bagla(d)
  $('dosya-sec').onclick = () => $('dosya-girdi').click()
  $('dosya-girdi').onchange = async (e) => {
    const l = [...e.target.files]; e.target.value = ''
    for (const f of l) {
      const x = d
      if (!x) return
      let ilk
      try { ilk = await dosyaOrnegi(f) } catch (h) { olay({ tur: 'hata', yon: 'giden', id: f.name, ad: f.name, boyut: f.size, kod: 'okunamadi' }); continue }
      const id = await aktarimKimligi({ ad: f.name, boyut: f.size, degisme: 0, ilk })
      if (x.suren.has('giden' + id)) continue
      if (x.yavas && f.size > YEDEK_AZAMI && !x.akt.giden.size) $('dosya-ipucu').textContent = 'Yavaş bağlantıda büyük dosya gitmeyebilir (en çok 100 MB).'
      x.akt.dosyaGonder({ id, ad: f.name, boyut: f.size, tur: f.type, dilim: async (b, s) => new Uint8Array(await f.slice(b, s).arrayBuffer()) }).catch(() => {})
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !d) return; if (d.suren.size) ekranTut(true); if (d.hat && !d.bagli) d.hat.dene(); else if (d.kopuk) { d.bos = 0; bagla(d) } })
  window.addEventListener('online', () => { if (d && d.kopuk) { d.bos = 0; bagla(d) } })
  window.addEventListener('beforeunload', (e) => { if (dosyaSuruyor()) e.preventDefault() })
}
