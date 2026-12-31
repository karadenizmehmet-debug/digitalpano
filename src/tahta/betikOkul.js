// Kilit-Pano: kilitsiz (yalnız betikli) okul, v2.19. Mehmet Karadeniz, 2026-2027
// Panel okulun ayar paketini imzalar ve Firestore'a (betikPaket/<okul>) yazar. Tahtadaki betik (2.5.0+) açılışta bir kez
// okur, imzayı openssl ile denetler, sürüm yeniyse bir kez uygular, sonucu betikDurum/<okul>--<tahta>'ya yazar.
// Saf mantık: paket gövdesi, imza, kurulum dosyasına okul bilgisini gömme, durum satırları.
import { yerAl, yerBirak } from './hatSirasi.js'
import { teslimEdildi } from './teslim.js'
import { imzala } from './imza.js'
import { duzenModuOku } from './betik.js'
import { SIFIR_ADIMLARI, SIFIR_BETIK, AZAMI_UYANDIR, BETIK_ADIMLARI, macGecerli, DUZEN_MODLARI, duzenTemiz, yerImleriTemiz } from './protokol.js'

export const BETIKLI_SURUM = '2.5.0'
// Tahtaya özel paketi okuyan ilk betik (v2.20).
export const TAHTA_PAKET_BETIK = '2.6.0'
export const tahtaKimligi = (t) => typeof t === 'string' && /^[a-z0-9-]{3,60}$/.test(t)
// Firestore belge kimliği: okul paketi betikPaket/<okul>, tahta paketi betikPaket/<okul>--<tahta>.
export const paketKimligi = (okul, tahta = null) => tahta ? okul + '--' + tahta : okul
// Tahtadaki betik tahta paketini okur mu? Sürüm bilinmiyorsa hayır.
export const tahtaPaketDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, TAHTA_PAKET_BETIK) >= 0
export const AZAMI_PAKET_BETIK = 600 * 1024   // Firestore belgesi 1 MB; base64 ile ~800 KB
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s) }
const hex = (u) => Array.from(u, (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')
const surumMu = (s) => typeof s === 'string' && /^\d+\.\d+\.\d+$/.test(s)

// Betik dosyasının sürümü (ilk 1024 bayt).
export function betikDosyaSurum(metin) {
  if (typeof metin !== 'string' || !metin.startsWith('#!/bin/bash\n')) return null
  const m = /^SURUM="(\d+\.\d+\.\d+)"$/m.exec(metin.slice(0, 1024))
  return m ? m[1] : null
}

// Okul paketi. adimlar: beyaz listeden; yerImleri: null (değişmez) ya da liste; sistem: Pardus/ETAP güncellemesi.
// dosya: yeni betik (Uint8Array/ArrayBuffer) ya da null. Dönen nesnenin alanları Firestore'a metin olarak yazılır.
// tahta (v2.20, betik 2.6.0+): verilirse paket yalnız o tahtanındır (t: 'betik-tahta'), betikPaket/<okul>--<tahta>'ya yazılır.
// sistemZaman (v2.21, betik 2.7.0+): 'hemen' = zil gelince hemen; 'acilista' = zil gelince ertelenir, tahta açılırken yapılır.
export const SISTEM_ZAMANLARI = ['hemen', 'acilista']
export async function betikPaketYap({ okul, tahta = null, surum, adimlar = [], yerImleri = null, sistem = false, sistemZaman = 'acilista', duzen = null, otoGiris = null, sifirla = null, dosya = null, zaman = Date.now() }, gizli) {
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,45}$/.test(okul)) throw new Error('Okul kimliği geçersiz')
  if (tahta !== null && !tahtaKimligi(tahta)) throw new Error('Tahta kimliği geçersiz')
  if (!Number.isInteger(surum) || surum < 1) throw new Error('Paket sürümü geçersiz')
  if (!SISTEM_ZAMANLARI.includes(sistemZaman)) throw new Error('Sistem güncellemesi zamanı geçersiz')
  if (!Array.isArray(adimlar) || !adimlar.every((a) => BETIK_ADIMLARI.includes(a)) || new Set(adimlar).size !== adimlar.length) throw new Error('Adımlar geçersiz')
  let imler = null
  if (yerImleri !== null) { imler = yerImleriTemiz(yerImleri); if (!imler) throw new Error('Yer imleri geçersiz') }
  const govde = tahta === null
    ? { t: 'betik-okul', okul, surum, zaman, adimlar, yerImleri: imler, sistem: sistem === true, betik: null }
    : { t: 'betik-tahta', okul, tahta, surum, zaman, adimlar, yerImleri: imler, sistem: sistem === true, betik: null }
  if (govde.sistem) govde.sistemZaman = sistemZaman
  if (duzen !== null) { govde.duzen = duzenTemiz(duzen); if (!govde.duzen) throw new Error('Masaüstü düzeni geçersiz') }   // v2.48, betik 2.13.0+
  if (otoGiris !== null) { if (!['ac', 'kapat'].includes(otoGiris)) throw new Error('Otomatik giriş seçimi geçersiz'); govde.otoGiris = otoGiris }   // v2.50, betik 2.15.0+
  if (sifirla !== null) { if (tahta === null || !(['betik', 'fabrika'].includes(sifirla) || (Array.isArray(sifirla) && sifirla.length && sifirla.every((a) => SIFIR_ADIMLARI.includes(a))))) throw new Error('Sıfırlama yalnız tek tahtaya gönderilir'); govde.sifirla = sifirla }   // v2.55, betik 2.19.0+
  const alanlar = {}
  if (dosya) {
    const u = dosya instanceof Uint8Array ? dosya : new Uint8Array(dosya)
    if (!u.length || u.length > AZAMI_PAKET_BETIK) throw new Error('Betik 600 KB\'tan büyük olamaz')
    const s = betikDosyaSurum(new TextDecoder().decode(u.subarray(0, 1024)))
    if (!s) throw new Error('Bu dosya Tahta Ayar betiği değil')
    const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', u))
    govde.betik = { surum: s, sha256: hex(h), boyut: u.length }
    alanlar.dosya = b64(u)
  }
  if (!govde.adimlar.length && govde.yerImleri === null && !govde.sistem && !govde.betik && !govde.duzen && !govde.otoGiris && !govde.sifirla) throw new Error('Pakette yapılacak iş yok')
  return { zarf: JSON.stringify(imzala(govde, gizli)), ...alanlar }
}

