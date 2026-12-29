// KAYNAK: tahta-kilit/shared/hat.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Dosya hattı (1.0.53): öğretmen telefonu ↔ tahtadaki dosya süreci. Önce doğrudan (PeerJS), olmazsa yedek hat (Piping
// Server). Her çerçeve iki tarafın bildiği anahtarla şifrelidir; ağdaki ya da aradaki sunucudaki kimse içeriği göremez.
// Telefon bağlanır, kopunca kendisi yeniden dener; tahta dinler. En son kurulan oturum geçerlidir.
// El sıkışma: merhaba {b} → merhaba {b,c} → hazir. Sonraki çerçeveler b+c'ye ve yöne bağlıdır, s hep artar:
// eski oturumdan ya da karşı yönden kopyalanan çerçeve açılmaz, yinelenen atılır.
import { cerceveYap, cerceveCoz } from './cerceve.js'

const P2P_MS = 8000, EL_MS = 20000, SESSIZ = { p2p: 20000, role: 60000 }, NABIZ = { p2p: 5000, role: 15000 }
const KUTU_MS = 45000, GOVDE_MS = 90000, TAMPON = 1024 * 1024, AZAMI_CERCEVE = 2 * 1024 * 1024
const ARALIK = [500, 1000, 2000, 4000, 8000, 15000]
export const HAT_PARCA = { p2p: 128 * 1024, role: 1024 * 1024 }
const rastgele = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u)))

// Aktar'daki ortak ücretsiz STUN / TURN listesi; çalışacağı garanti değildir, olmazsa yedek hatta geçilir.
export async function iceSunuculari() {
  const h = 'staticauth.openrelay.metered.ca', ad = (Math.floor(Date.now() / 1000) + 24 * 3600) + ':kilitpano', e = new TextEncoder()
  const k = await globalThis.crypto.subtle.importKey('raw', e.encode('openrelayprojectsecret'), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const sifre = b64(await globalThis.crypto.subtle.sign('HMAC', k, e.encode(ad)))
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: ['turn:' + h + ':80', 'turn:' + h + ':80?transport=tcp', 'turn:' + h + ':443', 'turns:' + h + ':443?transport=tcp'], username: ad, credential: sifre },
    { urls: 'turn:eu-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' },
  ]
}

