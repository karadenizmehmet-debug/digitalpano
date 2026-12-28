// KAYNAK: tahta-kilit/shared/aktarim.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// Dosya aktarımı (1.0.53): bağlantıdan bağımsız gönder / al. Bağlantı kopunca bekler, yenisi gelince (iki uç yeniden
// açılsa da) alıcıdaki yarımın kaldığı bayttan sürer. Tarayıcıda ve Node'da çalışır.
// Mesajlar: sor {id,ad,boyut,tur,g} → kaldi {n} | alindi | ret {neden}; p {yer,v}; son → alindi | kaldi; iptal; dur / surdur.
const KIMLIK = /^[A-Za-z0-9]{1,64}$/
const AZAMI_DENEME = 6
const YANIT_MS = 60000
const hata = (kod) => Object.assign(new Error(kod), { kod })

export async function aktarimKimligi({ ad, boyut, degisme, ilk }) {
  const b = new TextEncoder().encode(JSON.stringify([ad, boyut, degisme])), t = new Uint8Array(b.length + ilk.length)
  t.set(b); t.set(ilk, b.length)
  const o = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', t)).subarray(0, 16)
  return Array.from(o, (x) => x.toString(16).padStart(2, '0')).join('')
}

export class Aktarim {
  // depoAc({ id, ad, boyut, tur }) → { var, yaz(bayt), bitir(), birak(), sil() } (hepsi söz döndürür)
  // olay({ tur: 'sirada'|'basladi'|'ilerleme'|'bekliyor'|'bitti'|'iptal'|'hata', yon: 'giden'|'gelen', id, ad, boyut, n, kod, sonuc })
  constructor({ depoAc, olay = () => {}, parca = 256 * 1024, azami = Infinity, kalanAzami = Infinity, ust = 32 * 1024 * 1024, alt = 8 * 1024 * 1024, yanitMs = YANIT_MS }) {
    Object.assign(this, { depoAc, olay, parca, azami, kalanAzami, ust, alt, yanitMs })
    this.yolla = null; this.nesil = 0; this.bekleyen = 0; this.kapandi = false
    this.gelen = new Map(); this.alinan = new Map(); this.giden = new Map()
    this.kuyruk = Promise.resolve()      // giden dosyalar sırayla
    this.isler = Promise.resolve()       // gelen mesajlar sırayla
    this.baglantiBekleyen = new Set()
  }

  baglantiDegisti(yolla) {
    this.nesil++; this.yolla = yolla
    for (const g of this.giden.values()) if (g.yanit) g.yanit.red(hata('koptu'))
    if (yolla) { const l = [...this.baglantiBekleyen]; this.baglantiBekleyen.clear(); l.forEach((f) => f()) }
  }
  _bagli() { return this.yolla ? Promise.resolve() : new Promise((r) => this.baglantiBekleyen.add(r)) }
  async _gonder(m) { if (!this.yolla) throw hata('koptu'); return this.yolla(m) }
  _soyle(m) { return this._gonder(m).catch(() => {}) }