// Otomatik oturum açmayı aç / kapat (v2.50): yalnız kilitsiz tahtada, kilitlide girişi kilit yönetir.
export const OTO_GIRIS_BETIK = '2.15.0'
export const otoGirisDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, OTO_GIRIS_BETIK) >= 0

// Tahtanın paneldeki adı (v2.30, betik 2.8.0+): tahtadaki Tahta Ayar penceresinde aynı ad görünsün.
// Ayrı belge (betikPaket/<okul>--<tahta>--ad): ad değişince tahtanın bekleyen ayar paketi ezilmez. Bilgisayar adı değişmez.
export const AD_BETIK = '2.8.0'
export const adDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, AD_BETIK) >= 0
export const adKimligi = (okul, tahta) => paketKimligi(okul, tahta) + '--ad'
// duzenModu (v2.52, betik 2.16.0+): masaüstü düzeninin genel ayarı aynı belgede gider, tahta ek okuma yapmaz.
export const DUZEN_MOD_BETIK = '2.16.0'
const MOD_IZ = '|duzen:'
export function betikAdPaketi({ okul, tahta, ad, duzenModu, zaman = Date.now() }, gizli) {
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,45}$/.test(okul) || !tahtaKimligi(tahta)) throw new Error('Okul ya da tahta kimliği geçersiz')
  const a = typeof ad === 'string' ? ad.trim() : ''
  if (!a || a.length > 60 || /[\x00-\x1f\x7f]/.test(a)) throw new Error('Tahta adı geçersiz')
  return { zarf: JSON.stringify(imzala({ t: 'betik-ad', okul, tahta, ad: a, zaman, ...(DUZEN_MODLARI.includes(duzenModu) ? { duzenModu } : {}) }, gizli)) }
}
// Adı henüz tahtaya gitmemiş kilitsiz tahtalar: [{ tahta, ad, betik }]. giden: ayar.betikAdGiden { '<okul>--<tahta>': ad }.
// Panelde adı verilmemiş tahta (bilgisayar adıyla görünen) gönderilmez.
export const gidecekAdlar = (ayar, okul, betikler, kilitAdlari = {}) => betikler
  .filter((x) => adDestekli(x.betik) && tahtaKimligi(x.tahta))
  .map((x) => {
    const giden = ((ayar && ayar.betikAdGiden) || {})[paketKimligi(okul, x.tahta)], bilir = surumKarsilastirBasit(x.betik, DUZEN_MOD_BETIK) >= 0
    const mod = duzenModuOku(ayar, okul, kilitKimligi(okul, x.tahta)), ozel = bilir && mod !== 'kilitli'   // kilitli: tahtanın varsayılanı
    // Adı verilmemiş tahtaya da ayar gitmeli: o zaman tahtanın kendi adı kullanılır.
    const ad = betikAdi(ayar, okul, { ...x, ad: '' }, kilitAdlari) || (ozel || (bilir && String(giden || '').includes(MOD_IZ)) ? x.ad : '')
    const iz = ad + (ozel ? MOD_IZ + mod : '')
    return { giden, iz, y: { tahta: x.tahta, betik: x.betik, ad, ...(bilir ? { duzenModu: mod, iz } : {}) } }
  })
  .filter((x) => x.y.ad && x.giden !== x.iz)
  .map((x) => x.y)

// Okulun masaüstü düzeni (v2.49, betik 2.14.0+): betikPaket/<okul>--masaustu. Yalnız panele yeni katılan kilitsiz tahta, bir kez okur.
export const duzenKimligi = (okul) => okul + '--masaustu'
// mod: genel ayar; pasifse yeni tahta düzen kurmaz.
export function betikDuzenPaketi({ okul, duzen, mod = 'kilitli', zaman = Date.now() }, gizli) {
  const kapali = mod === 'pasif', d = kapali ? null : duzenTemiz(duzen)
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,45}$/.test(okul)) throw new Error('Okul kimliği geçersiz')
  if (!d && !kapali) throw new Error('Masaüstü düzeni geçersiz')
  return { zarf: JSON.stringify(imzala({ t: 'betik-duzen', okul, duzen: d, zaman, mod }, gizli)) }
}

