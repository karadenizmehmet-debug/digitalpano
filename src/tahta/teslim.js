// Yedek hatta gönderimin teslim edilip edilmediği (v2.88). Mehmet Karadeniz, 2026-2027
// Piping Server yanıta önce "Waiting for 1 receiver(s)" yazar; karşıda dinleyen varsa hemen ardından "connected" gelir.
// bosMs içinde gelmezse tahta dinlemiyordur: isteğin süresi beklenmez, istek iptal edilir, false döner. bosMs, tahtanın iki dinleme
// arasındaki kısa boşluğunu karşılar. Bu satırlar akmazsa (araya giren vekil) davranış eskisi gibidir: ac'nin süresi beklenir.
export async function teslimEdildi(r, ac, bosMs = 0) {
  if (!bosMs || !r.body) { await r.text(); return true }
  const oku = r.body.getReader(), coz = new TextDecoder()
  let y = '', z = null, bos = false
  try {
    for (;;) {
      const { done, value } = await oku.read()
      if (done) return true
      y += coz.decode(value, { stream: true })
      if (/connected|Start sending/.test(y)) clearTimeout(z)
      else if (z === null && y.includes('Waiting for')) z = setTimeout(() => { bos = true; ac.abort() }, bosMs)
    }
  } catch (e) { if (bos) return false; throw e } finally { clearTimeout(z) }
}
