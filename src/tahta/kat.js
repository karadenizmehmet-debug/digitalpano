// Tahtanın katı (v2.62). Ada yazılmaz: ayar.katlar[kimlik] = 'bodrum' | 'zemin' | '1'…'5'. Mehmet Karadeniz, 2026-2027
// Kimlik kilit kimliğidir; aynı tahta kilitliyken de yalnız betikliyken de aynı kaydı kullanır (kilitKimligi).
export const KATLAR = [['', 'Belirtilmedi'], ['bodrum', 'Bodrum kat'], ['zemin', 'Zemin kat'], ...[1, 2, 3, 4, 5].map((n) => [String(n), n + '. kat'])]
export const katYazi = (ayar, id) => { const k = ayar && ayar.katlar && ayar.katlar[id]; return (k && (KATLAR.find((x) => x[0] === k) || [])[1]) || '' }
// degisen: { kimlik: kat }. Boş kat kaydı siler. Değişen yoksa aynı nesne döner.
export function katYaz(ayar, degisen) {
  const y = { ...((ayar && ayar.katlar) || {}) }; let fark = false
  for (const id of Object.keys(degisen)) {
    const k = degisen[id]
    if (!KATLAR.some((x) => x[0] === k) || (y[id] || '') === k) continue
    fark = true; if (k) y[id] = k; else delete y[id]
  }
  return fark ? { ...ayar, katlar: y } : ayar
}
