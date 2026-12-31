// Panel ↔ tahta bağlantısı: önce PeerJS (WebRTC), olmazsa yedek hat (ppng.io); koparsa ya da kurulamazsa kendiliğinden
// yeniden dener (v2.8). Mehmet Karadeniz, 2026-2027
// Tahtadan gelen her şey (merhaba, durum, yanıt, parça onayı) tahtanın açık anahtarıyla doğrulanır ve
// bu oturumun meydan okumasına / panelin nonce'una bağlıdır. İmzasız ya da eski mesajlar yok sayılır.
import { dogrula } from './imza.js'
import { komutYap } from './protokol.js'
import { yetkiliKomutZarfi } from './yetkili.js'
import { kimlikIsteYap, kimlikKartiDogrula, kimlikKutusu } from './kimlik.js'
import { yerAl, yerBirak } from './hatSirasi.js'
import { teslimEdildi } from './teslim.js'
import { ROLE_KOK, ROLE_ONEK, yeniKutu, zarfYap, zarfCoz } from './role.js'

const PARCA = 256 * 1024
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000))); return btoa(s) }
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const rastgele = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')

// Saf: meydan okuma + artan sıra takibi
export class KomutSayaci {
  constructor(hedef) { this.hedef = hedef; this.meydanOkuma = null; this.sira = 0 }
  merhabaAl(g) { this.meydanOkuma = g.meydanOkuma; this.sira = 0; this.surum = g.surum }
  govde(komut, veri) {
    if (!this.meydanOkuma) throw new Error('merhaba yok')
    return { komut, hedef: this.hedef, meydanOkuma: this.meydanOkuma, sira: ++this.sira, veri: veri || {} }
  }
}

// Saf: tahtadan gelen mesajı doğrula. Geçerliyse { tur, govde }, değilse null.
export function gelenDogrula(m, tahtaAcik, sayac, panelNonce) {
  const g = dogrula(m, tahtaAcik)
  if (!g) return null
  if (g.t === 'merhaba') return g.panelNonce === panelNonce && typeof g.meydanOkuma === 'string' ? { tur: 'merhaba', govde: g } : null
  if (!sayac.meydanOkuma || g.meydanOkuma !== sayac.meydanOkuma) return null
  if (g.t === 'yanit' || g.t === 'parca-tamam' || g.t === 'durum') return { tur: g.t, govde: g }
  return null
}

// Saf: WebRTC istatistiklerinden seçili aday çifti → 'yerel' (aynı ağ), 'internet' (NAT delme), 'aktarici' (TURN).
export function agTuru(raporlar) {
  const r = Array.from(raporlar || []), bul = (id) => r.find((x) => x.id === id)
  const t = r.find((x) => x.type === 'transport' && x.selectedCandidatePairId)
  const cift = (t && bul(t.selectedCandidatePairId)) || r.find((x) => x.type === 'candidate-pair' && x.nominated && x.state === 'succeeded')
  if (!cift) return null
  const y = bul(cift.localCandidateId), u = bul(cift.remoteCandidateId)
  if (!y || !u) return null
  if (y.candidateType === 'relay' || u.candidateType === 'relay') return 'aktarici'
  return u.candidateType === 'host' || y.candidateType === 'host' ? 'yerel' : 'internet'
}
async function agOlc(conn) {
  try { const pc = conn.peerConnection; if (!pc) return null; const s = await pc.getStats(); const l = []; s.forEach((x) => l.push(x)); return agTuru(l) } catch (e) { return null }
}

