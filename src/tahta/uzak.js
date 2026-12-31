// KAYNAK: tahta-kilit/shared/uzak.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Uzaktan ekran hattı (1.0.73): panel ↔ tahtadaki uzaktan ekran süreci. Önce aynı ağdan doğrudan (PeerJS), olmazsa Cloudflare
// aktarması (WebSocket). İki yolda da aynı uçtan uca şifreleme: ana anahtarı panel üretir, tahtanın kutusuna kapatıp yollar;
// aradaki sunucular içeriği göremez. Firebase kullanılmaz. Tarayıcıda ve Node 22+'da çalışır.
// Her buluşmada iki taraf yeni tuz yollar; yön başına ayrı AES-GCM anahtarı türer. Sıra numarası geri gidemez.
export const UZAK_SURUM = '1.0.73', UZAK_ADRES = 'https://kilit-aktarma.karadenizmehmet.workers.dev', UZAK_SURE_SN = 3600
export const UZAK_KIPLER = ['ekran', 'arka']   // ekran: açık tahtada yardım, arka: kilitli tahtada arkadaki masaüstü
const NABIZ = 5000, OLU = 13000, DOGRUDAN_MS = 8000, DENEME_MS = 3500, PARCA = 64 * 1024

const kripto = () => globalThis.crypto
const metin = (s) => new TextEncoder().encode(s)
export const b64url = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const cozB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const birlestir = (...p) => { const r = new Uint8Array(p.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of p) { r.set(x, i); i += x.length } return r }

