// Panel ↔ tahta bağlantısı: önce PeerJS (WebRTC), olmazsa yedek hat (ppng.io). Mehmet Karadeniz, 2026-2027
// Tahtadan gelen her şey (merhaba, durum, yanıt, parça onayı) tahtanın açık anahtarıyla doğrulanır ve
// bu oturumun meydan okumasına / panelin nonce'una bağlıdır. İmzasız ya da eski mesajlar yok sayılır.
import { dogrula } from './imza.js'
import { komutYap } from './protokol.js'
import { ROLE_KOK, ROLE_ONEK, yeniKutu, zarfYap, zarfCoz } from './role.js'

const PARCA = 256 * 1024
const YANIT_MS = 30000
const SESSIZLIK_MS = 75000
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000))); return btoa(s) }
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const rastgele = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (x) => (x < 16 ? '0' : '') + x.toString(16)).join('')

// Saf: meydan okuma + artan sıra takibi
export class KomutSayaci {
  constructor(hedef) { this.hedef = hedef; this.meydanOkuma = null; this.sira = 0 }
  merhabaAl(g) { this.meydanOkuma = g.meydanOkuma; this.sira = 0 }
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

// Paylaşılan yedek hat gelen kutusu
const roleDinleyiciler = new Map()
let roleKutu = null
function roleBaslat(kok) {
  if (roleKutu) return roleKutu
  roleKutu = yeniKutu()
  ;(async () => {
    let hata = 0
    for (;;) {
      try {
        const r = await fetch(kok + ROLE_ONEK + roleKutu, { cache: 'no-store' })
        if (!r.ok) throw new Error('kutu ' + r.status)
        const z = zarfCoz(await r.text()); hata = 0
        const f = z && roleDinleyiciler.get(z.kimden)
        if (f) f(z.m)
      } catch (e) { hata++; await bekle(Math.min(1000 * hata, 10000)) }
    }
  })()
  return roleKutu
}
// Aynı tahta kutusuna aynı anda tek gönderici olabilir: zaman aşımı ve yeniden denemeyle gönder.
async function roleGonder(adres, govde) {
  for (let d = 0; d < 5; d++) {
    const ac = new AbortController(), z = setTimeout(() => ac.abort(), 15000)
    try { const r = await fetch(adres, { method: 'POST', body: govde, signal: ac.signal }); if (r.ok) return } catch (e) { if (e.name === 'AbortError') throw new Error('tahta yanıt vermiyor') } finally { clearTimeout(z) }
    await bekle(300 + Math.random() * 700 * (d + 1))
  }
  throw new Error('gönderilemedi')
}

export function tahtaBaglan(tahta, { gizli, peerSunucu, roleSunucu = ROLE_KOK, rolePayi = 12000, olay = () => {} }) {
  const sayac = new KomutSayaci(tahta.id)
  let gonder = null, tur = null, kapali = false, conn = null, nonce = null, sonSinyal = Date.now()
  let merhabaCoz = null, merhabaSoz = null, p2pNeden = null   // yedek hatta neden düşüldü: 'sunucu' | 'dogrudan'
  const bekleyenler = []   // { f, coz, red, z }

  function al(m) {
    const d = gelenDogrula(m, tahta.acikAnahtar, sayac, nonce)
    if (!d) { if (m && m.govde && m.govde.t === 'merhaba' && !dogrula(m, tahta.acikAnahtar)) olay({ tur: 'hata', neden: 'imza' }); return }
    sonSinyal = Date.now()
    if (d.tur === 'merhaba') {
      sayac.merhabaAl(d.govde); nonce = null; if (merhabaCoz) merhabaCoz(true)
      const surum = d.govde.surum
      if (tur === 'p2p' && conn) agOlc(conn).then((ag) => olay({ tur: 'baglandi', yol: tur, ag, surum }))
      else olay({ tur: 'baglandi', yol: tur, ag: null, neden: tur === 'role' ? p2pNeden : null, surum })
      return
    }
    if (d.tur === 'durum') { olay({ tur: 'durum', durum: d.govde }); return }
    const i = bekleyenler.findIndex((b) => b.f(d.govde))
    if (i >= 0) { const b = bekleyenler.splice(i, 1)[0]; clearTimeout(b.z); b.coz(d.govde) }
  }
  function yanitBekle(f) {
    return new Promise((coz, red) => {
      const b = { f, coz, red }
      b.z = setTimeout(() => { bekleyenler.splice(bekleyenler.indexOf(b), 1); red(new Error('yanıt yok')) }, YANIT_MS)
      bekleyenler.push(b)
    })
  }
  // Yeni el sıkışma: yeni nonce → tahta yeni meydan okuma verir, eski oturumdaki bekleyen komutlar geçersizleşir.
  function elSikis() {
    nonce = rastgele(); sayac.meydanOkuma = null
    merhabaSoz = new Promise((r) => { merhabaCoz = r })
    gonder({ t: 'baglan', nonce }).catch(() => {})
    return merhabaSoz
  }
  const merhabaBekle = (ms) => Promise.race([merhabaSoz, bekle(ms).then(() => false)])

  async function p2pKur() {
    let peer
    try { peer = await peerAl(peerSunucu) } catch (e) { p2pNeden = 'sunucu'; throw e }
    p2pNeden = 'dogrudan'
    conn = peer.connect(tahta.peerId, { reliable: true })
    conn.on('data', al)
    conn.on('close', () => { if (tur === 'p2p' && !kapali) olay({ tur: 'koptu' }) })
    tur = 'p2p'; gonder = (m) => { if (!conn.open) return Promise.reject(new Error('kapalı')); conn.send(m); return Promise.resolve() }
    await new Promise((coz, red) => { conn.on('open', coz); conn.on('error', red); setTimeout(() => red(new Error('p2p')), rolePayi) })
    elSikis()
  }
  function roleKur() {
    if (conn) { try { conn.close() } catch (e) {} conn = null }
    const kutu = roleBaslat(roleSunucu)
    roleDinleyiciler.set(tahta.peerId, al)
    tur = 'role'
    gonder = (m) => roleGonder(roleSunucu + ROLE_ONEK + tahta.peerId, zarfYap(kutu, m))
    elSikis()
  }

  const hazir = (async () => {
    try { await p2pKur(); if (await merhabaBekle(rolePayi)) return } catch (e) {}
    if (kapali) return
    roleKur()
    if (!(await merhabaBekle(25000))) { olay({ tur: 'hata', neden: 'ulasilamadi' }); throw new Error('ulaşılamadı') }
  })()
  hazir.catch(() => {})

  // Uzun süre imzalı durum gelmezse yeniden el sık (yedek hat oturumu 10 dk'da kapanır, P2P kopabilir).
  const bekci = setInterval(() => {
    if (kapali || !gonder || !sayac.meydanOkuma || Date.now() - sonSinyal < SESSIZLIK_MS) return
    sonSinyal = Date.now(); olay({ tur: 'koptu' }); elSikis()
  }, 15000)

  async function komut(adi, veri) {
    await hazir
    if (adi === 'pin-degistir' && tur === 'role') throw new Error('PIN yalnızca doğrudan bağlantıyla gönderilir (yedek hat açık)')
    if (!sayac.meydanOkuma && !(await merhabaBekle(20000))) throw new Error('tahta yanıt vermiyor')
    const govde = sayac.govde(adi, veri)
    const yanit = yanitBekle((g) => g.t === 'yanit' && g.sira === govde.sira)
    try { await gonder(komutYap(govde, gizli)); return await yanit } catch (e) {
      // Yanıt gelmediyse komut yolda kalmış olabilir: yeni el sıkışmayla eski oturumu geçersiz kıl.
      elSikis(); throw e
    }
  }
  async function guncellemeGonder(buf, manifesto, ilerleme = () => {}) {
    await hazir
    const u = new Uint8Array(buf), toplam = Math.max(1, Math.ceil(u.length / PARCA))
    if (!(await komut('guncelle-basla', { boyut: u.length, toplam })).ok) throw new Error('tahta güncellemeyi başlatmadı')
    for (let no = 0; no < toplam; no++) {
      const p = u.subarray(no * PARCA, (no + 1) * PARCA)
      const ack = yanitBekle((g) => g.t === 'parca-tamam' && g.no === no)
      await gonder({ t: 'parca', no, toplam, veri: tur === 'p2p' ? p.slice().buffer : b64(p) })
      if (!(await ack).ok) throw new Error('parça reddedildi')
      ilerleme((no + 1) / toplam)
    }
    return komut('guncelle', { manifesto })
  }
  function kapat() {
    kapali = true; clearInterval(bekci)
    if (conn) { try { conn.close() } catch (e) {} }
    roleDinleyiciler.delete(tahta.peerId)
  }
  return { hazir, komut, guncellemeGonder, kapat, get tur() { return tur } }
}