// Paylaşılan PeerJS istemcisi (panel oturumu başına bir tane). Sunucu bağlantısı koparsa (arka planda sekme,
// ağ değişimi) yeniden bağlanır; yok olduysa yenisi kurulur — yoksa sonraki bütün bağlantılar yedek hatta düşer.
let peerSoz = null
function peerAl(sunucu) {
  if (peerSoz) {
    return peerSoz.then((p) => {
      if (p.destroyed) { peerSoz = null; return peerAl(sunucu) }
      if (!p.disconnected) return p
      return new Promise((coz) => { p.once('open', () => coz(p)); try { p.reconnect() } catch (e) {} setTimeout(() => coz(p), 5000) })
        .then((q) => (q.open ? q : (q.destroy(), peerSoz = null, peerAl(sunucu))))
    }, () => { peerSoz = null; return peerAl(sunucu) })
  }
  peerSoz = import('peerjs').then((m) => new Promise((coz, red) => {
    const p = new m.Peer(Object.assign({ debug: 0 }, sunucu || {}))
    p.on('open', () => coz(p)); p.on('error', (e) => { if (!p.open) { peerSoz = null; red(e) } })
  }))
  return peerSoz
}

// Paylaşılan yedek hat gelen kutusu (sunucu başına bir tane). Dinleyen tahta kalmayınca döngü durur.
const roleKutular = new Map()   // kök → { kutu, dinleyiciler: Map(peerId → f), dur: AbortController }
function roleBaslat(kok, kutuMs = BAGLANTI_SURELERI.kutuMs) {
  let k = roleKutular.get(kok)
  if (k) return k
  k = { kutu: yeniKutu(), dinleyiciler: new Map(), dur: new AbortController() }
  roleKutular.set(kok, k)
  const benim = k
  ;(async () => {
    let hata = 0
    while (!benim.dur.signal.aborted) {
      // Süre sınırı şart: bilgisayar uyuyup uyanınca eski bağlantı sessizce ölür, sınırsız bekleyen istek hiç dönmez.
      const ac = new AbortController(), iptal = () => ac.abort()
      let sureDoldu = false
      const sinir = () => setTimeout(() => { sureDoldu = true; ac.abort() }, kutuMs)
      let zaman = sinir()
      benim.dur.signal.addEventListener('abort', iptal)
      try {
        const r = await fetch(kok + ROLE_ONEK + benim.kutu, { cache: 'no-store', signal: ac.signal })
        if (!r.ok) throw new Error('kutu ' + r.status)
        clearTimeout(zaman); zaman = sinir()   // mesaj gelmeye başladı: gövde için ayrı süre
        const z = zarfCoz(await r.text()); hata = 0
        const f = z && benim.dinleyiciler.get(z.kimden)
        if (f) f(z.m)
      } catch (e) {
        if (benim.dur.signal.aborted) break
        if (!sureDoldu) { hata++; await bekle(Math.min(1000 * hata, 10000)) }
      } finally { clearTimeout(zaman); benim.dur.signal.removeEventListener('abort', iptal) }
    }
  })()
  return k
}
function roleBirak(kok, peerId, f) {
  const k = roleKutular.get(kok)
  if (!k || k.dinleyiciler.get(peerId) !== f) return
  k.dinleyiciler.delete(peerId)
  if (!k.dinleyiciler.size) { k.dur.abort(); roleKutular.delete(kok) }
}
// Aynı tahta kutusuna aynı anda tek gönderici olabilir (Piping Server 400 döner): zaman aşımı ve yeniden denemeyle gönder.
// Sunucu 200'ü alıcı gelmeden döner; mesaj ancak yanıt gövdesi bitince teslim edilmiştir. Gövde beklenmezse kapalı
// tahtaya giden her istek bağlantıyı açık tutar ve birkaçı paneli kilitler.
// bosMs verilirse karşıda dinleyen olmadığı anlaşılınca süre beklenmez (teslim.js).
async function roleGonder(adres, govde, sinirMs, oncelik = 1, gecerli = () => true, bosMs = 0) {
  for (let d = 0; d < 5; d++) {
    await yerAl(oncelik)
    const ac = new AbortController(), z = setTimeout(() => ac.abort(), sinirMs)
    try {
      if (!gecerli()) throw new Error('bağlantı kapandı')
      const r = await fetch(adres, { method: 'POST', body: govde, signal: ac.signal })
      if (r.ok) { if (await teslimEdildi(r, ac, bosMs)) return; throw new Error('dinleyen yok') }
    } catch (e) {
      if (e.message === 'dinleyen yok') throw e
      if (ac.signal.aborted) throw new Error('tahta yanıt vermiyor')
      if (!gecerli()) throw e
    } finally { clearTimeout(z); yerBirak() }
    await bekle(300 + Math.random() * 700 * (d + 1))
  }
  throw new Error('gönderilemedi')
}

