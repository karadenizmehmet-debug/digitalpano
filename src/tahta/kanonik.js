// KAYNAK: tahta-kilit/shared/kanonik.js — iki repoda AYNI tutun (tahta ile panel aynı protokolü konuşur).
// Mehmet Karadeniz, 2026-2027
// İmza girdisi: anahtarları her seviyede alfabetik sıralı, boşluksuz JSON.
export function kanonik(deger) {
  if (Array.isArray(deger)) return '[' + deger.map(kanonik).join(',') + ']'
  if (deger && typeof deger === 'object') {
    return '{' + Object.keys(deger).sort().filter((k) => deger[k] !== undefined)
      .map((k) => JSON.stringify(k) + ':' + kanonik(deger[k])).join(',') + '}'
  }
  return JSON.stringify(deger)
}