// Panelden indirilen kurulum dosyası: UZAK bölümüne okul ve panelin açık anahtarı yazılır (ikisi de gizli değil).
export function kurulumBetigiYap(metin, okul, acik) {
  const s = betikDosyaSurum(metin)
  if (!s) throw new Error('Bu dosya Tahta Ayar betiği değil')
  if (surumKarsilastirBasit(s, BETIKLI_SURUM) < 0) throw new Error('Betik v' + BETIKLI_SURUM + ' ya da sonrası olmalı (seçilen v' + s + ')')
  if (!/^[a-z0-9-]{1,45}$/.test(okul) || !/^[A-Za-z0-9+/]{43}=$/.test(acik)) throw new Error('Okul ya da anahtar geçersiz')
  const desen = /^# >>> UZAK >>>\n[\s\S]*?^# <<< UZAK <<<$/m
  if (!desen.test(metin)) throw new Error('Betikte UZAK bölümü yok')
  return metin.replace(desen, () => "# >>> UZAK >>>\nUZAK_OKUL='" + okul + "'\nUZAK_ANAHTAR='" + acik + "'\n# <<< UZAK <<<")
}
function surumKarsilastirBasit(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
  return 0
}

// Zil (v2.21, betik 2.7.0+): paket Firestore'a yazılınca tahtaların yedek hat kutusuna "cek" gönderilir.
// Tahtadaki dinleyici (tahta-ayar-dinle.service) zili alınca paketi hemen okur. Zil yalnız tetikler; içerik imzalı paketten gelir.
// Sunucu 200'ü alıcı gelmeden döner; teslim, yanıt gövdesi bitince olmuştur. sureMs içinde teslim edilmezse tahta kapalı
// ya da dinleyicisi yok sayılır: paketi bir sonraki açılışta uygular. Dönen: { [tahta]: true|false }.
export const ZIL_KOK = 'https://ppng.io/'
export const ZIL_BETIK = '2.7.0'
export const zilDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, ZIL_BETIK) >= 0
export const zilAdresi = (okul, tahta, kok = ZIL_KOK) => kok + 'tahta-ayar/' + paketKimligi(okul, tahta)
// govde 'selam' (v2.22): tahta yalnız teslim alır, iş yapmaz; teslim edildiyse tahta açık ve dinliyor demektir.
// Bir tahtanın kutusuna aynı anda iki gönderici bağlanamaz (hat 400 döner): panel kendi zillerini sıraya koyar, başka cihazla çarpışırsa
// kısa arayla yeniden dener (v2.70.3). Yoksa açık tahta bir "Açık" bir "Kapalı" görünüyordu.
const ZIL_SIRA = new Map(), CARPMA_AZAMI = 5
async function siraIle(ad, f) {
  const once = ZIL_SIRA.get(ad) || Promise.resolve(), is = once.then(f, f)
  ZIL_SIRA.set(ad, is); try { return await is } finally { if (ZIL_SIRA.get(ad) === is) ZIL_SIRA.delete(ad) }
}
export async function zilCal(okul, tahtalar, { getir = globalThis.fetch, sureMs = 9000, ayni = 4, kok = ZIL_KOK, govde = 'cek', carpMs = 800, oncelik = 2, bosMs = 0, biri = null } = {}) {
  const sonuc = {}, kuyruk = tahtalar.filter(tahtaKimligi)
  const bir = (t) => siraIle(okul + '--' + t, async () => {
    await yerAl(typeof oncelik === 'function' ? oncelik(t) : oncelik)
    const ac = new AbortController(), z = setTimeout(() => ac.abort(), sureMs)
    try {
      let r = null
      for (let i = 0; i < CARPMA_AZAMI; i++) {
        r = await getir(zilAdresi(okul, t, kok), { method: 'POST', body: govde, signal: ac.signal })
        if (r.status !== 400) break
        await new Promise((c) => setTimeout(c, carpMs))
        if (ac.signal.aborted) break
      }
      if (!r.ok) { sonuc[t] = false; return }
      sonuc[t] = await teslimEdildi(r, ac, typeof bosMs === 'function' ? bosMs(t) : bosMs)
    } catch (e) { sonuc[t] = false } finally { clearTimeout(z); yerBirak(); if (biri) biri(t, sonuc[t]) }
  })
  const isci = async () => { while (kuyruk.length) await bir(kuyruk.shift()) }
  await Promise.all(Array.from({ length: Math.min(ayni, kuyruk.length) }, isci))
  return sonuc
}

// Kilitsiz tahtalar açık mı (v2.87)? Her sonuç geldikçe biri(tahta, açık) ile bildirilir, kapalıların süresi beklenmez.
// İkinci tur: fişi çekilen tahtanın eski dinlemesi yedek hatta kısa süre açık kalır ve ilk selamı yutar, tahta açık sanılır.
// İkinci selamı yalnız gerçekten dinleyen tahta alır.
// bosMs (v2.88): dinleyen yoksa bu kadar beklenir; ikinci tur açık diyenleri sorduğu için daha sabırlıdır.
export const SELAM_MS = 5000, SELAM_BOS_MS = 500, SELAM_SABIR_MS = 1500
export async function selamTara(okul, tahtalar, { biri = () => {}, sureMs = SELAM_MS, ...ek } = {}) {
  const sor = (l, f, bos) => zilCal(okul, l, { govde: 'selam', sureMs, oncelik: 0.8, bosMs: SELAM_BOS_MS, ...ek, ...bos, biri: f })
  const r = await sor(tahtalar, biri), acik = Object.keys(r).filter((t) => r[t])
  return { ...r, ...(await sor(acik, (t, v) => { if (!v) biri(t, false) }, { bosMs: SELAM_SABIR_MS })) }
}