// Süreler (ms). Testte kısaltılır.
export const BAGLANTI_SURELERI = {
  kutuMs: 45000,         // yedek hat kutusunda tek dinleme; dolunca yeniden dinlenir
  p2pMs: 5000,           // doğrudan yolun her adımı için (sunucu, kanal, merhaba); aynı ağda 1–2 sn sürer
  p2pAraMs: 10 * 60000,  // doğrudan yol kurulamadıysa bu süre doğruca yedek hat kullanılır
  merhabaMs: 10000,      // yedek hatta merhaba beklemesi; istek teslim edildiyse bir kez daha sorulur
  gonderMs: 15000,       // yedek hatta tek gönderim, teslim edilene kadar (güncelleme parçasında 4 katı)
  baglanGonderMs: 4000,  // el sıkışma isteği: tahta kapalıysa bağlantıyı uzun tutmasın
  bosMs: 1500,           // karşıda dinleyen yoksa el sıkışma ve kimlik isteğinde beklenen süre
  varMiMs: 500,          // "dinleyen var mı" sorusunda; son açık bilinen tahtanın ilk sorusunda bosMs
  yanitMs: 30000,        // komut yanıtı
  sessizlikMs: 75000,    // bu kadar imzalı mesaj gelmezse bağlantı kopmuş sayılır
  yoklaSonraMs: { p2p: 20000, role: 35000 },   // bu kadar sessizlikte tahta yoklanır (tahta 15 / 30 sn'de bir bildirir)
  yoklaMs: { p2p: 4000, role: 12000 },         // yoklamaya bu sürede yanıt gelmezse bağlantı kopmuş sayılır
  bekciMs: 5000,
  elSikisAraMs: 6000,    // tahta aynı göndericiden 5 sn'de bir 'baglan' kabul eder
  canliTutMs: 4 * 60000, // yedek hatta tahta 10 dk sessiz oturumu kapatır: arada imzalı 'durum' komutu
  komutBekleMs: 20000,   // bağlı değilken komut, bağlantıyı bu kadar bekler
  kimlikMs: 6000,       // kimlik kartı sorusu ve yanıtı için ayrı ayrı
  kimlikAraMs: 45000,    // ulaşılamayan tahtaya kimlik sorma aralığı: elle ya da kurulum beklenirken
  kimlikSeyrekMs: 180000, // kendiliğinden: kapalı tahtaların soruları hattı doldurmasın
  baglanTekrarMs: 5000,  // sonraki denemelerde el sıkışma isteği
  tekrar: [3000, 8000, 15000, 30000],   // bağlanamayınca yeniden deneme aralıkları
}