  // ---- giden ----
  // Aynı dosya zaten sıradaysa ikinci kez eklenmez, süren gönderimin sözü döner. g: gönderim numarası; alıcı 'aldım'
  // yanıtını yalnız aynı gönderimin yinelemesine verir (Gelen'den silinmiş dosya yeniden yazılır).
  dosyaGonder(d) {
    const eski = this.giden.get(d.id)
    if (eski) return eski.soz
    const g = { d, no: Math.random().toString(36).slice(2, 12), n: 0, dur: false, iptal: false, yanit: null, surdur: null }
    this.giden.set(d.id, g)
    const is = this.kuyruk.then(() => this._gonderSuren(g))
    this.kuyruk = is.catch(() => {}); g.soz = is
    this.olay({ tur: 'sirada', yon: 'giden', id: d.id, ad: d.ad, boyut: d.boyut, n: 0 })
    return is
  }
  async _gonderSuren(g) {
    const { id, ad, boyut } = g.d, bilgi = { yon: 'giden', id, ad, boyut }
    let deneme = 0, enUzak = 0
    try {
      for (;;) {
        if (g.iptal) { if (g.neden) throw hata(g.neden); this.olay({ tur: 'iptal', ...bilgi }); return 'iptal' }
        if (!this.yolla) { this.olay({ tur: 'bekliyor', ...bilgi, n: g.n }); await Promise.race([this._bagli(), new Promise((r) => { g.uyan = r })]); continue }
        try { await this._birTur(g, bilgi); this.olay({ tur: 'bitti', ...bilgi, n: boyut }); return 'tamam' } catch (e) {
          if (g.iptal || e.kod === 'iptal') { g.iptal = true; continue }
          if (e.kalici) throw e
          if (g.n > enUzak) { enUzak = g.n; deneme = 0 }
          if (this.yolla && ++deneme >= AZAMI_DENEME) throw hata('gonderilemedi')
          if (this.yolla) await new Promise((r) => setTimeout(r, 200 * deneme))
        }
      }
    } catch (e) { this._soyle({ t: 'iptal', id }); this.olay({ tur: 'hata', ...bilgi, kod: e.kod || 'gonderilemedi' }); throw e } finally { this.giden.delete(id) }
  }
  _yanitBekle(g) {
    if (g.yanit) g.yanit.red(hata('koptu'))
    const p = new Promise((tamam, red) => {
      const z = setTimeout(() => y.red(hata('zaman')), this.yanitMs)
      const bitir = (f) => (v) => { clearTimeout(z); if (g.yanit === y) g.yanit = null; f(v) }
      const y = { tamam: bitir(tamam), red: bitir(red) }; g.yanit = y
    })
    p.catch(() => {}); return p
  }
  async _birTur(g, bilgi) {
    const { id, ad, boyut, tur, dilim } = g.d, nesil = this.nesil
    g.dur = false
    const sor = async (m) => { const y = this._yanitBekle(g); try { await this._gonder(m) } catch (e) { if (g.yanit) g.yanit.red(e); throw e } return y }
    let y = await sor({ t: 'sor', id, ad, boyut, tur: tur || '', g: g.no })
    this.olay({ tur: 'basladi', ...bilgi, n: y.n || 0 })
    while (!y.tam) {
      let yer = Math.min(y.n, boyut); g.n = yer
      while (yer < boyut) {
        while (g.dur && !g.iptal && this.nesil === nesil) await new Promise((r) => { g.uyan = r; setTimeout(r, 1000) })
        if (g.iptal) throw hata('iptal')
        if (this.nesil !== nesil) throw hata('koptu')
        let v
        try { v = await dilim(yer, Math.min(boyut, yer + this.parca)) } catch { throw Object.assign(hata('okunamadi'), { kalici: true }) }
        if (!v || !v.length) throw Object.assign(hata('okunamadi'), { kalici: true })
        await this._gonder({ t: 'p', id, yer, v })
        yer += v.length; g.n = yer; this.olay({ tur: 'ilerleme', ...bilgi, n: yer })
      }
      if (g.iptal) throw hata('iptal')
      y = await sor({ t: 'son', id })
    }
  }