// Uzaktan başlatma (v2.41, betik 2.9.0+): "wol <imzalı istek>" zili. Tahta kendi MAC/ağ bilgisini tek kullanımlık yanıt
// kutusuna yazar; macler doluysa aynı ağdaki o tahtalara uyandırma paketi yollar. Firestore kullanılmaz.
export const WOL_BETIK = '2.9.0'
export const wolDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, WOL_BETIK) >= 0
export function wolIstegi({ okul, tahta, macler = [], zaman = Date.now() }, gizli) {
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,45}$/.test(okul) || !tahtaKimligi(tahta)) throw new Error('Okul ya da tahta kimliği geçersiz')
  if (!Array.isArray(macler) || macler.length > AZAMI_UYANDIR || !macler.every(macGecerli)) throw new Error('MAC listesi geçersiz')
  const yanit = hex(globalThis.crypto.getRandomValues(new Uint8Array(16)))
  return { yanit, govde: 'wol ' + JSON.stringify(imzala({ t: 'betik-wol', okul, tahta, macler, yanit, zaman }, gizli)) }
}
// Dönen: { teslim, bilgi: { mac, ip, wol, sayi } | null }. Yanıt imzasızdır (tahtanın anahtarı yok): yalnız MAC/ağ için kullanılır.
// arka (v2.88): AbortSignal. Kendiliğinden bilgi soruları birer birer ve en son sırada gider: her biri yanıtı beklerken bir bağlantı
// tutar, birkaçı birikince tarayıcının 6 bağlantısı dolar ve Yenile saniyelerce bekler. Kesilince bağlantı hemen boşalır.
let arkaSira = Promise.resolve()
export async function wolGonder({ okul, tahta, macler = [], gizli, getir, kok, sureMs, arka = null }) {
  const sor = () => (arka && arka.aborted ? { teslim: false, b: null } : yanitliZil({ okul, tahta, ...wolIstegi({ okul, tahta, macler }, gizli), getir, kok, sureMs, sinyal: arka, ...(arka ? { zil: { oncelik: 0.4, bosMs: SELAM_SABIR_MS } } : {}) }))
  const is_ = arka ? arkaSira.then(sor) : sor()
  if (arka) arkaSira = is_.catch(() => {})
  const { teslim, b } = await is_
  const bilgi = b && macGecerli(b.mac) ? { mac: b.mac, ip: typeof b.ip === 'string' ? b.ip : null, wol: ['acik', 'destek-yok', 'hata'].includes(b.wol) ? b.wol : null, sayi: Number.isInteger(b.sayi) ? b.sayi : 0, depo: surumMu(b.depo) ? b.depo : null } : null
  const i = b && b.is && typeof b.is === 'object' ? b.is : null, sayi = (v) => (Number.isInteger(v) ? v : null)
  return { teslim, bilgi, is: i ? { suruyor: i.suruyor === true, ...(typeof i.karanlik === 'boolean' ? { karanlik: i.karanlik } : {}), ...(Number.isInteger(i.pardus) && i.pardus >= 0 ? { pardus: i.pardus } : {}), ...(i.takildi && typeof i.takildi === 'object' ? { takildi: i.takildi } : {}), ...(Array.isArray(i.ani) ? { ani: i.ani.filter(Number.isInteger).slice(-10) } : {}), yuzde: i.yuzde >= 0 && i.yuzde <= 100 ? sayi(i.yuzde) : null, paket: sayi(i.paket), tahtaPaket: sayi(i.tahtaPaket) } : null }
}
// İmzalı zili gönderir, tahtanın tek kullanımlık yanıt kutusuna yazdığını bekler. b: yanıt nesnesi ya da null.
// israrMs (v2.70.2): tahta o sırada başka bir isteği yürütüyorsa zil alınmaz; bu süre boyunca yeniden denenir. Aynı istek iki kez ulaşsa da
// tahta bir kez uygular (tek kullanımlık yanıt numarası).
export async function yanitliZil({ okul, tahta, yanit, govde, getir = globalThis.fetch, kok = ZIL_KOK, sureMs = 15000, azami = 1000, israrMs = 0, araMs = 2000, sinyal = null, zil = {} }) {
  const bas = Date.now(), ac = new AbortController(), z = setTimeout(() => ac.abort(), sureMs + israrMs)
  if (sinyal) sinyal.addEventListener('abort', () => ac.abort())
  const bekle = (async () => {
    const r = await getir(kok + 'tahta-ayar-yanit/' + yanit, { signal: ac.signal })
    return r.ok ? JSON.parse((await r.text()).slice(0, azami)) : null
  })().catch(() => null)
  const cal = async () => (await zilCal(okul, [tahta], { getir, govde, kok, carpMs: Math.min(800, araMs), ...zil }))[tahta] === true
  let teslim = await cal()
  while (!teslim && Date.now() - bas < israrMs) { await new Promise((r) => setTimeout(r, araMs)); teslim = await cal() }
  if (!teslim) ac.abort()
  const b = await bekle
  clearTimeout(z)
  return { teslim, b }
}

