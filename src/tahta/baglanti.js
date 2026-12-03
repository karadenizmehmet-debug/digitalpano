// Panel ↔ tahta bağlantısı: önce PeerJS (WebRTC), olmazsa yedek hat (ppng.io). Mehmet Karadeniz, 2026-2027
// Tahtadan gelen merhaba ve durum, tahtanın açık anahtarıyla doğrulanır; tutmazsa bağlantı kullanılmaz.
import { dogrula } from './imza.js'
import { komutYap } from './protokol.js'
import { ROLE_KOK, ROLE_ONEK, yeniKutu, zarfYap, zarfCoz } from './role.js'

const PARCA = 256 * 1024
const YANIT_MS = 30000
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000))); return btoa(s) }
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))

// Saf: meydan okuma + artan sıra takibi
export class KomutSayaci {
  constructor(hedef) { this.hedef = hedef; this.meydanOkuma = null; this.sira = 0 }
  merhabaAl(g) { this.meydanOkuma = g.meydanOkuma; this.sira = 0 }
  govde(komut, veri) {
    if (!this.meydanOkuma) throw new Error('merhaba yok')
    return { komut, hedef: this.hedef, meydanOkuma: this.meydanOkuma, sira: ++this.sira, veri: veri || {} }
  }
}

// Paylaşılan PeerJS istemcisi (panel oturumu başına bir tane)
let peerSoz = null
function peerAl(sunucu) {
  if (!peerSoz) peerSoz = import('peerjs').then((m) => new Promise((coz, red) => {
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
        const z = zarfCoz(await r.text()); hata = 0
        const f = z && roleDinleyiciler.get(z.kimden)
        if (f) f(z.m)
      } catch (e) { hata++; await bekle(Math.min(1000 * hata, 10000)) }
    }
  })()
  return roleKutu
}

export function tahtaBaglan(tahta, { gizli, peerSunucu, roleSunucu = ROLE_KOK, rolePayi = 12000, olay = () => {} }) {
  const sayac = new KomutSayaci(tahta.id)
  let gonder = null, tur = null, kapali = false, merhabaCoz, conn = null
  const merhabaSoz = new Promise((r) => { merhabaCoz = r })
  const bekleyenler = []   // { f, coz, red, z }

  function al(m) {
    if (m && m.govde && m.govde.t === 'merhaba') {
      if (!dogrula(m, tahta.acikAnahtar)) { olay({ tur: 'hata', neden: 'imza' }); return }
      sayac.merhabaAl(m.govde); merhabaCoz(true); olay({ tur: 'baglandi', yol: tur, surum: m.govde.surum }); return
    }
    if (m && m.govde && m.govde.t === 'durum') { if (dogrula(m, tahta.acikAnahtar)) olay({ tur: 'durum', durum: m.govde }); return }
    const i = bekleyenler.findIndex((b) => b.f(m))
    if (i >= 0) { const b = bekleyenler.splice(i, 1)[0]; clearTimeout(b.z); b.coz(m) }
  }
  function yanitBekle(f) {
    return new Promise((coz, red) => { const b = { f, coz, red }; b.z = setTimeout(() => { bekleyenler.splice(bekleyenler.indexOf(b), 1); red(new Error('yanıt yok')) }, YANIT_MS); bekleyenler.push(b) })
  }

  async function p2pDene() {
    const peer = await peerAl(peerSunucu)
    conn = peer.connect(tahta.peerId, { reliable: true })
    conn.on('data', al)
    conn.on('close', () => { if (tur === 'p2p' && !kapali) olay({ tur: 'koptu' }) })
    tur = 'p2p'; gonder = (m) => { conn.send(m); return Promise.resolve() }
  }
  function roleKur() {
    if (conn) { try { conn.close() } catch (e) {} conn = null }
    const kutu = roleBaslat(roleSunucu)
    roleDinleyiciler.set(tahta.peerId, al)
    tur = 'role'
    gonder = (m) => fetch(roleSunucu + ROLE_ONEK + tahta.peerId, { method: 'POST', body: zarfYap(kutu, m) })
    return gonder({ t: 'baglan' })
  }

  const hazir = (async () => {
    try { await p2pDene(); if (await Promise.race([merhabaSoz, bekle(rolePayi).then(() => false)])) return } catch (e) {}
    if (kapali) return
    await roleKur()
    if (!(await Promise.race([merhabaSoz, bekle(25000).then(() => false)]))) { olay({ tur: 'hata', neden: 'ulasilamadi' }); throw new Error('ulaşılamadı') }
  })()
  hazir.catch(() => {})

  async function komut(adi, veri) {
    await hazir
    const z = komutYap(sayac.govde(adi, veri), gizli)
    const yanit = yanitBekle((m) => m && m.t === 'yanit')
    await gonder(z)
    return yanit
  }
  async function guncellemeGonder(buf, manifesto, ilerleme = () => {}) {
    await hazir
    const u = new Uint8Array(buf), toplam = Math.max(1, Math.ceil(u.length / PARCA))
    for (let no = 0; no < toplam; no++) {
      const p = u.subarray(no * PARCA, (no + 1) * PARCA)
      const ack = yanitBekle((m) => m && m.t === 'parca-tamam' && m.no === no)
      await gonder({ t: 'parca', no, toplam, veri: tur === 'p2p' ? p.slice().buffer : b64(p) })
      if (!(await ack).ok) throw new Error('parça reddedildi')
      ilerleme((no + 1) / toplam)
    }
    return komut('guncelle', { manifesto })
  }
  function kapat() {
    kapali = true
    if (conn) { try { conn.close() } catch (e) {} }
    roleDinleyiciler.delete(tahta.peerId)
  }
  return { hazir, komut, guncellemeGonder, kapat, get tur() { return tur } }
}
