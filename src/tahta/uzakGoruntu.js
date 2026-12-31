// Uzaktan ekranın görüntüsü ve girdisi (v2.82): VP8 çözer, tuvale çizer; dokunma, fare ve yakınlaştırmayı tahtaya iletir.
// Panelin React'inden bağımsızdır (kp/Uzak.jsx kurar). Mehmet Karadeniz, 2026-2027
import { alindiPaketi, jsonMu, sayi, uzakBaglan, uzakPeerAdi } from './uzak.js'

// Saf: iki dokunma çift sayılır mı (en çok 500 ms ara, 30 ekran pikseli kayma).
export const ciftDokunma = (a, b) => !!a && b.t - a.t <= 500 && Math.hypot(b.x - a.x, b.y - a.y) <= 30
export const goruntuDestekli = () => typeof window !== 'undefined' && 'VideoDecoder' in window

// alan: dokunulan kutu, tuval: içindeki canvas. olay({ tur: 'hat', durum, yol } | 'izin-bekliyor' | 'basladi' | 'goruntu' | 'olcum' | 'son' | 'sag')
export async function uzakGoruntu({ alan, tuval, oturum, Peer, olay, adres, sunucular, dogrudanMs }) {
  const cizim = tuval.getContext('2d', { alpha: false }), sokucu = new AbortController()
  const dinle = (ad, f, s = {}) => alan.addEventListener(ad, f, { ...s, signal: sokucu.signal })
  let hat = null, cozucu = null, bekleAnahtar = true, ilkKare = false, bagliyim = false, bitti = false

  // ---------- görüntü ----------
  function cozucuKur() {
    if (cozucu && cozucu.state !== 'closed') cozucu.close()
    bekleAnahtar = true
    cozucu = new VideoDecoder({
      output: (k) => {
        if (tuval.width !== k.displayWidth || tuval.height !== k.displayHeight) { if (ilkKare) olcek *= tuval.width / k.displayWidth; tuval.width = k.displayWidth; tuval.height = k.displayHeight; sigdir() }
        cizim.drawImage(k, 0, 0); const no = k.timestamp; k.close()
        if (!ilkKare) { ilkKare = true; tuval.style.visibility = 'visible'; olay({ tur: 'goruntu' }) }
        hat.yolla(alindiPaketi(no))
      },
      error: () => { cozucuKur(); hat.json({ t: 'anahtar' }) },
    })
    cozucu.configure({ codec: 'vp8', optimizeForLatency: true })
  }
  function kare(b) {
    const anahtar = b[1] === 1, no = sayi(b, 2)
    if (bekleAnahtar && !anahtar) return
    bekleAnahtar = false
    try { cozucu.decode(new EncodedVideoChunk({ type: anahtar ? 'key' : 'delta', timestamp: no, data: b.subarray(6) })) } catch { cozucuKur(); hat.json({ t: 'anahtar' }) }
  }
  function mesaj(b) {
    if (b[0] === 1) return kare(b)
    const m = jsonMu(b); if (!m) return
    if (m.t === 'n') hat.json({ t: 'N', z: m.z })
    else if (m.t === 'olcum') olay({ tur: 'olcum', ...m, yol: hat.yol() })
    else if (m.t === 'izin-bekliyor' || m.t === 'basladi') olay({ tur: m.t })
    else if (m.t === 'son') { bitti = true; olay({ tur: 'son', neden: m.neden }) }
  }

  // ---------- yakınlaştırma ----------
  let olcek = 1, enAz = 1, eskiAz = 1, eskiEn = 1, kx = 0, ky = 0
  function yerles() {
    const g = alan.clientWidth, y = alan.clientHeight, tg = tuval.width * olcek, ty = tuval.height * olcek
    kx = tg <= g ? (g - tg) / 2 : Math.min(0, Math.max(g - tg, kx)); ky = ty <= y ? (y - ty) / 2 : Math.min(0, Math.max(y - ty, ky))
    tuval.style.transform = `translate(${kx}px,${ky}px) scale(${olcek})`
  }
  function sigdir() { const y = Math.min(alan.clientWidth / tuval.width, alan.clientHeight / tuval.height), tam = !ilkKare || olcek <= eskiAz * eskiEn / tuval.width * 1.001; enAz = eskiAz = y; eskiEn = tuval.width; if (tam || olcek < enAz) olcek = enAz; yerles() }
  const izle = new ResizeObserver(sigdir); izle.observe(alan)

  // ---------- dokunma: tek parmak = tahtaya dokunma, basılı tut = sağ tık, iki parmak = kaydır / yakınlaştır ----------
  const parmak = new Map(); let hareket = null, sagKip = false
  const girdi = (m) => hat && hat.json({ t: 'girdi', ...m })
  const yer = (e) => { const r = alan.getBoundingClientRect(); return { x: (e.clientX - r.left - kx) / (tuval.width * olcek), y: (e.clientY - r.top - ky) / (tuval.height * olcek) } }
  const icinde = (p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
  const ikili = () => { const [a, b] = [...parmak.values()], r = alan.getBoundingClientRect(); return { x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top, u: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) } }
  // Çift dokunmada parmak kayar ve ağ aralığı uzatır; tahta 5 pikselden çok kayanı çift saymaz. İkincisi ilkinin yerine, çift tık olarak gider.
  let onceki = null
  function dokunuldu(p, e) {
    const cift = !sagKip && ciftDokunma(onceki, { t: e.timeStamp, x: e.clientX, y: e.clientY })
    girdi({ i: sagKip ? 'sag' : cift ? 'cift' : 'tik', ...(cift ? onceki.p : p) })
    onceki = cift || sagKip ? null : { t: e.timeStamp, x: e.clientX, y: e.clientY, p }
  }
  const sagBirak = () => { sagKip = false; olay({ tur: 'sag', acik: false }) }
  let sonGit = 0
  const fareMi = (e) => e.pointerType === 'mouse'
  dinle('pointerdown', (e) => {
    if (fareMi(e)) return
    if (!ilkKare || !bagliyim) return
    e.preventDefault(); alan.setPointerCapture(e.pointerId); parmak.set(e.pointerId, e)
    if (parmak.size === 2) {
      if (hareket) { clearTimeout(hareket.zaman); if (hareket.tur === 'surukle') girdi({ i: 'birak', ...hareket.son }) }
      const d = ikili(); hareket = { tur: 'iki', ilk: d, d, olcek, birikim: 0 }; return
    }
    if (parmak.size > 2) return
    const p = yer(e); if (!icinde(p)) { hareket = null; return }
    const h = hareket = { tur: 'dokun', p, son: p, cx: e.clientX, cy: e.clientY }
    h.zaman = setTimeout(() => { if (hareket === h && h.tur === 'dokun') { h.tur = 'bitti'; girdi({ i: 'sag', ...p }); if (navigator.vibrate) navigator.vibrate(20) } }, 550)
  })
  dinle('pointermove', (e) => {
    if (fareMi(e)) return
    if (!parmak.has(e.pointerId) || !hareket) return
    parmak.set(e.pointerId, e)
    if (hareket.tur === 'iki') {
      if (parmak.size !== 2) return
      const d = ikili(), h = hareket
      if (!h.kip) { if (Math.abs(d.u - h.ilk.u) > 24) h.kip = 'yakin'; else if (Math.hypot(d.x - h.ilk.x, d.y - h.ilk.y) > 14) h.kip = olcek > enAz * 1.02 ? 'yakin' : 'kaydir'; else return }
      if (h.kip === 'yakin') {
        const yeni = Math.min(enAz * 6, Math.max(enAz, h.olcek * d.u / h.ilk.u)), o = yeni / olcek
        kx = d.x - (h.d.x - kx) * o; ky = d.y - (h.d.y - ky) * o; olcek = yeni; yerles()
      } else { h.birikim += h.d.y - d.y; const n = Math.trunc(h.birikim / 28); if (n) { h.birikim -= n * 28; girdi({ i: 'kaydir', n, ...yer({ clientX: d.x + alan.getBoundingClientRect().left, clientY: d.y + alan.getBoundingClientRect().top }) }) } }
      h.d = d; return
    }
    const p = yer(e)
    if (hareket.tur === 'dokun' && Math.hypot(e.clientX - hareket.cx, e.clientY - hareket.cy) > 12) { clearTimeout(hareket.zaman); hareket.tur = 'surukle'; girdi({ i: 'bas', ...hareket.p }) }
    if (hareket.tur === 'surukle') { hareket.son = p; const t = performance.now(); if (t - sonGit > 33) { sonGit = t; girdi({ i: 'git', ...p }) } }
  })
  function kalkti(e) {
    if (fareMi(e)) return
    if (!parmak.delete(e.pointerId) || !hareket) return
    if (hareket.tur === 'iki') { if (!parmak.size) hareket = null; return }
    clearTimeout(hareket.zaman)
    if (hareket.tur === 'surukle') { girdi({ i: 'git', ...hareket.son }); girdi({ i: 'birak', ...hareket.son }) }
    else if (hareket.tur === 'dokun' && e.type === 'pointerup') { dokunuldu(hareket.p, e); sagBirak() }
    hareket = null
  }
  dinle('pointerup', kalkti); dinle('pointercancel', kalkti)
  dinle('contextmenu', (e) => e.preventDefault())

  // ---------- fare: telefona bağlı fare. Sol tuş basılı kaldığı sürece tahtada da basılı, sağ tuş = sağ tık, tekerlek = kaydırma, gezdirme gider ----------
  let fareBasili = false, fareSon = null, fareZaman = 0, tekerlek = 0
  const hazir = () => ilkKare && bagliyim
  const fareGit = () => { fareZaman = 0; if (fareSon && hazir()) girdi({ i: 'git', ...fareSon }) }
  const fareBekletme = () => { clearTimeout(fareZaman); fareZaman = 0 }
  const fareBirak = () => { if (!fareBasili) return; fareBasili = false; fareBekletme(); girdi({ i: 'birak', ...fareSon }) }
  dinle('pointerdown', (e) => {
    if (!fareMi(e) || !hazir()) return
    e.preventDefault(); const p = yer(e); if (!icinde(p)) return
    fareBekletme(); fareSon = p
    if (e.button === 2 || (e.button === 0 && sagKip)) { girdi({ i: 'sag', ...p }); sagBirak() }
    else if (e.button === 0) { alan.setPointerCapture(e.pointerId); fareBasili = true; girdi({ i: 'bas', ...p }) }
  })
  dinle('pointermove', (e) => {
    if (!fareMi(e) || !hazir()) return
    if (fareBasili && !(e.buttons & 1)) { fareBirak(); return }   // sağ tuş da basılıyken bırakılan sol tuş pointerup vermez
    const p = yer(e); if (!fareBasili && !icinde(p)) return
    fareSon = p; if (!fareZaman) fareZaman = setTimeout(fareGit, 33)
  })
  dinle('pointerup', (e) => { if (fareMi(e)) { if (fareBasili) fareSon = yer(e); fareBirak() } })
  dinle('pointercancel', (e) => { if (fareMi(e)) fareBirak() })
  dinle('wheel', (e) => {
    e.preventDefault(); if (!hazir()) return
    const p = yer(e); if (!icinde(p)) return
    const d = e.deltaMode ? e.deltaY * 40 : e.deltaY
    if (tekerlek * d < 0) tekerlek = 0
    tekerlek += d / 50; const n = Math.max(-10, Math.min(10, Math.trunc(tekerlek)))
    if (n) { tekerlek -= n; if (Math.abs(tekerlek) > 10) tekerlek = 0; girdi({ i: 'kaydir', n, ...p }) }
  }, { passive: false })

  let sonYer = { x: 0.5, y: 0.5 }
  dinle('pointerup', (e) => { const p = yer(e); if (icinde(p)) sonYer = p })

  hat = uzakBaglan({ Peer, ad: await uzakPeerAdi(oturum.ana), ana: oturum.ana, oda: oturum.oda, bilet: oturum.bilet, adres, sunucular, dogrudanMs, olay: {
    durum: (d, yol) => {
      if (bitti) return
      bagliyim = d === 'bagli'
      if (!bagliyim) { ilkKare = false; parmak.clear(); hareket = null; fareBasili = false; fareBekletme() }
      if (d === 'sure' || d === 'baskasi') { bitti = true; return olay({ tur: 'son', neden: d }) }
      olay({ tur: 'hat', durum: d, yol })
    },
    acildi: () => { cozucuKur(); hat.json({ t: 'merhaba' }) }, mesaj } })
  return {
    girdi,
    kaydir: (n) => girdi({ i: 'kaydir', n, ...sonYer }),
    sagTik: (acik) => { sagKip = acik },
    kapat: () => { if (!bitti) girdi({ i: 'bitir' }); bitti = true; sokucu.abort(); izle.disconnect(); setTimeout(() => { hat.kapat(); if (cozucu && cozucu.state !== 'closed') cozucu.close() }, 250) },
  }
}