// Betikli tahtayı kapatma / yeniden başlatma (v2.42, betik 2.10.0+): imzalı "guc" zili. Tahta bir dakika geri sayar.
// kilit-kur ayrıca depo-yok döner (tahtada paket yok).
// Dönen: tamam | mesgul (güncelleme sürüyor) | saat (tahtanın saati yanlış) | suruyor (geri sayım zaten var) | hata |
// yanit-yok (teslim edildi, sonuç gelmedi) | ulasilamadi
export const GUC_BETIK = '2.10.0'
export const GUC_ISLEMLERI = ['kapat', 'yeniden-baslat', 'kilit-kur']
// Kilidi panelden kurma (v2.44, betik 2.11.0+): tahtada bekleyen paketten. depo: tahtadaki paketin sürümü (wolGonder bilgisi).
export const KILIT_KUR_BETIK = '2.11.0'
export const kilitKurDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, KILIT_KUR_BETIK) >= 0
// Kilit kurulunca tahtanın kimliği okulla başlar (t-ab12 → pano-x-t-ab12); önceden kilitliyse zaten öyledir ve değişmez.
export const kilitKimligi = (okul, tahta) => (tahta.startsWith(okul + '-') ? tahta : okul + '-' + tahta)
// Henüz bağlanılmamış kilidin panel kaydı: anahtarlar boş geçer, tahta kimlik kartını gönderince yönetici "Onayla" der.
const BOS_ANAHTAR = 'A'.repeat(43) + '='
export const bekleyenKilit = (okul, tahta, ad) => { const id = kilitKimligi(okul, tahta); return { id, okul, ad, peerId: 'yeni-' + id, acikAnahtar: BOS_ANAHTAR, yardimciAcik: BOS_ANAHTAR } }
export const gucDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, GUC_BETIK) >= 0
export function gucIstegi({ okul, tahta, islem, zaman = Date.now() }, gizli) {
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,45}$/.test(okul) || !tahtaKimligi(tahta)) throw new Error('Okul ya da tahta kimliği geçersiz')
  if (!GUC_ISLEMLERI.includes(islem)) throw new Error('İşlem geçersiz')
  const yanit = hex(globalThis.crypto.getRandomValues(new Uint8Array(16)))
  return { yanit, govde: 'guc ' + JSON.stringify(imzala({ t: 'betik-guc', okul, tahta, islem, yanit, zaman }, gizli)) }
}
export async function gucGonder({ okul, tahta, islem, gizli, getir, kok, sureMs }) {
  const { teslim, b } = await yanitliZil({ okul, tahta, ...gucIstegi({ okul, tahta, islem }, gizli), getir, kok, sureMs })
  if (!teslim) return 'ulasilamadi'
  return b && ['tamam', 'mesgul', 'saat', 'suruyor', 'hata', 'depo-yok'].includes(b.guc) ? b.guc : 'yanit-yok'
}

// Betikli tahtaya mesaj (v2.54, betik 2.18.0+): imzalı "mesaj" zili, açık oturumun ekranında 15 sn görünür.
// Dönen: tamam | oturum-yok (giriş ekranında) | saat | hata | yanit-yok | ulasilamadi
export const MESAJ_BETIK = '2.18.0', AZAMI_MESAJ = 500
export const mesajDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, MESAJ_BETIK) >= 0
export function mesajIstegi({ okul, tahta, metin, zaman = Date.now() }, gizli) {
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,45}$/.test(okul) || !tahtaKimligi(tahta)) throw new Error('Okul ya da tahta kimliği geçersiz')
  const m = String(metin || '').replace(/\r\n?/g, '\n').replace(/[^\P{C}\n\u200d]/gu, '').trim().slice(0, AZAMI_MESAJ).replace(/[\ud800-\udbff]$/, '')
  if (!m) throw new Error('Mesaj boş')
  const yanit = hex(globalThis.crypto.getRandomValues(new Uint8Array(16)))
  return { yanit, govde: 'mesaj ' + JSON.stringify(imzala({ t: 'betik-mesaj', okul, tahta, metin: m, yanit, zaman }, gizli)) }
}
export async function mesajGonder({ okul, tahta, metin, gizli, getir, kok, sureMs }) {
  const { teslim, b } = await yanitliZil({ okul, tahta, ...mesajIstegi({ okul, tahta, metin }, gizli), getir, kok, sureMs })
  if (!teslim) return 'ulasilamadi'
  return b && ['tamam', 'oturum-yok', 'saat', 'hata'].includes(b.mesaj) ? b.mesaj : 'yanit-yok'
}

// Karart, uyandır, durum (v2.55, betik 2.19.0+): imzalı "istek" zili. Durum yanıtı düzen ve yer imlerini de taşır.
// Dönen: { sonuc: tamam | oturum-yok | saat | hata | yanit-yok | ulasilamadi, durum }
export const ISTEK_BETIK = '2.19.0'
export const seciliSifirDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, SIFIR_BETIK) >= 0
export const istekDestekli = (betik) => surumMu(betik) && surumKarsilastirBasit(betik, ISTEK_BETIK) >= 0
export function istekYap({ okul, tahta, is, zaman = Date.now() }, gizli) {
  if (typeof okul !== 'string' || !/^[a-z0-9-]{1,45}$/.test(okul) || !tahtaKimligi(tahta)) throw new Error('Okul ya da tahta kimliği geçersiz')
  if (!['karart', 'uyandir', 'durum', 'saglik', 'sogutma'].includes(is)) throw new Error('İstek geçersiz')
  const yanit = hex(globalThis.crypto.getRandomValues(new Uint8Array(16)))
  return { yanit, govde: 'istek ' + JSON.stringify(imzala({ t: 'betik-istek', okul, tahta, is, yanit, zaman }, gizli)) }
}
export async function istekGonder({ okul, tahta, is, gizli, getir, kok, israrMs = 30000, araMs, sureMs = is === 'durum' || is === 'saglik' || is === 'sogutma' ? 40000 : 15000 }) {
  const { teslim, b } = await yanitliZil({ okul, tahta, ...istekYap({ okul, tahta, is }, gizli), getir, kok, sureMs, israrMs, araMs, azami: 100000 })
  if (!teslim) return { sonuc: 'ulasilamadi', durum: null }
  const sonuc = b && ['tamam', 'oturum-yok', 'saat', 'hata'].includes(b.istek) ? b.istek : 'yanit-yok'
  return { sonuc, durum: sonuc === 'tamam' && b.durum && typeof b.durum === 'object' ? { ...b.durum, kurulu: true } : null }
}

