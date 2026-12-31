// Kilit-Pano: toplu güncelleme sırası (saf). Mehmet Karadeniz, 2026-2027
// Paket bir kez seçilir; panel açık kaldıkça tahtalara sırayla gider. Açık (ders sürüyor) tahta paketi hemen alır, kilitlenince
// kurar (kilit 1.0.51+); daha eski açık tahtaya kilitlenince gönderilir,
// kapalı tahta bağlanınca alır. Aynı ya da yeni sürümdeki tahta atlanır.

export function surumKarsilastir(a, b) {
  const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number)
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1 }
  return 0
}

// Panelden gidecek güncelleme dosyası (v2.29.1). USB paketinin içindeki tahta-kilit-kurulum-X.Y.Z.tar.gz (~128 MB, Electron'lu)
// adı benzediği için seçilebiliyordu: saatlerce gider, tahta da kabul etmez. Dönen: { surum } | { hata }
export const AZAMI_GUNCELLEME = 20 * 1024 * 1024
export function guncellemeDosyasi(ad, boyut) {
  if (/kurulum/i.test(ad) || boyut > AZAMI_GUNCELLEME) return { hata: 'Bu USB kurulum dosyası (' + Math.round(boyut / 1048576) + ' MB). Panelden göndermek için tahta-kilit-X.Y.Z.tar.gz dosyasını seçin (yaklaşık 2 MB, adında "kurulum" geçmez).' }
  const m = /(\d+\.\d+\.\d+)\.tar\.gz$/.exec(ad)
  return m ? { surum: m[1] } : { hata: 'Dosya adı tahta-kilit-X.Y.Z.tar.gz olmalı.' }
}

// Açıkken alıp kilitlenince kurabilen ilk sürüm (v2.43)
export const ACIKKEN_ALIR = '1.0.51'
export const acikkenAlir = (surum) => /^\d+\.\d+\.\d+$/.test(surum || '') && surumKarsilastir(surum, ACIKKEN_ALIR) >= 0

// Bir tahtanın toplu güncellemedeki yeri: alindi (paket tahtada, kilitlenince kurulur) | kuruldu | hata | gonderiliyor | guncel | acik | bagli-degil | sirada
export function topluHal(id, d, is) {
  if (is.sonuc[id] === 'kuruldu') return 'kuruldu'
  if (is.gonderen === id) return 'gonderiliyor'
  // Tahtanın bildirdiği sürüm yazılan sonuçtan üstündür: yanıt yolda kaybolmuş ama güncelleme kurulmuş olabilir.
  if (d && d.surum && surumKarsilastir(d.surum, is.surum) >= 0) return 'guncel'
  const bagli = !!d && d.durum === 'bağlı'
  if (bagli && d.bekleyenSurum && surumKarsilastir(d.bekleyenSurum, is.surum) >= 0) return 'alindi'
  // Tahta kilitlendi, bekleyen sürüm yok ve hâlâ eski sürümde: yeni sürüm açılmamış, geri dönülmüş.
  if (is.sonuc[id] === 'alindi' && bagli && d.kilitli && d.surum && !d.bekleyenSurum) return 'hata'
  if (is.sonuc[id]) return is.sonuc[id]
  if (!bagli) return 'bagli-degil'
  if (!d.kilitli && !acikkenAlir(d.surum)) return 'acik'
  return 'sirada'
}

// Sıradaki tahta (aynı anda tek gönderim: yedek hatta bant genişliği dar). Yoksa null.
export function topluSiradaki(is, durumlar) {
  if (!is || is.gonderen) return null
  return is.ids.find((id) => topluHal(id, durumlar[id], is) === 'sirada') || null
}

