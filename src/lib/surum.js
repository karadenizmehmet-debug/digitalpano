// Yeni sürüm denetimi: yayındaki sayfanın derlenmiş ana betiği açık sayfanınkinden farklıysa yeni sürüm vardır.
// Pano ekranı (Chrome 109) da kullanır: yalnız eski tarayıcıda çalışan söz dizimi. Mehmet Karadeniz, 2026-2027
export function anaBetik(html, onek) {
  const m = new RegExp('<script[^>]*\\ssrc="([^"]*/assets/' + onek + '-[^"]+\\.js)"').exec(String(html || ''))
  return m ? m[1] : null
}
export const yenilenmeli = (benim, yayin, sonYenilenen) => !!benim && !!yayin && benim !== yayin && sonYenilenen !== yayin

// Açılışta, sekmeye her dönüşte ve aralıkla bakar; yeni sürüm varsa sayfayı yeniler (aynı sürüm için bir kez).
// izin(): şu an yenilemek uygun mu (ör. panelde yazı yazılırken değil).
export function surumIzle({ onek, adres = '/', aralikMs = 5 * 60000, izin = () => true }) {
  const ANAHTAR = 'surum-yenilendi-' + onek
  const bak = async () => {
    if (!navigator.onLine || !izin()) return
    try {
      const benim = anaBetik(document.documentElement.outerHTML, onek)
      const yayin = anaBetik(await (await fetch(adres, { cache: 'no-store' })).text(), onek)
      let son = null
      try { son = sessionStorage.getItem(ANAHTAR) } catch (e) {}
      if (!yenilenmeli(benim, yayin, son)) return
      try { sessionStorage.setItem(ANAHTAR, yayin) } catch (e) {}
      location.reload()
    } catch (e) {}
  }
  bak()
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') bak() })
  setInterval(() => { if (document.visibilityState === 'visible') bak() }, aralikMs)
}