// Tek güncelleme dosyası (v2.22): tahta-kilit-X.Y.Z.tar.gz içindeki kurulum/betik/tahta-kurulum.sh çıkarılır.
// Böylece kilitli tahtalara giden dosya Betikli sekmesinde de seçilebilir. .sh verilirse olduğu gibi döner.
export async function betikDosyasiAyikla(u8) {
  const u = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8)
  if (!(u[0] === 0x1f && u[1] === 0x8b)) return u
  const ac = new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip')))
  const t = new Uint8Array(await ac.arrayBuffer())
  const dek = new TextDecoder()
  const metin = (b, s, n) => { const x = b.subarray(s, s + n); const i = x.indexOf(0); return dek.decode(i < 0 ? x : x.subarray(0, i)) }
  for (let o = 0; o + 512 <= t.length;) {
    const ad = metin(t, o, 100)
    if (!ad) break
    const onek = dek.decode(t.subarray(o + 257, o + 263)).startsWith('ustar') ? metin(t, o + 345, 155) : ''
    const yol = (onek ? onek + '/' : '') + ad, boy = parseInt(metin(t, o + 124, 12).trim() || '0', 8)
    if (/(^|\/)kurulum\/betik\/tahta-kurulum\.sh$/.test(yol)) return t.slice(o + 512, o + 512 + boy)
    o += 512 + Math.ceil(boy / 512) * 512
  }
  throw new Error('Bu pakette Tahta Ayar betiği yok (tahta-kilit 1.0.32 ve sonrası gerekir)')
}

// Firestore REST'ten gelen betikDurum belgesi (tahta yazar) → düz nesne. Bozuksa null.
// Kurulum penceresinde seçilen düzen modu özetin başında gelir (betik 2.29.0): "kurulumda düzen: pasif · …"
const SECIM = /^kurulumda düzen: (kilitli|taşınabilir|pasif) · /
export function durumCoz(d) {
  if (!d || typeof d !== 'object') return null
  const sonuc = ['tamam', 'uyari', 'hata'].includes(d.sonuc) ? d.sonuc : null
  if (!sonuc || typeof d.tahta !== 'string') return null
  const ozet = String(d.ozet || '').slice(0, 300), sm = SECIM.exec(ozet)
  return {
    ...(sm && Number.isFinite(d.zaman) ? { duzenSecim: { mod: sm[1] === 'taşınabilir' ? 'sabit' : sm[1], zaman: d.zaman } } : {}),
    tahta: String(d.tahta).slice(0, 60), ad: String(d.ad || d.tahta).slice(0, 60), betik: surumMu(d.betik) ? d.betik : '?',
    paket: Number.isInteger(d.paket) ? d.paket : null, sonuc, ozet: ozet.replace(SECIM, ''),
    paketSayisi: Number.isInteger(d.paketSayisi) && d.paketSayisi >= 0 ? d.paketSayisi : null,
    yenidenBaslat: d.yenidenBaslat === true, zaman: Number.isFinite(d.zaman) ? d.zaman : null, sureSn: Number.isInteger(d.sureSn) ? d.sureSn : null,
    tahtaPaket: Number.isInteger(d.tahtaPaket) && d.tahtaPaket >= 0 ? d.tahtaPaket : null
  }
}

// Tahtalar listesindeki kilitsiz satır (v2.22). Ad: panelde verilen (ayar.betikAdlari['<okul>--<tahta>']), yoksa tahtanın bildirdiği.
// acik: true (selama yanıt verdi) | false (vermedi) | undefined (soruluyor). Süzgeç türü kilitli tahtalarınkiyle aynı ad kümesinden.
// kilitAdlari (v2.24): kilidi kaldırılıp betiğe geçen tahta kilidin kimliğini taşır; panelde kilitteki adı kullanılır.
export const betikAdi = (ayar, okul, x, kilitAdlari = {}) => ((ayar && ayar.betikAdlari && ayar.betikAdlari[paketKimligi(okul, x.tahta)]) || kilitAdlari[x.tahta] || x.ad)
export const betikTur = (acik) => (acik === true ? 'acik' : acik === false ? 'yok' : 'baglaniyor')

// Kilidi kaldırılıp betiğe geçen tahta aynı kimliği taşır: hem kilitli listede hem betikDurum'da kaydı olur (v2.41.1).
// Tahta tek bölümde görünür. Şu an bağlı kilit ya da selama yanıt veren betik kesindir; ikisi de sessizse son görülen hâli
// (mod = ayar.tahtaMod { kimlik: 'kilit' | 'betik' }), o da yoksa betik kaydı geçerlidir.
// Kimlik kartı gelen kilit de çalışıyordur (yeni kuruldu, onay bekliyor). Kilit kurulurken t-ab12 kimliği okul-t-ab12 olur: ikisi aynı tahtadır.
const kilitVar = (d) => !!d && (d.durum === 'bağlı' || !!d.kimlik)
const ayniTahta = (t, x) => t.id === x.tahta || (!!t.okul && t.id === kilitKimligi(t.okul, x.tahta))
const modu = (t, x, durumlar, acik, mod) => (kilitVar(durumlar[t.id]) ? 'kilit' : acik[x.tahta] === true ? 'betik' : mod[t.id] || 'betik')
export function modAyir(kilitliler, betikler, durumlar = {}, acik = {}, mod = {}) {
  return {
    kilitliler: kilitliler.filter((t) => betikler.filter((x) => ayniTahta(t, x)).every((x) => modu(t, x, durumlar, acik, mod) === 'kilit')),
    kilitsizler: betikler.filter((x) => kilitliler.filter((t) => ayniTahta(t, x)).every((t) => modu(t, x, durumlar, acik, mod) === 'betik'))
  }
}
// Kesin görülen ve kayıttan farklı hâller (yazılacaklar). Kayıt yokken 'betik' zaten varsayılandır, yazılmaz.
export function modFarki(kilitliler, betikler, durumlar = {}, acik = {}, mod = {}) {
  const f = {}
  for (const t of kilitliler) {
    const l = betikler.filter((x) => ayniTahta(t, x))
    if (!l.length) continue
    const m = kilitVar(durumlar[t.id]) ? 'kilit' : l.some((x) => acik[x.tahta] === true) ? 'betik' : null
    if (m && m !== (mod[t.id] || 'betik')) f[t.id] = m
  }
  return f
}

