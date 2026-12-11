// Kilit-Pano: toplu güncelleme sırası (saf). Mehmet Karadeniz, 2026-2027
// Paket bir kez seçilir; panel açık kaldıkça tahtalara sırayla gider. Açık (ders sürüyor) tahta kilitlenince,
// kapalı tahta bağlanınca alır. Aynı ya da yeni sürümdeki tahta atlanır.

export function surumKarsilastir(a, b) {
  const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number)
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1 }
  return 0
}

// Bir tahtanın toplu güncellemedeki yeri: kuruldu | hata | gonderiliyor | guncel | acik | bagli-degil | sirada
export function topluHal(id, d, is) {
  if (is.sonuc[id]) return is.sonuc[id]
  if (is.gonderen === id) return 'gonderiliyor'
  if (!d || !(d.durum === 'bağlı')) return 'bagli-degil'
  if (d.surum && surumKarsilastir(d.surum, is.surum) >= 0) return 'guncel'
  if (!d.kilitli) return 'acik'
  return 'sirada'
}

// Sıradaki tahta (aynı anda tek gönderim: yedek hatta bant genişliği dar). Yoksa null.
export function topluSiradaki(is, durumlar) {
  if (!is || is.gonderen) return null
  return is.ids.find((id) => topluHal(id, durumlar[id], is) === 'sirada') || null
}

// Özet: { kuruldu, guncel, hata, acik, bagliDegil, sirada, bitti }
export function topluOzet(is, durumlar) {
  const o = { kuruldu: 0, guncel: 0, hata: 0, acik: 0, bagliDegil: 0, sirada: 0, gonderiliyor: 0 }
  for (const id of is.ids) {
    const h = topluHal(id, durumlar[id], is)
    if (h === 'kuruldu') o.kuruldu++; else if (h === 'guncel') o.guncel++; else if (h === 'hata' || h === 'reddedildi') o.hata++
    else if (h === 'acik') o.acik++; else if (h === 'bagli-degil') o.bagliDegil++; else if (h === 'gonderiliyor') o.gonderiliyor++; else o.sirada++
  }
  o.bitti = o.kuruldu + o.guncel + o.hata === is.ids.length
  return o
}
