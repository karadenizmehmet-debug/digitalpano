// Son açık bilinen tahtalar bu cihazda saklanır (v2.87): panel açılınca önce onlara bağlanılır. Mehmet Karadeniz, 2026-2027
const AD = 'kp-son-acik'
const oku = () => { try { return JSON.parse(localStorage.getItem(AD)) || {} } catch (e) { return {} } }
export const sonAcikMi = (id) => !!oku()[id]
export function sonAcikYaz(id, acik) {
  const x = oku()
  if (!!x[id] === acik) return
  if (acik) x[id] = 1; else delete x[id]
  try { localStorage.setItem(AD, JSON.stringify(x)) } catch (e) {}
}
// Bağlanma sırası: son açık bilinenler hemen, ötekiler onların ardından.
export const baglanmaGecikmesi = (sira, oncelikli) => (oncelikli ? 0 : 1500) + Math.min(sira, 30) * 200