// olay({ tur: 'bagli', yol } | { tur: 'koptu' } | { tur: 'veri', m } | { tur: 'ayrildi' }: telefon / panel işini bitirip kapattı, 1.0.54)
// peerSunucular: PeerJS seçenekleri (sıralı); boşsa yalnız yedek hat. roleKok: 'https://ppng.io/' gibi.
export function hatKur({ Peer, oda, anahtar, taraf, peerSunucular = [{}], roleKok = 'https://ppng.io/', ice = [], olay, p2pMs = P2P_MS, fetch: getir = (...a) => globalThis.fetch(...a) }) {
  const ben = taraf === 'tahta' ? 'b' : 't', karsi = ben === 'b' ? 't' : 'b'
  const kapatici = new AbortController(), kapali = () => kapatici.signal.aborted
  const kutu = (ad) => roleKok + 'tahta-dosya/' + ad
  let oturum = null, ayriliyor = false   // kurulmuş oturum
  const peerler = new Set()

  const bildir = (o) => { if (!ayriliyor) try { olay(o) } catch (e) { console.warn('dosya hattı', e) } }
  function birak(o) {
    if (!o || o.bitti) return
    o.bitti = true; clearInterval(o.nabiz); o.iptal.abort(); try { o.kanal.kapat() } catch {}
    if (oturum === o) { oturum = null; bildir({ tur: 'koptu' }) }
    if (o.koptu) o.koptu()
  }
  // kanal: { yol, yolla(bayt) → söz, kapat() }. Gönderim sırayla yapılır; yolla() yavaşsa gonder() da bekler.
  function oturumYap(kanal, ek) {
    const o = { kanal, ek, s: 0, gelenS: 0, sonAlim: Date.now(), sonGonderim: Date.now(), sira: Promise.resolve(), iptal: new AbortController(), bitti: false }
    o.gonder = (m) => {
      const is = o.sira.then(async () => { if (o.bitti) throw new Error('koptu'); await kanal.yolla(await cerceveYap({ ...m, s: ++o.s }, anahtar, ben + '|' + ek), o.iptal.signal); o.sonGonderim = Date.now() })
      o.sira = is.catch(() => { birak(o) }); return is
    }
    return o
  }
  function kur(o) {
    const eski = oturum; oturum = null
    if (eski) { eski.koptu = null; eski.bitti = true; clearInterval(eski.nabiz); eski.iptal.abort(); try { eski.kanal.kapat() } catch {}; bildir({ tur: 'koptu' }) }
    oturum = o; o.sonAlim = Date.now()
    o.nabiz = setInterval(() => {
      const yol = o.kanal.yol
      if (Date.now() - o.sonAlim > SESSIZ[yol]) return birak(o)
      if (Date.now() - o.sonGonderim > NABIZ[yol] && !o.nabizYolda) { o.nabizYolda = true; o.gonder({ t: 'nabiz' }).catch(() => {}).finally(() => { o.nabizYolda = false }) }
    }, 2500)
    bildir({ tur: 'bagli', yol: o.kanal.yol })
  }
  async function oturumdan(o, bayt) {
    const m = await cerceveCoz(bayt, anahtar, karsi + '|' + o.ek)
    if (o.bitti || !Number.isInteger(m.s) || m.s <= o.gelenS) return null
    o.gelenS = m.s; o.sonAlim = Date.now(); return m
  }
  const ver = (m) => { if (m && m.t === 'ayrildi' && ben === 'b') { birak(oturum); bildir({ tur: 'ayrildi' }); return } if (m && m.t !== 'nabiz' && m.t !== 'hazir') { delete m.s; bildir({ tur: 'veri', m }) }
    if (m && m.t === 'kapandi' && m.donecek && ben === 't') birak(oturum) }   // tahta odayı kapattı, sonra geri açacak: sessizlik beklenmeden yeniden denenir

  // ---- yedek hat ----
  async function yolla(ad, bayt, sinyal) {
    for (let d = 0; ; d++) {
      const ac = new AbortController(), z = setTimeout(() => ac.abort(), SESSIZ.role)
      try {
        const r = await getir(kutu(ad), { method: 'POST', body: bayt, signal: AbortSignal.any([ac.signal, kapatici.signal, ...(sinyal ? [sinyal] : [])]) })
        const t = await r.text()   // gövde bitince teslim edilmiştir
        if (r.ok && !/halfway/i.test(t)) return
        throw new Error('yedek hat ' + r.status)
      } catch (e) { if (kapali() || (sinyal && sinyal.aborted) || d >= 3) throw e; await bekle(400 * (d + 1)) } finally { clearTimeout(z) }
    }
  }
  // Kutudan tek çerçeve; süre dolarsa null. Uyuyan cihazda asılı kalan istek KUTU_MS sonra yenilenir.
  async function al(ad, sinyal) {
    const ac = new AbortController(); let z = setTimeout(() => ac.abort(), KUTU_MS)
    try {
      const r = await getir(kutu(ad), { cache: 'no-store', signal: AbortSignal.any([ac.signal, kapatici.signal, ...(sinyal ? [sinyal] : [])]) })
      if (!r.ok) { await r.text(); throw new Error('yedek hat ' + r.status) }
      clearTimeout(z); z = setTimeout(() => ac.abort(), GOVDE_MS)
      if (Number(r.headers.get('content-length')) > AZAMI_CERCEVE) throw new Error('büyük')
      const b = new Uint8Array(await r.arrayBuffer()); return b.length > AZAMI_CERCEVE ? null : b
    } catch (e) { if (ac.signal.aborted && !kapali() && !(sinyal && sinyal.aborted)) return null; throw e } finally { clearTimeout(z) }
  }
  const roleKanal = (ad) => ({ yol: 'role', yolla: (b, sinyal) => yolla(ad, b, sinyal), kapat() {} })

  // ---- doğrudan ----
  const p2pKanal = (c) => ({
    yol: 'p2p',
    async yolla(b, sinyal) {
      while ((c.dataChannel && c.dataChannel.bufferedAmount > TAMPON) || c.bufferSize > 0) { if (!c.open || sinyal.aborted) throw new Error('koptu'); await bekle(15) }
      if (!c.open) throw new Error('koptu')
      c.send(b)
    },
    kapat() { try { c.close() } catch {} },
  })
  const bayta = (v) => (v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : null)

  // ---- tahta: iki yoldan da dinler ----
  const adaylar = []   // merhaba almış, henüz 'hazir' demiş olmayan oturumlar (eski merhaba kopyası geçerli oturumu düşüremez)
  async function tahtaCerceve(bayt, kanalYap) {
    if (!bayt || bayt.length > AZAMI_CERCEVE) return
    if (oturum) { try { return ver(await oturumdan(oturum, bayt)) } catch {} }
    for (const a of adaylar) { try { const m = await oturumdan(a, bayt); if (m) { adaylar.length = 0; kur(a); ver(m) } return } catch {} }
    let m
    try { m = await cerceveCoz(bayt, anahtar, 't|') } catch { return }
    if (m.t !== 'merhaba' || !/^[0-9a-f]{24}$/.test(m.b)) return
    const c = rastgele(), kanal = kanalYap(m.b), a = oturumYap(kanal, m.b + c)
    adaylar.push(a); if (adaylar.length > 4) adaylar.shift()
    const yanit = await cerceveYap({ t: 'merhaba', b: m.b, c }, anahtar, 'b|')
    Promise.resolve(kanal.yolla(yanit, a.iptal.signal)).catch(() => {})
  }
  async function tahtaRole() {
    let hataSayisi = 0
    while (!kapali()) {
      try { const b = await al(oda + '-b'); hataSayisi = 0; if (b) await tahtaCerceve(b, (x) => roleKanal(oda + '-' + x)) } catch { if (kapali()) return; await bekle(ARALIK[Math.min(hataSayisi++, 5)]) }
    }
  }
  function tahtaPeer(sira = 0) {
    if (kapali() || !Peer || !peerSunucular.length) return
    const p = new Peer(oda, { debug: 0, ...(ice.length ? { config: { iceServers: ice } } : {}), ...peerSunucular[sira % peerSunucular.length] })
    peerler.add(p); p.on('close', () => peerler.delete(p))
    let bitti = false
    const sonraki = (ms) => { if (bitti) return; bitti = true; clearTimeout(z); if (!(oturum && oturum.kanal.yol === 'p2p')) try { p.destroy() } catch {}; setTimeout(() => tahtaPeer(sira + 1), ms) }
    const z = setTimeout(() => sonraki(0), 20000)
    p.on('open', () => clearTimeout(z))
    p.on('disconnected', () => { if (!bitti && !p.destroyed && !kapali()) setTimeout(() => { try { if (!p.destroyed) p.reconnect() } catch { sonraki(3000) } }, 2000) })
    p.on('error', (e) => { if (e.type !== 'peer-unavailable' && e.type !== 'webrtc') sonraki(5000) })
    p.on('connection', (c) => {
      let is = Promise.resolve(); const kanal = p2pKanal(c)
      c.on('data', (v) => { const b = bayta(v); is = is.then(() => tahtaCerceve(b, () => kanal)) })
      c.on('close', () => { is.then(() => { if (oturum && oturum.kanal === kanal) birak(oturum) }) })
    })
  }

  // ---- telefon: bağlanır ----
  function telefonP2p(sinyal) {
    return new Promise((tamam, red) => {
      if (!Peer || !peerSunucular.length) return red(new Error('peer yok'))
      const p = new Peer(undefined, { debug: 0, ...(ice.length ? { config: { iceServers: ice } } : {}), ...peerSunucular[0] })
      let kuruldu = false
      const vazgec = (e) => { if (kuruldu) return; clearTimeout(z); try { p.destroy() } catch {}; red(e) }
      const z = setTimeout(() => vazgec(new Error('zaman')), p2pMs)
      sinyal.addEventListener('abort', () => vazgec(new Error('kapandı')))
      p.on('error', vazgec)
      p.on('open', () => {
        const c = p.connect(oda, { reliable: true, serialization: 'raw' }), b = rastgele(); let o = null, is = Promise.resolve()
        const kanal = p2pKanal(c), kapat = kanal.kapat; kanal.kapat = () => { kapat(); try { p.destroy() } catch {} }
        c.on('open', async () => c.send(await cerceveYap({ t: 'merhaba', b }, anahtar, 't|')))
        c.on('close', () => { if (o) birak(o); else vazgec(new Error('koptu')) }); c.on('error', () => { if (o) birak(o); else vazgec(new Error('koptu')) })
        c.on('data', (v) => { const y = bayta(v); is = is.then(async () => {
          if (o) return ver(await oturumdan(o, y))
          const m = await cerceveCoz(y, anahtar, 'b|')
          if (m.t !== 'merhaba' || m.b !== b || typeof m.c !== 'string') return
          o = oturumYap(kanal, b + m.c); await o.gonder({ t: 'hazir' }); kuruldu = true; clearTimeout(z); tamam(o)
        }).catch(() => {}) })
      })
    })
  }
  async function telefonRole(sinyal) {
    const b = rastgele(), ad = oda + '-' + b, kanal = roleKanal(oda + '-b'), ac = new AbortController(), z = setTimeout(() => ac.abort(), EL_MS)
    const s = AbortSignal.any([ac.signal, sinyal])
    try {
      const yanit = al(ad, s); yanit.catch(() => {})
      await kanal.yolla(await cerceveYap({ t: 'merhaba', b }, anahtar, 't|'), s)
      const m = await cerceveCoz(await yanit, anahtar, 'b|')
      if (m.t !== 'merhaba' || m.b !== b || typeof m.c !== 'string') throw new Error('el sıkışma')
      const o = oturumYap(kanal, b + m.c)
      ;(async () => { let h = 0; while (!o.bitti && !kapali()) { let v = null; try { v = await al(ad, o.iptal.signal); h = 0 } catch { if (++h > 4) return birak(o); await bekle(500 * h); continue } if (v) try { ver(await oturumdan(o, v)) } catch {} } })()
      await o.gonder({ t: 'hazir' }); return o
    } finally { clearTimeout(z) }
  }
  let uyandir = null
  async function telefon() {
    let h = 0
    while (!kapali() && !ayriliyor) {
      let o = null
      try { o = await telefonP2p(kapatici.signal) } catch { if (!kapali()) try { o = await telefonRole(kapatici.signal) } catch {} }
      if (kapali()) { birak(o); return }
      if (o && !o.bitti) { h = 0; await new Promise((r) => { o.koptu = r; kur(o); if (o.bitti) r() }) }
      if (!kapali()) await Promise.race([bekle(ARALIK[Math.min(h++, 5)]), new Promise((r) => { uyandir = r })])
    }
  }

  if (ben === 'b') { tahtaRole(); tahtaPeer() } else telefon()
  return {
    gonder: (m) => (oturum ? oturum.gonder(m) : Promise.reject(new Error('koptu'))),
    yol: () => (oturum ? oturum.kanal.yol : null),
    dene: () => { if (uyandir) uyandir() },   // telefon öne gelince beklemeden dener
    // Telefon ya da panel kapatırken tahtaya haber verir: tahta onu yedek hatta 1 dakika daha bağlı sanmasın (1.0.54).
    kapat: () => {
      const o = oturum, bitir = () => { kapatici.abort(); birak(o); for (const p of peerler) try { p.destroy() } catch {} }
      if (ben === 'b' || !o || ayriliyor) return bitir()
      oturum = null; clearInterval(o.nabiz); bildir({ tur: 'koptu' }); ayriliyor = true
      Promise.race([o.gonder({ t: 'ayrildi' }).then(() => bekle(o.kanal.yol === 'p2p' ? 200 : 0)).catch(() => {}), bekle(1500)]).then(bitir)
    },
  }
}