  // ---- gelen ----
  veriGeldi(m) {
    if (this.kapandi || !m || typeof m !== 'object' || typeof m.id !== 'string' || !KIMLIK.test(m.id)) return Promise.resolve()
    const g = this.giden.get(m.id), uyan = () => { if (g.uyan) g.uyan() }
    switch (m.t) {
      case 'kaldi': if (g && g.yanit && Number.isInteger(m.n) && m.n >= 0) g.yanit.tamam({ n: m.n }); return Promise.resolve()
      case 'alindi': if (g && g.yanit) g.yanit.tamam({ tam: true, n: g.d.boyut }); return Promise.resolve()
      case 'ret': if (g && g.yanit) g.yanit.red(Object.assign(hata(String(m.neden || 'ret').slice(0, 20)), { kalici: true })); return Promise.resolve()
      case 'dur': case 'surdur': if (g) { g.dur = m.t === 'dur'; uyan() } return Promise.resolve()
      case 'iptal': if (g) { this._gidenIptal(g, typeof m.neden === 'string' ? m.neden.slice(0, 20) : null); return Promise.resolve() } break
      case 'p': {
        if (!(m.v instanceof Uint8Array)) return Promise.resolve()
        const x = this.gelen.get(m.id)
        this.bekleyen += m.v.length
        if (x && !x.durdu && this.bekleyen > this.ust) { x.durdu = true; this._soyle({ t: 'dur', id: m.id }) }
        break
      }
      case 'sor': case 'son': break
      default: return Promise.resolve()
    }
    const is = this.isler.then(() => this._isle(m)).catch(() => {}).then(() => {
      if (m.t !== 'p') return
      this.bekleyen -= m.v.length
      const x = this.gelen.get(m.id)
      if (x && x.durdu && this.bekleyen < this.alt) { x.durdu = false; this._soyle({ t: 'surdur', id: m.id }) }
    })
    this.isler = is; return is
  }
  _bilgi(x) { return { yon: 'gelen', id: x.id, ad: x.ad, boyut: x.boyut, n: x.n } }
  async _isle(m) {
    let x = this.gelen.get(m.id)
    if (m.t === 'sor') {
      if (typeof m.ad !== 'string' || !m.ad || m.ad.length > 1000 || !Number.isSafeInteger(m.boyut) || m.boyut < 0) return
      if (m.g && this.alinan.get(m.id) === m.g) return this._soyle({ t: 'alindi', id: m.id })
      if (m.boyut > this.azami) return this._soyle({ t: 'ret', id: m.id, neden: 'buyuk' })
      if (!x) {
        x = { id: m.id, ad: m.ad, boyut: m.boyut, tur: typeof m.tur === 'string' ? m.tur.slice(0, 100) : '', n: 0, durdu: false }
        try { x.depo = await this.depoAc({ id: x.id, ad: x.ad, boyut: x.boyut, tur: x.tur }) } catch (e) { this.olay({ tur: 'hata', ...this._bilgi(x), kod: e.kod || 'yazilamadi' }); return this._soyle({ t: 'ret', id: m.id, neden: e.kod || 'yazilamadi' }) }
        x.n = x.depo.var || 0
        if (x.boyut - x.n > this.kalanAzami) { await x.depo.birak().catch(() => {}); return this._soyle({ t: 'ret', id: m.id, neden: 'yavas' }) }   // yedek hatta büyük dosya
        this.gelen.set(x.id, x); this.olay({ tur: 'basladi', ...this._bilgi(x) })
      }
      x.durdu = false; x.g = m.g
      return this._soyle({ t: 'kaldi', id: x.id, n: x.n })
    }
    if (!x) return
    if (m.t === 'iptal') { await this._gelenSil(x); this.olay({ tur: 'iptal', ...this._bilgi(x) }); return }
    if (m.t === 'p') {
      if (!Number.isInteger(m.yer) || m.yer !== x.n) return   // yinelenen ya da yolda kaybolanın ardından gelen parça: 'son' gelince eksik yerden istenir
      if (x.n + m.v.length > x.boyut) return this._gelenHata(x, 'bozuk')
      try { await x.depo.yaz(m.v) } catch (e) { return this._gelenHata(x, e.kod || 'yazilamadi') }
      x.n += m.v.length; this.olay({ tur: 'ilerleme', ...this._bilgi(x) }); return
    }
    if (x.n !== x.boyut) return this._soyle({ t: 'kaldi', id: x.id, n: x.n })
    let sonuc
    try { sonuc = await x.depo.bitir() } catch (e) { return this._gelenHata(x, e.kod || 'yazilamadi') }
    this.gelen.delete(x.id); this.alinan.set(x.id, x.g)
    this.olay({ tur: 'bitti', ...this._bilgi(x), sonuc })
    return this._soyle({ t: 'alindi', id: x.id })
  }
  async _gelenSil(x) { this.gelen.delete(x.id); try { await x.depo.sil() } catch {} }
  async _gelenHata(x, kod) { await this._gelenSil(x); this._soyle({ t: 'iptal', id: x.id, neden: kod }); this.olay({ tur: 'hata', ...this._bilgi(x), kod }) }

  _gidenIptal(g, neden = null) { g.iptal = true; g.neden = neden; if (g.yanit) g.yanit.red(hata('iptal')); if (g.uyan) g.uyan() }
  iptal(id) {
    const g = this.giden.get(id)
    if (g) { this._gidenIptal(g); this._soyle({ t: 'iptal', id }); return }
    this.isler = this.isler.then(async () => { const x = this.gelen.get(id); if (!x) return; await this._gelenSil(x); this._soyle({ t: 'iptal', id }); this.olay({ tur: 'iptal', ...this._bilgi(x) }) })
  }

  // Kapanış: yeni mesaj alınmaz, sıradakiler diske yazılır; gelen yarımlar silinmeden bırakılır (sonra sürer).
  async birak() {
    this.kapandi = true; this.baglantiDegisti(null)
    await this.isler
    for (const x of this.gelen.values()) try { await x.depo.birak() } catch {}
    this.gelen.clear()
  }
}