// Selam sonucu (v2.41.2): yanıt vermeyen ama son 5 dakikada sonuç yazmış tahta "Kapalı" sayılmaz, sorulmaya devam edilir (undefined).
export const YENI_GORULEN_MS = 300000
// kapatilan (v2.43): { tahta: zaman } panelden kapatılan tahta beklenmez, Başlat düğmesi hemen çıkar.
// sessiz (v2.45): { tahta: art arda yanıtsız yoklama sayısı }. 2 kez üst üste yanıt vermeyen tahta, yeni sonuç yazmış olsa da kapalıdır.
export const SESSIZ_KAPALI = 2
export const sessizSay = (sessiz, r) => ({ ...sessiz, ...Object.fromEntries(Object.keys(r).map((t) => [t, r[t] === true ? 0 : (sessiz[t] || 0) + 1])) })
// onceki (v2.70.3): son bilinen durum. Açık bilinen tahta tek yanıtsız yoklamada "Kapalı"ya dönmez.
export const selamSonucu = (r, betikler, simdi = Date.now(), kapatilan = {}, sessiz = {}, onceki = {}) => Object.fromEntries(Object.keys(r).map((t) => {
  const x = betikler.find((b) => b.tahta === t), yeni = !!x && !!x.zaman && Math.abs(simdi - x.zaman) < YENI_GORULEN_MS && !(kapatilan[t] >= x.zaman) && !(sessiz[t] >= SESSIZ_KAPALI)
  const kalsin = onceki[t] === true && !(sessiz[t] >= SESSIZ_KAPALI) && !(simdi - kapatilan[t] < YENI_GORULEN_MS)
  // Hiç bilinmeyen tahta ilk yanıtsız yoklamada "Kapalı" yazılmaz (v2.87): meşgul olabilir, ikinci yoklama beklenir.
  const ilk = onceki[t] === undefined && sessiz[t] === 1 && !(simdi - kapatilan[t] < YENI_GORULEN_MS)
  return [t, r[t] === true || kalsin ? true : yeni || ilk ? undefined : false]
}))

// Gönderilen işin durumu (v2.54). Panel son gönderdiği paketi ayar.betikGonderim[<okul> | <okul>--<tahta>] = { surum, zaman, yazi }'da saklar;
// tahta uyguladığı sürümü betikDurum'a (canli: yanıt hattından, Firestore'suz) bildirir. Bildirdiği küçükse iş sürüyor ya da bekliyor.
export function bekleyenGonderim(gonderim, okul, x, canli = null) {
  // Yalnız sürüm taşıyan paket, o sürüm tahtada zaten kuruluysa beklenmez (v2.68.1)
  const kurulu = (yazi) => { const m = /^betik v(\d+\.\d+\.\d+)$/.exec(yazi || ''); return !!m && surumMu(x.betik) && surumKarsilastirBasit(x.betik, m[1]) >= 0 }
  const g = gonderim || {}, bak = (k, a, b) => { const p = g[k]; return p && Number.isInteger(p.surum) && p.surum > Math.max(a || 0, b || 0) && !kurulu(p.yazi) ? p : null }
  const o = bak(okul, x.paket, canli && canli.paket), t = bak(paketKimligi(okul, x.tahta), x.tahtaPaket, canli && canli.tahtaPaket)
  if (!o && !t) return null
  return { yazi: [o, t].filter(Boolean).map((p) => p.yazi).filter(Boolean).join(' · '), zaman: Math.max(o ? o.zaman : 0, t ? t.zaman : 0) }
}
// Zil kaybolabilir (yedek hat 200'ü teslimden önce döner). Açık ve boştaki tahta işi almamışsa zil yeniden çalınır (v2.70): en çok 5 kez, dakikada bir.
export const YENIDEN_ZIL_MS = 60000, YENIDEN_ZIL_AZAMI = 5
export const yenidenZil = (z, b, is, simdi = Date.now()) => !!b && !!is && !is.suruyor && simdi - b.zaman > 20000 && (!z || z.zaman < b.zaman || (z.adet < YENIDEN_ZIL_AZAMI && simdi - z.son >= YENIDEN_ZIL_MS))
export const zilBitti = (z, b, simdi = Date.now()) => !!z && !!b && z.zaman === b.zaman && z.adet >= YENIDEN_ZIL_AZAMI && simdi - z.son >= YENIDEN_ZIL_MS
// Dönen: { tur: bekliyor | suruyor | tamam | uyari | hata, baslik, alt, yuzde } ya da null (hiç iş olmadı).
// v2.70: tahta açık ve boşta, zil 5 kez çalındığı hâlde (canli.zilBitti) iş alınmadıysa yarıda kalmıştır. Yeni açılan tahtada erken uyarmaz.
export const YARIM_MS = 600000
export function betikIsDurumu(x, { gonderim, okul, acik, canli = null, simdi = Date.now() }) {
  const b = bekleyenGonderim(gonderim, okul, x, canli), y = canli && canli.suruyor && Number.isInteger(canli.yuzde) ? canli.yuzde : null
  if (canli && canli.suruyor && acik !== false) return { tur: 'suruyor', baslik: 'Uygulanıyor' + (y !== null ? ' · %' + y : ''), alt: (b && b.yazi) || 'Tahtada bir güncelleme sürüyor', yuzde: y }
  if (b && acik === true && canli && !canli.suruyor && canli.zilBitti && simdi - b.zaman > YARIM_MS) return { tur: 'uyari', yarim: true, baslik: 'Yarıda kalmış, yeniden gönderin', alt: b.yazi, yuzde: null }
  if (b) return acik === false ? { tur: 'bekliyor', baslik: 'Bekliyor, tahta açılınca uygulanır', alt: b.yazi, yuzde: null } : { tur: 'suruyor', baslik: 'Gönderildi, sonuç bekleniyor', alt: b.yazi, yuzde: null }
  if (!x.zaman) return null
  return { tur: x.sonuc, baslik: x.sonuc === 'hata' ? 'Tamamlanamadı' : x.sonuc === 'uyari' ? 'Bitti, uyarı var' : 'Bitti ✓', alt: x.ozet, yuzde: null }
}