// Bir tahtaya kalıcı bağlantı. Bağlanamazsa ya da koparsa kendiliğinden yeniden dener (önce doğrudan, olmazsa yedek hat);
// sayfa kapanana ya da kapat() çağrılana kadar sürer. olay: baglandi | durum | koptu | hata(ulasilamadi|imza) |
// kimlik (tahta yeniden kurulmuş: kart yeni anahtarı ve bağlantı adını taşır, yönetici onaylamadan kullanılmaz).
export function tahtaBaglan(tahta, { gizli, belge = null, peerSunucu, roleSunucu = ROLE_KOK, p2p = true, peerIste = peerAl, gecikmeMs = 0, oncelikli = false, sureler = {}, olay = () => {} }) {
  // belge (v2.86): sınırlı kullanıcının izin belgesi; gizli o zaman kişinin kendi anahtarıdır ve her komuta belge eklenir.
  const S = Object.assign({}, BAGLANTI_SURELERI, sureler)
  const sayac = new KomutSayaci(tahta.id)
  let kanal = null, bagli = false, kapali = false, nonce = null, sonSinyal = 0, sonKomut = 0, sonElSikis = -Infinity
  let p2pOlmadi = -Infinity   // tahta yedek hattan yanıt verdiği hâlde doğrudan yolun en son kurulamadığı an
  let deneme = 0, sunucudaYok = false, yoklaniyor = false, aktariyor = 0
  let p2pNeden = null, imzaHatasi = false, merhabaCoz = null, kopmaCoz = null, uyandir = null
  const bekleyenler = []      // { f, coz, red, z }
  const bagliBekleyenler = new Set()

  function al(m) {
    const d = gelenDogrula(m, tahta.acikAnahtar, sayac, nonce)
    if (!d) { if (m && m.govde && m.govde.t === 'merhaba' && !dogrula(m, tahta.acikAnahtar)) { imzaHatasi = true; olay({ tur: 'hata', neden: 'imza' }) } return }
    sonSinyal = Date.now()
    if (d.tur === 'merhaba') {
      sayac.merhabaAl(d.govde); nonce = null; imzaHatasi = false
      if (merhabaCoz) { merhabaCoz(true); merhabaCoz = null }
      return
    }
    if (d.tur === 'durum') { olay({ tur: 'durum', durum: d.govde }); return }
    const i = bekleyenler.findIndex((b) => b.f(d.govde))
    if (i >= 0) { const b = bekleyenler.splice(i, 1)[0]; clearTimeout(b.z); b.coz(d.govde) }
  }
  function yanitBekle(f) {
    const b = { f }
    b.soz = new Promise((coz, red) => {
      b.coz = coz; b.red = red
      b.z = setTimeout(() => { const i = bekleyenler.indexOf(b); if (i >= 0) bekleyenler.splice(i, 1); red(new Error('yanıt yok')) }, S.yanitMs)
    })
    b.soz.catch(() => {})   // gönderim sürerken bağlantı koparsa söz sahipsiz kalmasın
    bekleyenler.push(b)
    b.iptal = () => { const i = bekleyenler.indexOf(b); if (i >= 0) bekleyenler.splice(i, 1); clearTimeout(b.z) }
    return b
  }
  // uyanir: yenidenDene() / kapat() beklemeyi kesebilir (yalnız bağlantı döngüsünün beklemeleri).
  const uyu = (ms, uyanir) => new Promise((r) => { const z = setTimeout(r, ms); if (uyanir) uyandir = () => { clearTimeout(z); r() } }).then(() => { if (uyanir) uyandir = null })

  // El sıkışma: yeni nonce → tahta yeni meydan okuma verir. Tahtanın gönderici başına sınırına takılmamak için aralıklı.
  let teslim = false   // son el sıkışma isteğini tahta aldı mı
  async function elSikis(k, ms) {
    const ara = S.elSikisAraMs - (Date.now() - sonElSikis)
    if (ara > 0) await uyu(ara, false)
    if (kapali || kanal !== k) return false
    sonElSikis = Date.now(); teslim = false
    nonce = rastgele(); sayac.meydanOkuma = null
    const soz = new Promise((r) => { merhabaCoz = r })
    const cozum = merhabaCoz, birak = () => { if (merhabaCoz === cozum) merhabaCoz = null; cozum(false) }
    // Süre istek teslim edilince başlar: gönderim sırada bekleyebilir.
    let z = null
    k.gonder({ t: 'baglan', nonce }).then(() => { sonElSikis = Date.now(); teslim = true; z = setTimeout(birak, ms) }, birak)
    const ok = await soz
    clearTimeout(z)
    return ok && kanal === k && !kapali
  }

  async function p2pKanal() {
    let peer
    // Sunucu hiç yanıt vermeyebilir (mobil ağ, engelleyen okul ağı): süre sınırı olmazsa yedek hatta hiç geçilmez.
    let z
    try { peer = await Promise.race([peerIste(peerSunucu), new Promise((_, red) => { z = setTimeout(() => red(new Error('süre')), S.p2pMs) })]) } catch (e) { p2pNeden = 'sunucu'; return null } finally { clearTimeout(z) }
    p2pNeden = 'dogrudan'
    const conn = peer.connect(tahta.peerId, { reliable: true })
    const k = { tur: 'p2p', conn }
    k.gonder = (m) => (conn.open ? (conn.send(m), Promise.resolve()) : Promise.reject(new Error('kapalı')))
    k.kapat = () => { try { conn.close() } catch (e) {} }
    conn.on('data', (m) => { if (kanal === k) al(m) })
    conn.on('close', () => { if (kanal === k) koptu() })
    conn.on('error', () => { if (kanal === k) koptu() })
    // Tahta sunucuda yoksa PeerJS hatayı bağlantıya değil peer'e verir: beklemeden yedek hatta geç.
    let yok
    const acildi = await new Promise((coz) => {
      yok = (e) => { if (e && e.type === 'peer-unavailable' && String(e.message || '').indexOf(tahta.peerId) >= 0) { sunucudaYok = true; coz(false) } }
      peer.on('error', yok)
      conn.on('open', () => coz(true)); conn.on('error', () => coz(false)); setTimeout(() => coz(false), S.p2pMs)
    })
    peer.off('error', yok)
    if (!acildi) { k.kapat(); return null }
    const pc = conn.peerConnection
    if (pc) pc.addEventListener('iceconnectionstatechange', () => {
      if (kanal !== k) return
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') koptu()
      else if (pc.iceConnectionState === 'disconnected') yokla()   // tahta kapandıysa 'failed' yarım dakika sonra gelir
    })
    return k
  }
  function roleKanal() {
    const kutu = roleBaslat(roleSunucu, S.kutuMs)
    const k = { tur: 'role' }
    const f = (m) => { if (kanal === k) al(m) }
    kutu.dinleyiciler.set(tahta.peerId, f)
    k.gonder = (m, bosMs = 0) => roleGonder(roleSunucu + ROLE_ONEK + tahta.peerId, zarfYap(kutu.kutu, m), m.t === 'baglan' ? (deneme ? S.baglanTekrarMs : S.baglanGonderMs) : m.t === 'parca' ? S.gonderMs * 4 : S.gonderMs, m.t === 'baglan' ? (deneme ? 0.5 : oncelikli ? 1.5 : 1) : 2, () => kanal === k && !kapali, m.t === 'baglan' ? S.bosMs : bosMs)
    k.kapat = () => roleBirak(roleSunucu, tahta.peerId, f)
    return k
  }

  // Ulaşılamayan tahta yeniden kurulmuş olabilir: adından bilinen kutuya imzalı istek yazılır (shared/kimlik.js).
  // Tahta kapalıysa ya da eski sürümse yanıt gelmez; kart kayıtla aynıysa kimlik değişmemiştir.
  let kimlikSoruluyor = false, sonKimlik = -Infinity
  async function kimlikSor() {
    if (belge) return   // kimlik kartını yalnız panel anahtarı isteyebilir
    if (kimlikSoruluyor || Date.now() - sonKimlik < S.kimlikSeyrekMs) return
    kimlikSoruluyor = true; sonKimlik = Date.now()
    const kimden = kimlikKutusu(tahta.id), kutu = roleBaslat(roleSunucu, S.kutuMs)
    let f, z
    try {
      const yanit = new Promise((coz) => { f = (m) => { if (m && m.t === 'kimlik') coz(m.zarf) } })
      kutu.dinleyiciler.set(kimden, f)
      await roleGonder(roleSunucu + ROLE_ONEK + kimden, zarfYap(kutu.kutu, { t: 'kimlik-iste', zarf: kimlikIsteYap({ tahtaId: tahta.id, kutu: kutu.kutu }, gizli) }), S.kimlikMs, 0, () => !kapali && !bagli, S.bosMs)
      const kart = kimlikKartiDogrula(await Promise.race([yanit, new Promise((r) => { z = setTimeout(() => r(null), S.kimlikMs) })]), { tahtaId: tahta.id, kutu: kutu.kutu })
      const ayni = kart && kart.peerId === tahta.peerId && kart.acikAnahtar === tahta.acikAnahtar && kart.yardimciAcik === tahta.yardimciAcik
      if (kart && !ayni && kart.okul === tahta.okul && !kapali && !bagli) olay({ tur: 'kimlik', kart })
    } catch (e) {} finally { clearTimeout(z); roleBirak(roleSunucu, kimden, f); kimlikSoruluyor = false }
  }

  function koptu() {
    if (kanal) { kanal.kapat(); kanal = null }
    sayac.meydanOkuma = null; nonce = null
    if (merhabaCoz) { merhabaCoz(false); merhabaCoz = null }
    for (const b of bekleyenler.splice(0)) { clearTimeout(b.z); b.red(new Error('bağlantı koptu')) }
    if (bagli) { bagli = false; if (!kapali) olay({ tur: 'koptu' }) }
    if (kopmaCoz) { kopmaCoz(); kopmaCoz = null }
  }
  async function baglandi(k) {
    bagli = true; sonSinyal = Date.now(); sonKomut = Date.now()
    const ag = k.tur === 'p2p' ? await agOlc(k.conn) : null
    if (kanal !== k) return
    olay({ tur: 'baglandi', yol: k.tur, ag, neden: k.tur === 'role' ? p2pNeden : null, surum: sayac.surum })
    for (const r of bagliBekleyenler) r(true)
    bagliBekleyenler.clear()
  }

  const p2pDenenir = () => p2p && Date.now() - p2pOlmadi > S.p2pAraMs
  // Tahta açık mı (v2.88)? Doğrudan yol kapalı tahtayı ancak 5 sn'de anlar; bu arada yedek hatta kutusunu dinleyen var mı diye bakılır.
  // Dinleyen yoksa hemen bildirilir, doğrudan yol yine de denenir. Gönderici adı panel biçiminde olmadığı için tahta mesajı yok sayar.
  // Dönen: true (dinliyor) | false (dinleyen yok) | null (anlaşılamadı).
  async function varMi() {
    const bos = oncelikli && !deneme ? S.bosMs : S.varMiMs
    try { await roleGonder(roleSunucu + ROLE_ONEK + tahta.peerId, zarfYap('yokla', { t: 'yokla' }), S.baglanGonderMs, deneme ? 0.5 : oncelikli ? 1.5 : 1, () => !kapali && !bagli, bos); return true } catch (e) {
      if (e.message !== 'dinleyen yok') return null
      if (!kapali && !bagli && !imzaHatasi) olay({ tur: 'hata', neden: 'ulasilamadi' })
      return false
    }
  }

  // Bir deneme: önce doğrudan (PeerJS), olmazsa yedek hat. Başarılıysa kanal kurulu ve merhaba alınmış olur.
  async function baglanDene(var_) {
    const dene = p2pDenenir()
    sunucudaYok = false
    if (dene) {
      const k = await p2pKanal()
      if (k && !kapali) {
        kanal = k
        if (await elSikis(k, S.p2pMs)) return true
        if (kanal === k) { k.kapat(); kanal = null }
      }
    }
    if (kapali) return false
    if (var_ && (await var_) === false) return false   // az önce bakıldı: kutusunu dinleyen yok
    if (kapali) return false
    // Bağlantı sunucusu tahtayı tanımıyorsa büyük olasılıkla kapalıdır: yedek hat her seferinde değil, iki denemede bir sorulur.
    if (sunucudaYok && deneme > 1 && deneme % 2) return false
    const k = roleKanal(); kanal = k
    // Teslim edilen isteğin yanıtı yolda çarpışıp kaybolabilir (kutuya aynı anda tek gönderici): açık tahta "Kapalı" yazılmasın.
    if (await elSikis(k, S.merhabaMs) || (teslim && kanal === k && !kapali && await elSikis(k, S.merhabaMs))) { if (dene) p2pOlmadi = Date.now(); return true }
    if (kanal === k) { k.kapat(); kanal = null }
    return false
  }

  // Ana döngü: bağlan → kopana kadar bekle → yeniden bağlan. Bağlanamazsa artan aralıkla yeniden dene.
  ;(async () => {
    let ilk = p2pDenenir() ? varMi() : null   // yanıt istemediği için sırayı beklemez
    if (gecikmeMs > 0) await uyu(gecikmeMs, true)
    while (!kapali) {
      let ok = false
      const var_ = ilk || (p2pDenenir() ? varMi() : null); ilk = null
      try { ok = await baglanDene(var_) } catch (e) { if (kanal) { kanal.kapat(); kanal = null } }   // beklenmeyen hata döngüyü öldürmesin
      if (kapali) break
      if (ok && kanal) {
        deneme = 0
        const kopma = new Promise((r) => { kopmaCoz = r })
        await baglandi(kanal)
        await kopma
        continue
      }
      if (!imzaHatasi) olay({ tur: 'hata', neden: 'ulasilamadi' })
      kimlikSor()
      await uyu(S.tekrar[Math.min(deneme++, S.tekrar.length - 1)], true)
    }
  })()

  // Yoklama (v2.87): imzalı 'durum' sorulur; süresinde hiçbir imzalı mesaj gelmezse bağlantı kopmuştur. Yanıt durumu da tazeler.
  function yokla() {
    if (yoklaniyor || kapali || !bagli || !kanal || aktariyor) return
    yoklaniyor = true
    const k = kanal, once = sonSinyal
    komut('durum', undefined, 2 * S.bosMs).catch(() => {})   // dinleyen yoksa komut() bağlantıyı hemen koparır
    setTimeout(() => { yoklaniyor = false; if (kanal === k && bagli && !aktariyor && sonSinyal === once) koptu() }, S.yoklaMs[k.tur])
  }
  // Bekçi: uzun süre imzalı mesaj yoksa bağlantı kopmuş sayılır; yedek hatta oturum düşmesin diye arada 'durum' komutu.
  const bekci = setInterval(() => {
    if (kapali || !bagli) return
    if (Date.now() - sonSinyal > S.sessizlikMs) { koptu(); return }
    if (kanal && Date.now() - sonSinyal > S.yoklaSonraMs[kanal.tur]) yokla()
    if (kanal && kanal.tur === 'role' && Date.now() - sonKomut > S.canliTutMs) komut('durum').catch(() => {})
  }, S.bekciMs)

  function bagliBekle(ms) {
    if (bagli && sayac.meydanOkuma) return Promise.resolve(true)
    return new Promise((r) => { bagliBekleyenler.add(r); setTimeout(() => { bagliBekleyenler.delete(r); r(false) }, ms) })
  }

  async function komut(adi, veri, bosMs = 0) {
    if (kapali) throw new Error('bağlantı kapalı')
    if (!(await bagliBekle(S.komutBekleMs))) throw new Error('tahta bağlı değil')
    const k = kanal
    if (adi === 'pin-degistir' && k.tur === 'role') throw new Error('PIN yalnızca doğrudan bağlantıyla gönderilir (yedek hat açık)')
    const govde = sayac.govde(adi, veri)
    sonKomut = Date.now()
    const y = yanitBekle((g) => g.t === 'yanit' && g.sira === govde.sira)
    try { const z = komutYap(govde, gizli); await k.gonder(belge ? yetkiliKomutZarfi(z, belge) : z, bosMs) } catch (e) { y.iptal(); if (kanal === k) koptu(); throw e }
    try { return await y.soz } catch (e) {
      // Yanıt gelmediyse komut yolda kalmış ya da tahta oturumu düşmüş olabilir: bağlantı baştan kurulur.
      if (kanal === k && bagli) koptu()
      throw e
    }
  }
  // komutAdi 'ayar-guncelle' (v2.15): Tahta Ayar betiği aynı parça yolundan gider; kilit yeniden başlamaz.
  let gonderimNo = 0   // guncellemeDurdur() ya da yeni gönderim eskisini bir sonraki parçada bitirir
  const guncellemeDurdur = () => { gonderimNo++ }
  async function guncellemeGonder(...a) { aktariyor++; try { return await paketGonder(...a) } finally { aktariyor-- } }
  async function paketGonder(buf, manifesto, ilerleme = () => {}, komutAdi = 'guncelle') {
    const u = new Uint8Array(buf), toplam = Math.max(1, Math.ceil(u.length / PARCA)), benim = ++gonderimNo
    if (!(await komut('guncelle-basla', { boyut: u.length, toplam })).ok) throw new Error('tahta güncellemeyi başlatmadı')
    const k = kanal
    for (let no = 0; no < toplam; no++) {
      if (kanal !== k) throw new Error('bağlantı koptu')
      if (benim !== gonderimNo) throw new Error('durduruldu')
      const p = u.subarray(no * PARCA, (no + 1) * PARCA)
      const y = yanitBekle((g) => g.t === 'parca-tamam' && g.no === no)
      try { await k.gonder({ t: 'parca', no, toplam, veri: k.tur === 'p2p' ? p.slice().buffer : b64(p) }) } catch (e) { y.iptal(); throw e }
      if (!(await y.soz).ok) throw new Error('parça reddedildi')
      sonKomut = Date.now()
      ilerleme((no + 1) / toplam)
    }
    if (benim !== gonderimNo) throw new Error('durduruldu')
    const r = await komut(komutAdi, { manifesto })
    // Kurulunca tahtadaki kilit yeni sürümle yeniden açılır, eski oturum ölür. Bağlantı hemen baştan kurulur:
    // yoksa panel eski oturuma komut gönderip (Aç gibi) yanıt bekler, sürüm de eski görünür (v2.14.2).
    // Tahta açıksa (kilit 1.0.51+) yalnız hazırlar, yeniden açılmaz: bağlantı sürer.
    if (r.ok && komutAdi === 'guncelle' && !(r.veri && r.veri.bekliyor) && kanal === k && bagli) koptu()
    return r
  }
  // Sayfa yeniden görünür olunca / internet dönünce: bağlı değilse beklemeden dene, bağlıysa durumu hemen tazele.
  function yenidenDene() {
    if (kapali) return
    if (!bagli) {
      deneme = 0
      if (Date.now() - sonKimlik > S.kimlikAraMs) sonKimlik = -Infinity
      if (uyandir) uyandir()
      return
    }
    // Yedek hatta dinlenmeyen kutunun oturumunu tahta kapatır: uzun aradan sonra yoklamadan yeniden kurulur.
    // Doğrudan bağlantı uykudan sağ çıkmış olabilir: önce yoklanır.
    const sessiz = Date.now() - sonSinyal
    if (kanal && kanal.tur === 'role' && sessiz > 40000) koptu()
    else if (sessiz > 3000) yokla()
  }
  function kapat() {
    if (kapali) return
    kapali = true; clearInterval(bekci)
    koptu()
    if (uyandir) uyandir()
    for (const r of bagliBekleyenler) r(false)
    bagliBekleyenler.clear()
  }
  return { komut, guncellemeGonder, guncellemeDurdur, kapat, yenidenDene, get tur() { return kanal ? kanal.tur : null }, get bagli() { return bagli } }
}