// Aktarma odası: <bitiş, saniye>.<rastgele>. Bilet = panel anahtarıyla Ed25519("<rol>|<oda>"); sunucu yalnız bunu denetler.
export const uzakOdaUret = (simdi = Date.now()) => String(Math.floor(simdi / 1000) + UZAK_SURE_SN) + '.' + b64url(kripto().getRandomValues(new Uint8Array(16)))
export const biletMetni = (rol, oda) => metin(rol + '|' + oda)
export const uzakOdaGecerli = (oda, bilet) => /^\d{10}\.[\w-]{22}$/.test(oda || '') && /^[\w-]{86}$/.test(bilet || '')
// Doğrudan hattın PeerJS adı anahtardan türer: tanışma sunucusundaki başkaları tahmin edemez.
export async function uzakPeerAdi(ana) {
  const k = await kripto().subtle.importKey('raw', ana, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const h = new Uint8Array(await kripto().subtle.sign('HMAC', k, metin('uzak-peer')))
  return 'tku-' + Array.from(h.subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function anahtarlar(ana, tuzTahta, tuzPanel) {
  const h = await kripto().subtle.importKey('raw', ana, 'HKDF', false, ['deriveKey'])
  const tur = (yon) => kripto().subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: birlestir(tuzTahta, tuzPanel), info: metin('kilit-pano uzaktan 2 ' + yon) }, h, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  return { tahta: await tur('tahta'), telefon: await tur('telefon') }
}

export class Hat {
  // ws(): WebSocket benzeri yeni bağlantı. yineleMs: yeniden deneme aralığı (verilmezse giderek uzar). olay: durum(ad), acildi(), mesaj(Uint8Array)
  constructor({ rol, ana, olay, ws, yineleMs = 0 }) {
    Object.assign(this, { yineleMs, rol, ana, olay, yeniWs: ws, bitti: false, deneme: 0, kopma: 0, ws: null, k: null })
    this.karsiRol = rol === 'tahta' ? 'telefon' : 'tahta'
    this.baglan()
  }

  baglan() {
    if (this.bitti) return
    this.olay.durum('baglaniyor')
    const ws = this.ws = this.yeniWs(); ws.binaryType = 'arraybuffer'
    let son = Date.now(), acildi = false, kapandi = false
    const kapan = (kod) => {
      if (kapandi) return
      kapandi = true; clearInterval(n)
      if (this.ws !== ws) return
      this.sifirla(); this.ws = null
      if (acildi && !this.bitti) this.kopma++
      if (kod === 4408 || kod === 4409) this.bitti = true
      this.olay.durum(kod === 4408 ? 'sure' : kod === 4409 ? 'baskasi' : 'koptu')
      if (!this.bitti) setTimeout(() => this.baglan(), this.yineleMs || Math.min(500 * 2 ** this.deneme++, 5000))
    }
    const n = setInterval(() => {
      if (Date.now() - son > OLU) { try { ws.close() } catch {} kapan(0) } else if (ws.readyState === 1) ws.send('p')
    }, NABIZ)
    ws.onopen = () => { acildi = true; son = Date.now(); this.deneme = 0; this.olay.durum('bekliyor') }
    ws.onclose = (e) => kapan(e.code)
    ws.onerror = () => {}
    ws.onmessage = (e) => {
      son = Date.now()
      if (this.ws !== ws) return
      if (typeof e.data !== 'string') { const b = new Uint8Array(e.data); this.alSira = this.alSira.then(() => this.al(b)).catch(() => {}); return }
      if (e.data === 'P') return
      let m; try { m = JSON.parse(e.data) } catch { return }
      if (m.t === 'karsi') { this.sifirla(); if (m.var) this.tuzYolla(); else this.olay.durum('bekliyor') }
    }
    this.sifirla()
  }

  sifirla() { this.nesil = (this.nesil || 0) + 1; this.k = this.tuz = this.karsiTuz = null; this.no = 0; this.sonNo = 0; this.alSira = Promise.resolve(); this.verSira = Promise.resolve() }
  tuzYolla() { this.tuz = kripto().getRandomValues(new Uint8Array(16)); this.ws.send(birlestir(new Uint8Array([0]), this.tuz)); if (this.karsiTuz) return this.tureT() }

  async tureT() {
    const nesil = this.nesil, a = [this.tuz, this.karsiTuz]; if (this.rol !== 'tahta') a.reverse()
    const k = await anahtarlar(this.ana, ...a)
    if (nesil !== this.nesil) return
    this.k = k; this.olay.durum('bagli'); this.olay.acildi()
  }

  async al(b) {
    if (b[0] === 0 && b.length === 17) { if (this.karsiTuz) return; this.karsiTuz = b.slice(1); if (this.tuz) await this.tureT(); return }
    if (b[0] !== 1 || !this.k || b.length < 25) return
    const nesil = this.nesil, no = Number(new DataView(b.buffer, b.byteOffset).getBigUint64(1))
    if (no <= this.sonNo) return
    const acik = await kripto().subtle.decrypt({ name: 'AES-GCM', iv: birlestir(new Uint8Array(4), b.subarray(1, 9)) }, this.k[this.karsiRol], b.subarray(9))
    if (nesil !== this.nesil) return
    this.sonNo = no; this.olay.mesaj(new Uint8Array(acik))
  }

  // Sıra korunur: şifreleme eşzamansız olsa da paketler numara sırasıyla çıkar
  yolla(veri) {
    if (!this.k || !this.ws || this.ws.readyState !== 1) return false
    const nesil = this.nesil, k = this.k[this.rol], ws = this.ws, bas = new Uint8Array(9)
    bas[0] = 1; new DataView(bas.buffer).setBigUint64(1, BigInt(++this.no))
    const s = kripto().subtle.encrypt({ name: 'AES-GCM', iv: birlestir(new Uint8Array(4), bas.subarray(1)) }, k, veri)
    this.verSira = this.verSira.then(async () => { const p = birlestir(bas, new Uint8Array(await s)); if (nesil === this.nesil && ws.readyState === 1) ws.send(p) }).catch(() => {})
    return true
  }
  json(m) { return this.yolla(birlestir(new Uint8Array([0]), metin(JSON.stringify(m)))) }
  kapat() { if (this.bitti) return; this.bitti = true; const w = this.ws; this.verSira.then(() => { try { w && w.close(1000) } catch {} }) }
}

// ---- Aktarma (Cloudflare) ----
export const aktarmaWs = ({ adres = UZAK_ADRES, rol, oda, bilet }) => () => new WebSocket(`${adres.replace(/^http/, 'ws')}/ws?r=${rol}&o=${oda}&b=${bilet}`)

// ---- Doğrudan (PeerJS) ----
// PeerJS bağlantısını WebSocket gibi gösterir: Hat iki yolda da aynı kalır. İleti büyükse parçalanır ([1] sürüyor, [0] son).
class KanalWs {
  constructor() { Object.assign(this, { readyState: 0, onopen: null, onclose: null, onmessage: null, c: null, parca: [], kapandi: false }) }
  tak(c, gelenler = []) {
    this.c = c; this.readyState = 1
    if (this.onopen) this.onopen()
    this.ver('{"t":"karsi","var":true}')
    for (const v of gelenler) this.geldi(v)
  }
  ver(data) { if (!this.kapandi && this.onmessage) this.onmessage({ data }) }
  geldi(v) {
    if (typeof v === 'string') { if (v === 'p') { try { this.c.send('P') } catch {} return } return v === 'P' ? this.ver(v) : undefined }   // 'karsi' yalnız yerelde üretilir
    const b = v instanceof Uint8Array ? v : new Uint8Array(v)
    this.parca.push(b.subarray(1))
    if (b[0] === 1) { if (this.parca.length > 64) this.close(); return }
    const t = birlestir(...this.parca); this.parca = []; this.ver(t.buffer)
  }
  send(v) {
    if (typeof v === 'string') { this.c.send(v); return }
    for (let i = 0; i < v.length; i += PARCA) this.c.send(birlestir(new Uint8Array([i + PARCA < v.length ? 1 : 0]), v.subarray(i, i + PARCA)))
  }
  koptu(code = 1006) { if (this.kapandi) return; this.kapandi = true; this.readyState = 3; if (this.onclose) this.onclose({ code }) }
  close(code = 1000) { const c = this.c; if (c) try { c.close() } catch {} this.koptu(code); if (this.bitince) this.bitince() }
}
const secenek = (s) => ({ debug: 0, config: { iceServers: [] }, ...s })   // yalnız aynı ağ: STUN/TURN denenmez, uzaktaysa Cloudflare

// Tahta: tek PeerJS adıyla dinler. Yeni gelen bağlantı eskisinin yerine geçer.
export function dogrudanDinle({ Peer, ad, sunucular = [{}] }) {
  let peer = null, ws = null, bekleyen = null, kapali = false, z = null
  const ver = () => { if (ws && ws.readyState === 0 && !ws.kapandi && bekleyen) { const b = bekleyen; bekleyen = null; b.ws = ws; ws.tak(b.c, b.gelen); b.gelen = null } }
  function ac(sira = 0) {
    if (kapali || !sunucular.length) return
    const p = peer = new Peer(ad, secenek(sunucular[sira % sunucular.length])); let bitti = false
    const yeniden = (ms) => { if (bitti || kapali) return; bitti = true; try { p.destroy() } catch {} z = setTimeout(() => ac(sira + 1), ms) }
    p.on('error', (e) => { if (e.type !== 'peer-unavailable' && e.type !== 'webrtc') yeniden(3000) })
    p.on('disconnected', () => { if (!bitti && !kapali && !p.destroyed) setTimeout(() => { try { if (!p.destroyed) p.reconnect() } catch { yeniden(3000) } }, 1500) })
    p.on('connection', (c) => {
      const b = { c, gelen: [], ws: null }
      c.on('open', () => { if (bekleyen) try { bekleyen.c.close() } catch {} bekleyen = b; if (ws && ws.readyState === 1) ws.close(4000); ver() })
      c.on('data', (v) => { if (b.ws) b.ws.geldi(v); else if (b.gelen && b.gelen.length < 50) b.gelen.push(v) })
      const son = () => { if (b.ws) b.ws.koptu(); else if (bekleyen === b) bekleyen = null }
      c.on('close', son); c.on('error', son)
    })
  }
  ac()
  return {
    // Bağlantı gelene kadar Hat'ın nabız denetimi bekletilir ('P' yerelden verilir).
    ws: () => { const w = ws = new KanalWs(); w.yokla = setInterval(() => { if (w.kapandi) clearInterval(w.yokla); else if (w.readyState === 0) w.ver('P') }, NABIZ); setTimeout(ver, 0); return w },
    kapat: () => { kapali = true; clearTimeout(z); if (ws) { clearInterval(ws.yokla); ws.close() } setTimeout(() => { try { peer && peer.destroy() } catch {} }, 300) },
  }
}
// Panel: her denemede yeni Peer; bağlanınca KanalWs açılır.
export const dogrudanWs = ({ Peer, ad, sunucular = [{}] }) => () => {
  const w = new KanalWs(); let p
  try { p = new Peer(undefined, secenek(sunucular[0])) } catch { setTimeout(() => w.koptu(), 0); return w }
  w.bitince = () => setTimeout(() => { try { p.destroy() } catch {} }, 200)
  const son = () => { clearTimeout(z); w.koptu(); w.bitince() }, z = setTimeout(() => { if (w.readyState === 0) son() }, DENEME_MS)   // tahta henüz dinlemiyorsa beklemeden yeniden denenir
  p.on('error', son)
  p.on('open', () => {
    if (w.kapandi) return w.bitince()
    const c = p.connect(ad, { reliable: true, serialization: 'raw' })
    c.on('open', () => (w.kapandi ? w.bitince() : w.tak(c))); c.on('data', (v) => w.geldi(v)); c.on('close', son); c.on('error', son)
  })
  return w
}

// Panel tarafı: doğrudan yol DOGRUDAN_MS içinde kurulamazsa aktarmaya geçer. Kurulmuş yol koparsa baştan dener.
// olay: durum(ad, yol), acildi(yol), mesaj(bayt)
export function uzakBaglan({ Peer, ad, ana, oda, bilet, adres, sunucular, olay, dogrudanMs = DOGRUDAN_MS }) {
  let hat = null, yol = null, kapali = false, z = null
  const kur = (y) => {
    if (kapali) return
    clearTimeout(z); if (hat) hat.kapat(); yol = y
    let bagliydi = false, h = null   // Hat kurulurken de durum bildirir: h o sırada boştur
    h = hat = new Hat({ rol: 'telefon', ana, yineleMs: y === 'dogrudan' ? 600 : 0, ws: y === 'dogrudan' ? dogrudanWs({ Peer, ad, sunucular }) : aktarmaWs({ adres, rol: 'telefon', oda, bilet }), olay: {
      durum: (d) => {
        if (h !== hat && hat) return
        if (d === 'bagli') { bagliydi = true; clearTimeout(z) }
        if (d === 'koptu' && bagliydi && y === 'dogrudan') { olay.durum('koptu', y); setTimeout(() => { if (h === hat) kur('dogrudan') }, 300); return }
        olay.durum(d, y)
      },
      acildi: () => { if (h === hat) olay.acildi(y) }, mesaj: (b) => { if (h === hat) olay.mesaj(b) } } })
    if (y === 'dogrudan') z = setTimeout(() => { if (h === hat) kur('aktarma') }, dogrudanMs)
  }
  kur(Peer ? 'dogrudan' : 'aktarma')
  return { yolla: (v) => hat.yolla(v), json: (m) => hat.json(m), yol: () => yol, kopma: () => hat.kopma, kapat: () => { kapali = true; clearTimeout(z); hat.kapat() } }
}

// Tahta tarafı: iki yolda da bekler; en son 'merhaba' diyen yol geçerlidir.
export function uzakDinle({ Peer, ad, ana, oda, bilet, adres, sunucular, olay }) {
  const hatlar = {}; let etkin = null, bitti = false
  const dinleyici = Peer ? dogrudanDinle({ Peer, ad, sunucular }) : null
  const kur = (y, ws) => {
    const h = hatlar[y] = new Hat({ rol: 'tahta', ana, ws, yineleMs: y === 'dogrudan' ? 200 : 0, olay: {
      durum: (d) => { if (d === 'sure' && !bitti) { bitti = true; olay.durum('sure', y) } else if (etkin === y && d !== 'bagli') { etkin = null; olay.durum('koptu', y) } },
      acildi: () => {},
      mesaj: (b) => {
        const m = jsonMu(b)
        if (m && m.t === 'merhaba') { etkin = y; olay.durum('bagli', y); return }
        if (etkin === y) olay.mesaj(b, m)
      } } })
    return h
  }
  kur('aktarma', aktarmaWs({ adres, rol: 'tahta', oda, bilet }))
  if (dinleyici) kur('dogrudan', dinleyici.ws)
  return {
    yolla: (v) => !!etkin && hatlar[etkin].yolla(v), json: (m) => !!etkin && hatlar[etkin].json(m), yol: () => etkin, bagli: () => !!etkin,
    kopma: () => (etkin ? hatlar[etkin].kopma : 0),
    kapat: () => { bitti = true; for (const h of Object.values(hatlar)) h.kapat(); if (dinleyici) setTimeout(dinleyici.kapat, 200) },
  }
}

// Açık paketin ilk baytı: 0 JSON, 1 görüntü [1][anahtar kare][u32 no][veri], 2 kare alındı [2][u32 no]
export const jsonMu = (b) => { if (b[0] !== 0) return null; try { return JSON.parse(new TextDecoder().decode(b.subarray(1))) } catch { return null } }
export function karePaketi(no, anahtar, veri) { const r = new Uint8Array(6 + veri.byteLength); r[0] = 1; r[1] = anahtar ? 1 : 0; new DataView(r.buffer).setUint32(2, no); r.set(veri, 6); return r }
export function alindiPaketi(no) { const r = new Uint8Array(5); r[0] = 2; new DataView(r.buffer).setUint32(1, no); return r }
export const sayi = (b, i) => new DataView(b.buffer, b.byteOffset).getUint32(i)