// Her okulun işi ayrıdır (v2.29.2): isler = { okul: is }. Gönderim yine birer birer: bir okulda sürerken öteki bekler.
export const topluGonderen = (isler) => { const o = Object.keys(isler).find((x) => isler[x].gonderen); return o ? { okul: o, id: isler[o].gonderen } : null }
export function topluSonraki(isler, durumlar) {
  if (topluGonderen(isler)) return null
  for (const okul of Object.keys(isler)) { const id = topluSiradaki(isler[okul], durumlar); if (id) return { okul, id } }
  return null
}
// Yeni toplu güncelleme başlatılabilir mi (v2.30.1)? Yalnız gönderim sürerken hayır. Kapalı tahtayı bekleyen iş engel değildir:
// yeni dosya onun yerine geçer, bekleyen tahta da yeni sürümü alır.
export const topluYenilenir = (is) => !(is && is.gonderen)
// Gönderim sonucu yalnız aynı iş (no) hâlâ sürüyorsa yazılır: iş durdurulduysa ya da yenisi başladıysa isler aynen döner.
export function topluSonucYaz(isler, okul, no, id, sonuc) {
  const is = isler[okul]
  if (!is || is.no !== no || is.gonderen !== id) return isler
  return { ...isler, [okul]: { ...is, gonderen: null, sonuc: { ...is.sonuc, [id]: sonuc } } }
}

// Özet: { kuruldu, guncel, hata, acik, bagliDegil, sirada, bitti }
export function topluOzet(is, durumlar) {
  const o = { kuruldu: 0, guncel: 0, hata: 0, acik: 0, bagliDegil: 0, sirada: 0, gonderiliyor: 0, alindi: 0 }
  for (const id of is.ids) {
    const h = topluHal(id, durumlar[id], is)
    if (h === 'kuruldu') o.kuruldu++; else if (h === 'guncel') o.guncel++; else if (h === 'hata' || h === 'reddedildi') o.hata++
    else if (h === 'acik') o.acik++; else if (h === 'bagli-degil') o.bagliDegil++; else if (h === 'gonderiliyor') o.gonderiliyor++; else if (h === 'alindi') o.alindi++; else o.sirada++
  }
  o.bitti = o.kuruldu + o.guncel + o.hata + o.alindi === is.ids.length
  return o
}

// Karttaki sayı (v2.46.1): başlıkta kilit sürümü yazdığı için yalnız kilitli tahtalar sayılır, betikliler ayrı satırdadır.
// Yalnız betikli tahtalı işte (başlıkta betik sürümü yazar) betikliler sayılır.
export const topluSayi = (o, kilitli, betikTamam, betikli) => (kilitli ? o.kuruldu + o.guncel + ' / ' + kilitli : betikTamam + ' / ' + betikli)

// Son bilinen sürüm (v2.29.4). kayitli: ayar.surumler = { tahtaId: 'X.Y.Z' }.
// surumFarki: bağlı tahtaların kayıttan farklı sürümleri (yazılacaklar). sonSurumEkle: sürümü görülmemiş tahtaya kayıtlı sürümü ekler;
// bağlantı durumunu değiştirmez, tahta bağlanınca bildirdiği sürüm geçerlidir.
export function surumFarki(liste, durumlar, kayitli = {}) {
  const f = {}
  for (const { id } of liste) { const d = durumlar[id]; if (d && d.durum === 'bağlı' && /^\d+\.\d+\.\d+$/.test(d.surum || '') && d.surum !== kayitli[id]) f[id] = d.surum }
  return f
}
export function sonSurumEkle(liste, durumlar, kayitli = {}) {
  const y = { ...durumlar }
  for (const { id } of liste) if (!(y[id] && y[id].surum) && kayitli[id]) y[id] = { ...(y[id] || {}), surum: kayitli[id] }
  return y
}

// Tahta güncellemeyi neden almadı (v2.87.2). Nedeni 1.0.78 ve sonrası bildirir; eskiler yalnız "olmadı" der.
const RED = {
  'eski-surum': 'tahtada bu sürüm ya da daha yenisi zaten kurulu', 'zaten-deneniyor': 'bu sürüm tahtada şu an deneniyor, 2 dakika bekleyin',
  yazilamadi: 'tahta paketi diske yazamadı', imza: 'panel anahtarı tahtanınkiyle tutmuyor', boyut: 'paket bozuk geldi, yeniden gönderin', sha256: 'paket bozuk geldi, yeniden gönderin' }
export const redNedeni = (veri) => { const h = veri && veri.hata; return h ? RED[h] || h : 'tahta nedenini bildirmedi. etapadmin oturumu açıksa tahtayı yeniden başlatıp yeniden gönderin' }