// Panelden başlatılan kilit kurulumunun durumu (v2.59). Tahta kurulum sırasında adım bildirmez; geçen süre ile bağlantıdan çıkarılır.
// k: { bas, bitti } (bu cihazda saklanır), d: kilidin bağlantı durumu, acik: betik selama yanıt verdi mi. Dönen biçim betikIsDurumu ile aynı.
export const KURULUM_SAYIM_MS = 60000, KURULUM_AZAMI_MS = 600000, KURULUM_BITTI_MS = 1800000, KURULUM_SAKLA_MS = 86400000
export function kilitKurulumDurumu(k, { d, acik, simdi = Date.now() } = {}) {
  if (!k || k.kaldir || !Number.isFinite(k.bas)) return null
  const gecen = simdi - k.bas, v = (tur, baslik, alt) => ({ tur, baslik, alt, yuzde: null })
  if (k.bitti) return simdi - k.bitti < KURULUM_BITTI_MS ? v('tamam', 'Kilit kuruldu ✓', 'Tahta panele bağlandı.') : null
  if (gecen > KURULUM_SAKLA_MS) return null
  if (gecen < KURULUM_SAYIM_MS) return v('suruyor', 'Kilit kurulacak', 'Tahtada 1 dakikalık geri sayım var.')
  if (d && d.durum === 'bağlı') return v('tamam', 'Kilit kuruldu ✓', 'Tahta panele bağlandı.')
  if (d && d.kimlik) return v('uyari', 'Kilit kuruldu, onayınız bekleniyor', 'Kimliği tahtanın ekranındakiyle karşılaştırıp onaylayın.')
  if (gecen < KURULUM_AZAMI_MS) return v('suruyor', 'Kilit kuruluyor · ' + Math.floor(gecen / 60000) + ' dk oldu', 'Tahtayı kapatmayın. Bitince burada yazar.')
  return acik === true ? v('hata', 'Kilit kurulmamış görünüyor', 'Tahta hâlâ kilitsiz çalışıyor. Yeniden deneyebilirsiniz.')
    : v('uyari', 'Kurulumun sonucu gelmedi', 'Tahta kapalı ya da internetsiz olabilir.')
}

// Panelden kilit kaldırmanın durumu (v2.60). k: { kaldir: true, bas, bitti }, acik: betik selama yanıt verdi mi (kaldırma bitmiştir),
// d.alindi: kilidin son durum bildirimi. Kilit bir dakika sonra hâlâ bildirim gönderiyorsa kaldırma olmamıştır.
export function kilitKaldirmaDurumu(k, { d, acik, simdi = Date.now() } = {}) {
  if (!k || !k.kaldir || !Number.isFinite(k.bas)) return null
  const gecen = simdi - k.bas, v = (tur, baslik, alt) => ({ tur, baslik, alt, yuzde: null, kaldir: true })
  if (k.bitti || acik === true) return simdi - (k.bitti || simdi) < KURULUM_BITTI_MS ? v('tamam', 'Kilit kaldırıldı ✓', 'Tahta herkese açık, panelden yönetiliyor.') : null
  if (gecen > KURULUM_SAKLA_MS) return null
  if (d && d.alindi > k.bas + KURULUM_SAYIM_MS) return v('hata', 'Kilit kaldırılamamış görünüyor', 'Tahta hâlâ kilitli çalışıyor. Yeniden deneyebilirsiniz.')
  if (gecen < KURULUM_AZAMI_MS) return v('suruyor', 'Kilit kaldırılıyor' + (gecen >= 60000 ? ' · ' + Math.floor(gecen / 60000) + ' dk oldu' : ''), 'Tahtayı kapatmayın. Bitince burada yazar.')
  return v('uyari', 'Kaldırmanın sonucu gelmedi', 'Tahta kapalı ya da internetsiz olabilir.')
}
